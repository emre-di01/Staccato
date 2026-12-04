// Ticket als PDF oder Bild: eine A5-Seite pro Ticket, keine persönlichen Daten.
// Das Aussehen steht in ticketDesign.js und gilt auch für den PDF-Anhang der Ticket-Mail.
import QRCode from 'qrcode'
import { B, H, qrPfad, ticketSchritte } from '../../supabase/functions/_shared/ticketDesign.js'
import { bildLaden } from './zeichnen'
import { ticketQrInhalt, ticketNummer, euro } from './tickets'
import { PB, PH, papierSchritte } from './papierDesign'

const schrift = (g, fett) => `${fett ? 800 : 500} ${g}px Inter, system-ui, sans-serif`

// Eine Ticketseite zeichnen. texte: T-Funktion; logo: geladenes Bild oder null
export function zeichneTicket(cvs, { ticket, nr, anzahl, event, schule, qr, logo, T, lang }) {
  cvs.width = B; cvs.height = H
  const ctx = cvs.getContext('2d')
  const messe = (text, g, fett) => { ctx.font = schrift(g, fett); return ctx.measureText(text).width }
  const texte = { schild: T('tk_schild'), eins: T('tk_dein_ticket'), nr: T('tk_nr_von'), nummer: T('tk_nummer'), hinweis: T('tk_pdf_hinweis') }
  schritteZeichnen(ctx, ticketSchritte({ ticket, nr, anzahl, nummer: ticketNummer(ticket), preis: euro(ticket.preis, lang), event, schule, qr, logo, texte, lang, messe }))
}

// Papierticket (A6 quer). papier: { nummer, code, preis_normal, preis_verguenstigt }
export function zeichnePapier(cvs, { papier, event, schule, qr, logo, T, lang }) {
  cvs.width = PB; cvs.height = PH
  const ctx = cvs.getContext('2d')
  const messe = (text, g, fett) => { ctx.font = schrift(g, fett); return ctx.measureText(text).width }
  const texte = { schild: T('pt_schild'), nummer: T('pt_nr'), normal: T('pt_normal'), ermaessigt: T('pt_ermaessigt'), ankreuzen: T('pt_ankreuzen'), hinweis: T('pt_hinweis') }
  const preise = { normal: euro(papier.preis_normal, lang), ermaessigt: papier.preis_verguenstigt == null ? null : euro(papier.preis_verguenstigt, lang) }
  schritteZeichnen(ctx, papierSchritte({ papier, preise, event, schule, qr, logo, texte, lang, messe }))
}

function schritteZeichnen(ctx, schritte) {
  for (const s of schritte) {
    ctx.save()
    if (s.clip) ctx.clip(new Path2D(s.clip))
    ctx.globalAlpha = s.alpha ?? 1
    if (s.art === 'bild') ctx.drawImage(s.bild, s.x, s.y, s.b, s.h)
    else if (s.art === 'qr') {
      ctx.translate(s.x, s.y); ctx.scale(s.g / s.qr.n, s.g / s.qr.n)
      ctx.fillStyle = '#111114'; ctx.fill(new Path2D(s.qr.d))
    } else if (s.art === 'text') {
      ctx.translate(s.x, s.y); ctx.rotate(s.dreh ?? 0)
      ctx.font = schrift(s.g, s.fett); ctx.fillStyle = s.farbe
      ctx.textAlign = s.ausrichtung === 'mitte' ? 'center' : 'left'
      ctx.fillText(s.text, 0, s.dreh ? s.g * 0.36 : 0)   // gedrehter Text: (x, y) ist die Mitte
    } else if (s.linie) {
      ctx.strokeStyle = s.linie; ctx.lineWidth = s.dicke
      if (s.rund) ctx.lineCap = 'round'
      if (s.strich) ctx.setLineDash(s.strich)
      ctx.stroke(new Path2D(s.d))
    } else {
      const v = s.fuell
      if (v.von) {
        const verlauf = ctx.createLinearGradient(v.x0, v.y0, v.x1, v.y1)
        verlauf.addColorStop(0, v.von); verlauf.addColorStop(1, v.bis)
        ctx.fillStyle = verlauf
      } else ctx.fillStyle = v
      ctx.fill(new Path2D(s.d))
    }
    ctx.restore()
  }
}

const dateiname = (T, event, endung) => `${`${T('tk_tickets')}_${event.titel}`.replace(/[^\p{L}\p{N}]+/gu, '_').slice(0, 60)}${endung}`

async function zeichner({ anzahl, event, schule, T, lang }) {
  try { await document.fonts?.ready } catch { /* egal */ }
  const logo = schule.logo_url ? await bildLaden(schule.logo_url, true).catch(() => null) : null
  const cvs = document.createElement('canvas')
  return ({ ticket, nr }) => {
    const qr = qrPfad(QRCode.create(ticketQrInhalt(ticket.code), { errorCorrectionLevel: 'M' }).modules)
    zeichneTicket(cvs, { ticket, nr, anzahl, event, schule, qr, logo, T, lang })
    return cvs
  }
}

// Papiertickets zum Ausschneiden: vier A6-Tickets quer auf einer A4-Seite quer, mit Schnittlinien
export async function papierPdf({ tickets, event, schule, T, lang }) {
  const { default: jsPDF } = await import('jspdf')
  try { await document.fonts?.ready } catch { /* egal */ }
  const logo = schule.logo_url ? await bildLaden(schule.logo_url, true).catch(() => null) : null
  const cvs = document.createElement('canvas')
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' })
  const B4 = 297 / 2, H4 = 210 / 2
  const schnitt = () => {
    doc.setDrawColor(170); doc.setLineWidth(0.2); doc.setLineDashPattern([1.5, 1.5], 0)
    doc.line(B4, 0, B4, 210); doc.line(0, H4, 297, H4)
  }
  for (const [i, papier] of tickets.entries()) {
    if (i > 0 && i % 4 === 0) { schnitt(); doc.addPage('a4', 'landscape') }
    const qr = qrPfad(QRCode.create(ticketQrInhalt(papier.code), { errorCorrectionLevel: 'M' }).modules)
    zeichnePapier(cvs, { papier, event, schule, qr, logo, T, lang })
    doc.addImage(cvs.toDataURL('image/jpeg', 0.92), 'JPEG', (i % 2) * B4, (Math.floor(i / 2) % 2) * H4, B4, H4)
  }
  schnitt()
  const erste = String(tickets[0]?.nummer ?? '').padStart(4, '0'), letzte = String(tickets.at(-1)?.nummer ?? '').padStart(4, '0')
  return new File([doc.output('blob')], dateiname(T, event, `_${T('pt_datei')}_${erste}${tickets.length > 1 ? `-${letzte}` : ''}.pdf`), { type: 'application/pdf' })
}

// Ein Bild pro Ticket (zum Verschicken); fertig(ticketId, Datei) wird nacheinander aufgerufen
export async function ticketBilder({ tickets, fertig, ...rest }) {
  const zeichne = await zeichner(rest)
  for (const x of tickets) {
    const cvs = zeichne(x)
    const blob = await new Promise(ok => cvs.toBlob(ok, 'image/jpeg', 0.92))
    fertig(x.ticket.id, blob && new File([blob], dateiname(rest.T, rest.event, `_${x.nr}.jpg`), { type: 'image/jpeg' }))
  }
}

// PDF mit einer Seite pro Ticket. tickets: [{ ticket, nr }]
export async function ticketPdf({ tickets, ...rest }) {
  const { default: jsPDF } = await import('jspdf')
  const zeichne = await zeichner(rest)
  const doc = new jsPDF({ unit: 'mm', format: 'a5' })
  for (const [i, x] of tickets.entries()) {
    const cvs = zeichne(x)
    if (i > 0) doc.addPage()
    doc.addImage(cvs.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 148, 210)   // PNG wäre bei vielen Tickets sehr langsam
  }
  return new File([doc.output('blob')], dateiname(rest.T, rest.event, '.pdf'), { type: 'application/pdf' })
}
