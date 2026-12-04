// Papierticket (A6 quer) als Zeichenschritte im Format von ticketDesign.js: links die Veranstaltung in Schulfarbe,
// rechts hinter dem Abriss QR-Code, Nummer, beide Preise, Kästchen „ermäßigt“ und der Hinweis, dass es erst
// nach dem Bezahlen gilt. Keine persönlichen Daten.
import { K, rund, ellipse, notenband, ticketFarben, ticketZeit } from '../../supabase/functions/_shared/ticketDesign.js'

export const PB = 1748, PH = 1240   // A6 quer bei 300 dpi

const L = 50, R = PB - 50, O = 50, U = PH - 50   // Ränder
const A = 1110                                    // Abriss
const N = 34, E = 58                              // Kerbe, Ecke
const QG = 400, QX = A + (R - A - QG) / 2, QY = 108

// texte: { schild, nummer, normal, ermaessigt, ankreuzen, hinweis }; preise: fertig formatiert { normal, ermaessigt|null }
export function papierSchritte({ papier, preise, event, schule, logo, qr, texte, lang, messe }) {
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

  // Linker Teil in Schulfarbe, Kerben oben und unten am Abriss
  const links = `M ${L + E} ${O} L ${A - N} ${O} C ${A - N} ${O + N * K} ${A - N * K} ${O + N} ${A} ${O + N} L ${A} ${U - N} C ${A - N * K} ${U - N} ${A - N} ${U - N * K} ${A - N} ${U} L ${L + E} ${U} C ${L + ke} ${U} ${L} ${U - ke} ${L} ${U - E} L ${L} ${O + E} C ${L} ${O + ke} ${L + ke} ${O} ${L + E} ${O} Z`
  pfad(links, { fuell: { x0: L, y0: O, x1: A, y1: U, von: f.hero, bis: f.hero2 } })
  for (const [x, y, r, a] of [[980, 120, 300, 0.07], [1060, 40, 190, 0.08], [90, 1120, 240, 0.06]]) pfad(ellipse(x, y, r, r), { fuell: '#FFFFFF', alpha: a, clip: links })

  const RAND = 110, BREITE = A - 60 - RAND
  // Schule und Schild
  const LG = 84, LY = 104
  pfad(rund(RAND, LY, LG, LG, 24), { fuell: '#FFFFFF' })
  if (logo) {
    const k = Math.min((LG - 20) / logo.width, (LG - 20) / logo.height)
    s.push({ art: 'bild', bild: logo, x: RAND + (LG - logo.width * k) / 2, y: LY + (LG - logo.height * k) / 2, b: logo.width * k, h: logo.height * k })
  } else text((schule.name ?? 'S').trim().charAt(0).toLocaleUpperCase('de') || 'S', RAND + LG / 2, LY + 61, 52, { fett: true, farbe: f.hero, ausrichtung: 'mitte' })
  const schildB = messe(texte.schild, 26, true) + 52
  pfad(rund(A - 60 - schildB, LY + 16, schildB, 52, 26), { fuell: '#FFFFFF', alpha: 0.2 })
  text(texte.schild, A - 60 - schildB / 2, LY + 51, 26, { fett: true, farbe: '#FFFFFF', ausrichtung: 'mitte' })
  const nameB = A - 60 - schildB - 28 - (RAND + LG + 24)
  const nameG = passend(schule.name ?? '', 36, 22, nameB, false)
  text(kuerzen(schule.name ?? '', nameG, nameB, false), RAND + LG + 24, LY + 54, nameG, { farbe: f.sub })

  // Titel: höchstens drei Zeilen
  let tg = 96
  while (tg > 56 && umbrechen(event.titel, tg, BREITE, 9, true).length > (tg > 74 ? 2 : 3)) tg -= 6
  const zeilen = umbrechen(event.titel, tg, BREITE, 3, true)
  for (const n of notenband(L - 10, zeilen.length > 1 ? 470 : 420, A - L + 20, 200, zeilen.length > 1 ? 0.28 : 0.45)) s.push({ ...n, clip: links })
  zeilen.forEach((t, i) => text(t, RAND, 262 + tg * 0.72 + i * tg * 1.1, tg, { fett: true, farbe: '#FFFFFF' }))

  // Kalenderblatt mit Datum und Ort
  const KB = 164, KH = 176, KY = U - 66 - KH
  pfad(rund(RAND, KY, KB, KH, 32), { fuell: '#FFFFFF' })
  text(z.monat, RAND + KB / 2, KY + 50, 32, { fett: true, farbe: f.hero, ausrichtung: 'mitte' })
  text(z.tag, RAND + KB / 2, KY + 144, 98, { fett: true, ausrichtung: 'mitte' })
  const dx = RAND + KB + 32, db = A - 60 - dx
  const ort = event.ort ? umbrechen(event.ort, 32, db, 2, false) : []
  let y = KY + (ort.length > 1 ? 42 : ort.length ? 58 : 80)
  text(`${z.wochentag}, ${z.uhr}`, dx, y, passend(`${z.wochentag}, ${z.uhr}`, 46, 28, db, true), { fett: true, farbe: '#FFFFFF' })
  y += 48
  text(z.datum, dx, y, passend(z.datum, 34, 24, db, false), { farbe: f.sub })
  ort.forEach((t, i) => text(t, dx, y + 46 + i * 40, 32, { farbe: f.sub }))

  // Rechter Teil: Rahmen und Abriss
  const rechts = `M ${A} ${O + N} C ${A + N * K} ${O + N} ${A + N} ${O + N * K} ${A + N} ${O} L ${R - E} ${O} C ${R - ke} ${O} ${R} ${O + ke} ${R} ${O + E} L ${R} ${U - E} C ${R} ${U - ke} ${R - ke} ${U} ${R - E} ${U} L ${A + N} ${U} C ${A + N} ${U - N * K} ${A + N * K} ${U - N} ${A} ${U - N}`
  pfad(rechts, { linie: f.tint, dicke: 5 })
  pfad(`M ${A} ${O + N + 22} L ${A} ${U - N - 22}`, { linie: '#BBBBC2', dicke: 7, strich: [0, 22], rund: true })

  // QR-Code mit Ecken
  s.push({ art: 'qr', qr, x: QX, y: QY, g: QG })
  const AB = 24, EK = 62, x0 = QX - AB, x1 = QX + QG + AB, y0 = QY - AB, y1 = QY + QG + AB, rr = 30, kk = rr * (1 - K)
  for (const d of [
    `M ${x0} ${y0 + EK} L ${x0} ${y0 + rr} C ${x0} ${y0 + kk} ${x0 + kk} ${y0} ${x0 + rr} ${y0} L ${x0 + EK} ${y0}`,
    `M ${x1 - EK} ${y0} L ${x1 - rr} ${y0} C ${x1 - kk} ${y0} ${x1} ${y0 + kk} ${x1} ${y0 + rr} L ${x1} ${y0 + EK}`,
    `M ${x1} ${y1 - EK} L ${x1} ${y1 - rr} C ${x1} ${y1 - kk} ${x1 - kk} ${y1} ${x1 - rr} ${y1} L ${x1 - EK} ${y1}`,
    `M ${x0 + EK} ${y1} L ${x0 + rr} ${y1} C ${x0 + kk} ${y1} ${x0} ${y1 - kk} ${x0} ${y1 - rr} L ${x0} ${y1 - EK}`,
  ]) pfad(d, { linie: f.hero, dicke: 8, rund: true })

  // Nummer, Preise, Kästchen, Hinweis
  const M = (A + R) / 2, RB = R - A - 90
  text(`${texte.nummer} ${String(papier.nummer).padStart(4, '0')}`, M, QY + QG + 104, 58, { fett: true, ausrichtung: 'mitte' })
  // Preise groß und untereinander (gut lesbar, auch ohne Brille)
  const preisZeilen = preise.ermaessigt ? [`${texte.normal} ${preise.normal}`, `${texte.ermaessigt} ${preise.ermaessigt}`] : [preise.normal]
  preisZeilen.forEach((t, i) => text(t, M, QY + QG + 170 + i * 54, passend(t, 42, 26, RB, false), { ausrichtung: 'mitte' }))
  let hy = QY + QG + 170 + preisZeilen.length * 54 + 26
  if (preise.ermaessigt) {
    const g = 36, kb = 40, tb = messe(texte.ankreuzen, g, false), kx = M - (kb + 18 + tb) / 2
    pfad(rund(kx, hy - kb + 7, kb, kb, 7), { linie: '#111114', dicke: 4 })
    text(texte.ankreuzen, kx + kb + 18, hy, g)
    hy += 70
  }
  const hinweis = umbrechen(texte.hinweis, 29, RB, 3, false)
  hinweis.forEach((t, i) => text(t, M, Math.max(hy, U - 44 - hinweis.length * 37) + i * 37 + 18, 29, { farbe: '#55555C', ausrichtung: 'mitte' }))
  return s
}
