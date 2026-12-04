// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { t } from '../../i18n/translations'
import { papierEingabe, papierNr, papierSumme, ticketPapierNr } from '../papier'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const sb = vi.hoisted(() => ({ rpc: vi.fn() }))
vi.mock('../../lib/supabase', () => ({ supabase: { rpc: sb.rpc, from: () => ({}), functions: { invoke: async () => ({ error: null }) } } }))
vi.mock('../../context/AppContext', () => ({ useApp: () => ({ T: k => t('de', k), lang: 'de', zeitzone: 'Europe/Berlin', profil: { id: 'ich' }, schule: { id: 's' }, rolle: 'admin', toast: () => {} }) }))
const { default: Kasse } = await import('../einlass/Kasse')
const { papierAuswerten } = await import('../admin/Papiertickets')

const ev = { id: 'ev1', titel: 'Winterkonzert', beginn: '2099-12-12T18:00:00Z', zeitzone: 'Europe/Berlin', ab: '2099-12-12T15:00:00Z', offen: false, helfer: false, preis: 15, frei: 40, kassiert: 0, papier: true }
const TICKETS = {
  7: { ok: true, id: 'p7', nummer: 7, preis: 15, verguenstigt: false },
  8: { ok: true, id: 'p8', nummer: 8, preis: 10, verguenstigt: true },
  3: { ok: false, grund: 'verkauft', nummer: 3 },
}
let root
const text = () => document.body.textContent.replace(/ /g, ' ')
const knoepfe = n => [...document.querySelectorAll('button')].filter(b => (b.getAttribute('aria-label') ?? b.textContent).replace(/ /g, ' ') === n)
const warte = (ms = 20) => act(() => new Promise(r => setTimeout(r, ms)))
const klick = async (n, i = 0) => { await act(async () => knoepfe(n)[i].click()); await warte() }
async function tippe(wert) {
  const feld = document.querySelector('input[inputmode="numeric"]')
  const setze = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
  await act(async () => { setze.call(feld, wert); feld.dispatchEvent(new Event('input', { bubbles: true })) })
  await klick('Hinzufügen')
}
const aufrufe = name => sb.rpc.mock.calls.filter(c => c[0] === name).map(c => c[1])
beforeEach(() => {
  sb.rpc.mockReset()
  sb.rpc.mockImplementation(async (name, werte) => {
    if (name === 'meine_kassen_events') return { data: [ev], error: null }
    if (name === 'papier_finden') return { data: TICKETS[werte.p_eingabe] ?? { ok: false, grund: 'unbekannt' }, error: null }
    if (name === 'papier_verkaufen') return { data: { ok: true, anzahl: werte.p_posten.length }, error: null }
    return { data: [], error: null }
  })
})
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = '' })

describe('Kasse: Papiertickets', () => {
  it('verkauft mehrere eingetippte Tickets mit ihrer aufgedruckten Kategorie, einmal kassiert', async () => {
    root = createRoot(document.body.appendChild(document.createElement('div')))
    await act(async () => root.render(<MemoryRouter><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Kasse /></QueryClientProvider></MemoryRouter>))
    await warte()
    // Vor der Abendkasse öffnet die Kasse direkt bei „Papier“
    expect(text()).toContain('Papiertickets nacheinander scannen')
    await klick('Nummer eintippen')
    await tippe('0007')
    expect(text()).toContain('Nr. 0007 dazu')
    await tippe('8')
    await tippe('8')
    expect(text()).toContain('Nr. 0008 ist schon dabei')
    await tippe('3')
    expect(text()).toContain('Nr. 0003: schon verkauft')
    await tippe('99')
    expect(text()).toContain('Kein Papierticket dieser Veranstaltung')
    expect(text()).toContain('Ermäßigt')
    expect(text()).toContain('Zusammen 25 €')
    await klick('25 € bar erhalten')
    expect(aufrufe('papier_verkaufen')[0]).toMatchObject({
      p_event_id: 'ev1', p_betrag: 25, p_methode: 'bar', p_name: null,
      p_posten: [{ id: 'p7' }, { id: 'p8' }],
    })
    expect(text()).toContain('2 Tickets verkauft')
    expect(text()).toContain('Bitte aushändigen')
  })
})

describe('Papier-Hilfen', () => {
  it('erkennt QR-Inhalt, Code und Nummer', () => {
    const code = 'ab'.repeat(16)
    expect(papierEingabe(`staccato:ticket:${code}`)).toBe(code)
    expect(papierEingabe(code.toUpperCase())).toBe(code)
    expect(papierEingabe(' 0007 ')).toBe('7')
    expect(papierEingabe('Nr. 7')).toBeNull()
    expect(papierEingabe('')).toBeNull()
  })
  it('rechnet cent-genau und formatiert Nummern', () => {
    expect(papierSumme([{ preis: 15.1 }, { preis: 10.2 }])).toBe(25.3)
    expect(papierNr(7)).toBe('0007')
    expect(ticketPapierNr({ ticket_papier: { nummer: 4 } })).toBe(4)
    expect(ticketPapierNr({ ticket_papier: [{ nummer: 5 }] })).toBe(5)
    expect(ticketPapierNr({ ticket_papier: null })).toBeNull()
  })
})

describe('Papiertickets-Übersicht', () => {
  it('führt stornierte unter „Ungültig“, nicht unter „Verkauft“, und zählt sie nicht mit', () => {
    const bestellungen = [{ id: 'b1', status: 'bezahlt', herkunft: 'papier', ticket_zahlungen: [],
      tickets: [{ id: 't1', status: 'storniert', preis: 12, verguenstigt: false }, { id: 't2', status: 'gueltig', preis: 6, verguenstigt: true }] }]
    const papier = [
      { id: 'p1', nummer: 1, status: 'verkauft', ticket_id: 't1' }, { id: 'p2', nummer: 2, status: 'verkauft', ticket_id: 't2' },
      { id: 'p3', nummer: 3, status: 'gesperrt' }, { id: 'p4', nummer: 4, status: 'frei' }, { id: 'p5', nummer: 5, status: 'geloescht' },
    ]
    const { zeilen, stand } = papierAuswerten(papier, bestellungen)
    expect(Object.fromEntries(zeilen.map(z => [z.nummer, z.gruppe]))).toEqual({ 1: 'ungueltig', 2: 'verkauft', 3: 'ungueltig', 4: 'frei' })
    expect(stand).toMatchObject({ gedruckt: 4, verkauft: 1, ermaessigt: 1, betrag: 6, frei: 1, gesperrt: 1, storniert: 1 })
  })
})
