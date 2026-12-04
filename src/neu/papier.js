// Papiertickets: Hilfen für Kasse, Einlass und Übersicht

// Nummer wie auf dem Ticket: 7 → „0007“
export const papierNr = n => String(n ?? '').padStart(4, '0')

// Nummer des Papiertickets an einem Ticket aus der Bestellungsabfrage (tickets(..., ticket_papier(nummer)))
export function ticketPapierNr(ticket) {
  const p = Array.isArray(ticket?.ticket_papier) ? ticket.ticket_papier[0] : ticket?.ticket_papier
  return p?.nummer ?? null
}

// Eingabe an der Kasse: QR-Inhalt, reiner Code oder Nummer (führende Nullen erlaubt). null = nichts Brauchbares
export function papierEingabe(text) {
  const t = String(text ?? '').trim()
  const code = t.startsWith('staccato:ticket:') ? t.slice('staccato:ticket:'.length) : t
  if (/^[0-9a-f]{32}$/i.test(code)) return code.toLowerCase()
  if (/^\d{1,6}$/.test(t)) return String(Number(t))
  return null
}

// Summe der Posten in Euro (Cent-genau). posten: [{ preis_normal, preis_verguenstigt, verguenstigt }]
export const papierSumme = posten =>
  posten.reduce((s, p) => s + Math.round((p.verguenstigt ? p.preis_verguenstigt : p.preis_normal) * 100), 0) / 100
