// Papierticket im DIN-lang-Format (210 × 99 mm) als Zeichenschritte im Format von ticketDesign.js.
// Links das Konzertfoto (Titelbild der Veranstaltung) mit Titel, Datum und Ort, ohne Foto die Schulfarbe.
// Rechts hinter dem Abriss: Kategorie, Preis, QR-Code, Nummer, Hinweis. Keine persönlichen Daten.
import { K, rund, ellipse, notenband, ticketFarben, ticketZeit } from '../../supabase/functions/_shared/ticketDesign.js'

export const PB = 2480, PH = 1169   // 210 × 99 mm bei 300 dpi

const L = 60, R = PB - 60, O = 60, U = PH - 60   // Ränder (Drucker drucken nicht bis an die Kante)
const A = 1680                                    // Abriss
const N = 36, E = 54                              // Kerbe, Ecke
const QG = 390

// papier: { nummer, preis, verguenstigt }; preis: fertig formatiert; foto: geladenes Bild oder null
// texte: { normal, ermaessigt, nummer, hinweis }
export function papierSchritte({ papier, preis, event, schule, logo, foto, qr, texte, lang, messe }) {
  const f = ticketFarben(schule.farbe)
  const z = ticketZeit(event, schule, lang)
  const s = []
  const pfad = (d, o) => s.push({ art: 'pfad', d, ...o })
  const text = (t, x, y, g, o = {}) => s.push({ art: 'text', text: t, x, y, g, farbe: '#111114', ...o })
  const passend = (t, max, min, breite, fett) => { let g = max; while (g > min && messe(t, g, fett) > breite) g -= 2; return g }
  const kuerzen = (t, g, breite, fett) => { if (messe(t, g, fett) <= breite) return t; let k = t; while (k && messe(k + '…', g, fett) > breite) k = k.slice(0, -1).trimEnd(); return k + '…' }
  const umbrechen = (t, g, breite, max, fett) => {
    const zeilen = []
    let zeile = ''
    for (const w of String(t).trim().split(/\s+/)) {
      const neu = zeile ? `${zeile} ${w}` : w
      if (!zeile || messe(neu, g, fett) <= breite) { zeile = neu; continue }
      zeilen.push(zeile); zeile = w
    }
    if (zeile) zeilen.push(zeile)
    if (zeilen.length > max) zeilen.splice(max - 1, zeilen.length, zeilen.slice(max - 1).join(' '))
    return zeilen.map(x => kuerzen(x, g, breite, fett))
  }
  const ke = E * (1 - K)

  pfad(`M 0 0 L ${PB} 0 L ${PB} ${PH} L 0 ${PH} Z`, { fuell: '#FFFFFF' })

  // Linker Teil mit Kerben oben und unten am Abriss
  const links = `M ${L + E} ${O} L ${A - N} ${O} C ${A - N} ${O + N * K} ${A - N * K} ${O + N} ${A} ${O + N} L ${A} ${U - N} C ${A - N * K} ${U - N} ${A - N} ${U - N * K} ${A - N} ${U} L ${L + E} ${U} C ${L + ke} ${U} ${L} ${U - ke} ${L} ${U - E} L ${L} ${O + E} C ${L} ${O + ke} ${L + ke} ${O} ${L + E} ${O} Z`
  pfad(links, { fuell: { x0: L, y0: O, x1: A, y1: U, von: f.hero, bis: f.hero2 } })

  // Foto: quer füllt es die Fläche (Mitte), hoch (Plakat) steht es ganz am linken Rand, Text rechts daneben
  let TX = L + 70
  const FB = A - L, FH = U - O
  if (foto) {
    const verh = foto.width / foto.height
    if (verh >= 1) {
      const k = Math.max(FB / foto.width, FH / foto.height)
      s.push({ art: 'bild', bild: foto, x: L + (FB - foto.width * k) / 2, y: O + (FH - foto.height * k) / 2, b: foto.width * k, h: foto.height * k, clip: links })
      // Abdunkeln, damit weiße Schrift lesbar bleibt: unten kräftig, oben leicht
      pfad(links, { fuell: { x0: 0, y0: O + FH * 0.25, x1: 0, y1: U, von: 'rgba(0,0,0,0)', bis: 'rgba(0,0,0,0.78)' } })
      pfad(links, { fuell: { x0: 0, y0: O, x1: 0, y1: O + 260, von: 'rgba(0,0,0,0.5)', bis: 'rgba(0,0,0,0)' } })
    } else {
      const b = FH * verh
      s.push({ art: 'bild', bild: foto, x: L, y: O, b, h: FH, clip: links })
      TX = L + b + 60
    }
  } else {
    for (const [x, y, r, a] of [[1500, 140, 380, 0.07], [1620, 40, 230, 0.08], [140, 1080, 300, 0.06]]) pfad(ellipse(x, y, r, r), { fuell: '#FFFFFF', alpha: a, clip: links })
    for (const n of notenband(L - 10, 380, A - L + 20, 240, 0.4)) s.push({ ...n, clip: links })
  }
  const TB = A - 70 - TX   // Textbreite links

  // Schule oben
  const LG = 92, LY = O + 56
  pfad(rund(TX, LY, LG, LG, 26), { fuell: '#FFFFFF' })
  if (logo) {
    const k = Math.min((LG - 22) / logo.width, (LG - 22) / logo.height)
    s.push({ art: 'bild', bild: logo, x: TX + (LG - logo.width * k) / 2, y: LY + (LG - logo.height * k) / 2, b: logo.width * k, h: logo.height * k })
  } else text((schule.name ?? 'S').trim().charAt(0).toLocaleUpperCase('de') || 'S', TX + LG / 2, LY + 67, 58, { fett: true, farbe: f.hero, ausrichtung: 'mitte' })
  const nameB = TB - LG - 28
  const nameG = passend(schule.name ?? '', 42, 26, nameB, true)
  text(kuerzen(schule.name ?? '', nameG, nameB, true), TX + LG + 28, LY + 60, nameG, { fett: true, farbe: '#FFFFFF' })

  // Unten: Kalenderblatt mit Datum und Ort, darüber der Titel
  const KB = 190, KH = 200, KY = U - 64 - KH
  pfad(rund(TX, KY, KB, KH, 34), { fuell: '#FFFFFF' })
  text(z.monat, TX + KB / 2, KY + 56, 36, { fett: true, farbe: f.hero, ausrichtung: 'mitte' })
  text(z.tag, TX + KB / 2, KY + 162, 110, { fett: true, ausrichtung: 'mitte' })
  const dx = TX + KB + 40, db = A - 70 - dx
  const ort = event.ort ? umbrechen(event.ort, 38, db, 2, false) : []
  let y = KY + (ort.length > 1 ? 50 : ort.length ? 70 : 96)
  text(`${z.wochentag}, ${z.uhr}`, dx, y, passend(`${z.wochentag}, ${z.uhr}`, 56, 32, db, true), { fett: true, farbe: '#FFFFFF' })
  y += 56
  text(z.datum, dx, y, passend(z.datum, 40, 28, db, false), { farbe: '#FFFFFF', alpha: 0.9 })
  ort.forEach((t, i) => text(t, dx, y + 52 + i * 46, 38, { farbe: '#FFFFFF', alpha: 0.9 }))

  let tg = 124
  while (tg > 64 && umbrechen(event.titel, tg, TB, 9, true).length > (tg > 92 ? 2 : 3)) tg -= 6
  const zeilen = umbrechen(event.titel, tg, TB, 3, true)
  const titelUnten = KY - 54
  zeilen.forEach((t, i) => text(t, TX, titelUnten - (zeilen.length - 1 - i) * tg * 1.08, tg, { fett: true, farbe: '#FFFFFF' }))

  // Rechter Teil: Rahmen und Abriss
  const rechts = `M ${A} ${O + N} C ${A + N * K} ${O + N} ${A + N} ${O + N * K} ${A + N} ${O} L ${R - E} ${O} C ${R - ke} ${O} ${R} ${O + ke} ${R} ${O + E} L ${R} ${U - E} C ${R} ${U - ke} ${R - ke} ${U} ${R - E} ${U} L ${A + N} ${U} C ${A + N} ${U - N * K} ${A + N * K} ${U - N} ${A} ${U - N}`
  pfad(rechts, { linie: f.tint, dicke: 6 })
  pfad(`M ${A} ${O + N + 24} L ${A} ${U - N - 24}`, { linie: '#BBBBC2', dicke: 8, strich: [0, 24], rund: true })

  const M = (A + R) / 2, RB = R - A - 110
  // Kategorie als Schild, ermäßigt dunkel (am Einlass auf einen Blick zu unterscheiden)
  const kat = (papier.verguenstigt ? texte.ermaessigt : texte.normal).toLocaleUpperCase(lang === 'tr' ? 'tr-TR' : 'de-DE')
  const kg = passend(kat, 38, 26, RB - 60, true), kb = messe(kat, kg, true) + 64
  pfad(rund(M - kb / 2, O + 52, kb, 68, 34), { fuell: papier.verguenstigt ? '#111114' : f.hero })
  text(kat, M, O + 52 + 34 + kg * 0.36, kg, { fett: true, farbe: '#FFFFFF', ausrichtung: 'mitte' })
  text(preis, M, O + 222, passend(preis, 88, 56, RB, true), { fett: true, ausrichtung: 'mitte' })

  const QX = M - QG / 2, QY = O + 300
  s.push({ art: 'qr', qr, x: QX, y: QY, g: QG })
  const AB = 26, EK = 66, x0 = QX - AB, x1 = QX + QG + AB, y0 = QY - AB, y1 = QY + QG + AB, rr = 32, kk = rr * (1 - K)
  for (const d of [
    `M ${x0} ${y0 + EK} L ${x0} ${y0 + rr} C ${x0} ${y0 + kk} ${x0 + kk} ${y0} ${x0 + rr} ${y0} L ${x0 + EK} ${y0}`,
    `M ${x1 - EK} ${y0} L ${x1 - rr} ${y0} C ${x1 - kk} ${y0} ${x1} ${y0 + kk} ${x1} ${y0 + rr} L ${x1} ${y0 + EK}`,
    `M ${x1} ${y1 - EK} L ${x1} ${y1 - rr} C ${x1} ${y1 - kk} ${x1 - kk} ${y1} ${x1 - rr} ${y1} L ${x1 - EK} ${y1}`,
    `M ${x0 + EK} ${y1} L ${x0 + rr} ${y1} C ${x0 + kk} ${y1} ${x0} ${y1 - kk} ${x0} ${y1 - rr} L ${x0} ${y1 - EK}`,
  ]) pfad(d, { linie: f.hero, dicke: 8, rund: true })
  text(`${texte.nummer} ${String(papier.nummer).padStart(4, '0')}`, M, QY + QG + 96, 60, { fett: true, ausrichtung: 'mitte' })
  const hinweis = umbrechen(texte.hinweis, 33, RB, 3, false)
  hinweis.forEach((t, i) => text(t, M, U - 38 - (hinweis.length - 1 - i) * 41, 33, { farbe: '#55555C', ausrichtung: 'mitte' }))
  return s
}
