// Papiertickets einer Veranstaltung: drucken, Stand, Liste nach Nummer, verlorene sperren (nur Admins).
// Verkauft wird an der Kasse; ein verkauftes Ticket öffnet die Bestellung (Zahlart ändern, stornieren).
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Ban, Printer, RotateCcw, ScanLine, Ticket, Trash2 } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useApp } from '../../context/AppContext'
import { Blatt, Feld, Knopf, Segment, Gruppe, Trenner, Zeile, Leer, Laden, FehlerText, eingabeStil } from '../../ui'
import { useNeuLaden } from '../daten'
import { dateiSpeichern } from '../dateiSpeichern'
import { tagLabel, uhrzeit } from '../zeit'
import { bestellungenAuswerten, euro, useTicketEinstellungen, eventEnde } from '../tickets'
import { papierNr } from '../papier'
import { useBestellungen, BestellungBlatt } from './TicketBestellungen'

// Ungültig = gesperrt (unverkauft) oder verkauft und danach storniert
const FILTER = ['frei', 'verkauft', 'ungueltig']
const ZAHLART = { bar: 'pt_bar', karte: 'pt_karte', ueberweisung: 'pt_ueberweisung' }

export function usePapier(eventId) {
  return useQuery({
    queryKey: ['na-papier', eventId],
    enabled: !!eventId,
    queryFn: async () => {
      const { data, error } = await supabase.from('ticket_papier')
        .select('id, nummer, code, preis, verguenstigt, status, ticket_id, erstellt_am, gesperrt_am')
        .eq('event_id', eventId).order('nummer')
      if (error) throw error
      return data
    },
  })
}

// Gedruckte Papiertickets mit ihrem Verkauf (Bestellung und Ticket) und der Gesamtstand
export function papierAuswerten(papier, bestellungen) {
  const { liste } = bestellungenAuswerten(bestellungen)
  const zuTicket = new Map(liste.flatMap(b => b.tickets.map(t => [t.id, { b, t }])))
  // Gelöschte zählen nirgends mit (ihre Nummern bleiben trotzdem belegt)
  const zeilen = (papier ?? []).filter(p => p.status !== 'geloescht').map(p => {
    const x = { ...p, ...(p.ticket_id ? zuTicket.get(p.ticket_id) : null) }
    const storniert = x.status === 'verkauft' && ['storniert', 'verfallen'].includes(x.t?.status)
    return { ...x, storniert, gruppe: x.status === 'gesperrt' || storniert ? 'ungueltig' : x.status }
  })
  const verkauft = zeilen.filter(p => p.gruppe === 'verkauft' && p.t)
  return {
    zeilen,
    stand: {
      gedruckt: zeilen.length,
      verkauft: verkauft.length,
      normal: verkauft.filter(p => !p.t.verguenstigt).length,
      ermaessigt: verkauft.filter(p => p.t.verguenstigt).length,
      betrag: verkauft.reduce((s, p) => s + Math.round(p.t.preis * 100), 0) / 100,
      frei: zeilen.filter(p => p.status === 'frei').length,
      gesperrt: zeilen.filter(p => p.status === 'gesperrt').length,
      storniert: zeilen.filter(p => p.storniert).length,
    },
  }
}

export default function Papiertickets({ ev, onClose }) {
  const { T, lang, zeitzone, schule, toast, confirm } = useApp()
  const neuLaden = useNeuLaden()
  const navigate = useNavigate()
  const { data: papier, isLoading, isError } = usePapier(ev.id)
  const { data: bestellungen, isLoading: laedtB } = useBestellungen(ev.id)
  const [filter, setFilter] = useState('frei')
  const [offenId, setOffenId] = useState(null)
  const [drucken, setDrucken] = useState(false)
  const [anzahl, setAnzahl] = useState('9')
  const [ermaessigt, setErmaessigt] = useState(false)
  const { data: einstellungen } = useTicketEinstellungen(ev.id)
  const mitErmaessigt = einstellungen?.preis_verguenstigt != null
  const [sendet, setSendet] = useState(false)
  const [fehler, setFehler] = useState('')

  const { zeilen, stand } = papierAuswerten(papier, bestellungen)
  const zeit = iso => `${tagLabel(iso, zeitzone, lang, T)}, ${uhrzeit(iso, zeitzone, lang)}`
  const offen = zeilen.find(p => p.id === offenId)

  async function pdf(liste) {
    if (!liste.length) return
    try {
      const { papierPdf } = await import('../ticketPdf')
      // Konzertfoto (Titelbild der Veranstaltung); ohne Foto die Schulfarbe
      const fotoUrl = ev.bild_pfad ? (await supabase.storage.from('event-bilder').createSignedUrl(ev.bild_pfad, 600)).data?.signedUrl : null
      dateiSpeichern(await papierPdf({ tickets: liste, event: ev, schule, fotoUrl, T, lang }))
      toast(T('tk_gespeichert_pdf'), 'success')
    } catch { toast(T('tk_pdf_fehler'), 'error') }
  }

  async function neuDrucken() {
    const n = Number(anzahl)
    if (!Number.isInteger(n) || n < 1 || n > 200) { setFehler(T('pt_fehler_anzahl')); return }
    setSendet(true)
    setFehler('')
    const { data, error } = await supabase.rpc('papiertickets_anlegen', { p_event_id: ev.id, p_anzahl: n, p_verguenstigt: mitErmaessigt && ermaessigt })
    if (error || !data.ok) { setSendet(false); setFehler(T(error ? 'tk_laden_fehler' : `pt_fehler_${data.grund}`)); return }
    const { data: neu, error: e2 } = await supabase.from('ticket_papier')
      .select('id, nummer, code, preis, verguenstigt').eq('event_id', ev.id).gte('nummer', data.von).lte('nummer', data.bis).order('nummer')
    neuLaden('na-papier', 'n-kassen-events')
    if (e2) { setSendet(false); setFehler(T('tk_laden_fehler')); return }
    await pdf(neu)
    setSendet(false)
    setDrucken(false)
    setFilter('frei')
  }

  async function sperren(p, gesperrt) {
    setSendet(true)
    const { data, error } = await supabase.rpc('papierticket_sperren', { p_id: p.id, p_gesperrt: gesperrt })
    setSendet(false)
    neuLaden('na-papier')
    if (error || !data.ok) { toast(T(error ? 'tk_laden_fehler' : 'pt_fehler_verkauft'), 'error'); return }
    toast(T(gesperrt ? 'pt_gesperrt_ok' : 'pt_frei_ok'), 'success')
    setOffenId(null)
  }

  // Nur unverkaufte; ausgedruckte werden damit ungültig
  async function loeschen(liste) {
    if (!liste.length) return
    if (!await confirm(T('pt_loeschen_frage').replace('{n}', liste.length), { confirmLabel: T('pt_loeschen') })) return
    setSendet(true)
    const { data, error } = await supabase.rpc('papiertickets_loeschen', { p_event_id: ev.id, p_ids: liste.map(p => p.id) })
    setSendet(false)
    neuLaden('na-papier', 'n-kassen-events')
    if (error || !data.ok) { toast(T('tk_laden_fehler'), 'error'); return }
    toast(T(data.anzahl === 1 ? 'pt_geloescht_1' : 'pt_geloescht_n').replace('{n}', data.anzahl), 'success')
    setOffenId(null)
  }

  if (offen?.b) return <BestellungBlatt b={offen.b} onClose={() => setOffenId(null)} />
  if (offen) return (
    <Blatt titel={`${T('pt_nr')} ${papierNr(offen.nummer)}`} onClose={() => setOffenId(null)}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ fontSize: 17, color: 'var(--text-2)' }}>
          {offen.status === 'gesperrt' ? T('pt_status_gesperrt_am').replace('{zeit}', zeit(offen.gesperrt_am)) : T('pt_status_frei_am').replace('{zeit}', zeit(offen.erstellt_am))}
        </div>
        <Gruppe style={{ margin: 0 }}>
          <Zeile titel={T(offen.verguenstigt ? 'pt_ermaessigt' : 'pt_normal')} wert={euro(offen.preis, lang)} wertFarbe="var(--text)" chevron={false} />
        </Gruppe>
        {offen.status === 'frei' && <>
          <Knopf voll variante="sekundaer" icon={Printer} onClick={() => pdf([offen])} disabled={sendet}>{T('pt_nochmal_drucken')}</Knopf>
          <Knopf voll variante="gefahr" icon={Ban} onClick={() => sperren(offen, true)} disabled={sendet}>{T('pt_sperren')}</Knopf>
          <div style={{ fontSize: 15, color: 'var(--text-2)', lineHeight: 1.45 }}>{T('pt_sperren_hinweis')}</div>
        </>}
        {offen.status === 'gesperrt' && <Knopf voll variante="sekundaer" icon={RotateCcw} onClick={() => sperren(offen, false)} disabled={sendet}>{T('pt_entsperren')}</Knopf>}
        <Knopf voll variante="rahmen" icon={Trash2} onClick={() => loeschen([offen])} disabled={sendet}>{T('pt_loeschen')}</Knopf>
        <div style={{ fontSize: 15, color: 'var(--text-2)', lineHeight: 1.45 }}>{T('pt_loeschen_hinweis')}</div>
      </div>
    </Blatt>
  )

  const sichtbar = zeilen.filter(p => p.gruppe === filter).sort((a, b) => filter === 'verkauft' ? b.nummer - a.nummer : a.nummer - b.nummer)
  return (
    <Blatt titel={T('pt_titel')} onClose={onClose}>
      {isLoading || laedtB ? <Laden hoehe={240} /> : isError ? <FehlerText>{T('tk_laden_fehler')}</FehlerText> : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {zeilen.length === 0 && !drucken && <div style={{ fontSize: 17, lineHeight: 1.45, color: 'var(--text-2)' }}>{T('pt_erklaerung')}</div>}
          {zeilen.length > 0 && (
            <Gruppe style={{ margin: 0 }}>
              <Zeile titel={T('pt_gedruckt')} wert={String(stand.gedruckt)} wertFarbe="var(--text)" chevron={false} />
              <Trenner />
              <Zeile titel={T('pt_verkauft')} untertitel={stand.verkauft ? T('pt_verkauft_davon').replace('{normal}', stand.normal).replace('{ermaessigt}', stand.ermaessigt) : null}
                wert={stand.verkauft ? `${stand.verkauft} · ${euro(stand.betrag, lang)}` : '0'} wertFarbe="var(--text)" chevron={false} />
              <Trenner />
              <Zeile titel={T('pt_noch_frei')} wert={String(stand.frei)} wertFarbe="var(--text)" chevron={false} />
              {stand.gesperrt > 0 && <><Trenner /><Zeile titel={T('pt_gesperrt')} wert={String(stand.gesperrt)} wertFarbe="var(--text)" chevron={false} /></>}
              {stand.storniert > 0 && <><Trenner /><Zeile titel={T('pt_ticket_storniert')} wert={String(stand.storniert)} wertFarbe="var(--text)" chevron={false} /></>}
            </Gruppe>
          )}

          {/* Verkaufen: Tickets scannen oder Nummer eintippen, einmal kassieren */}
          {!drucken && stand.frei > 0 && Date.now() <= eventEnde(ev) && (
            <Knopf voll icon={ScanLine} onClick={() => navigate(`/kasse?event=${ev.id}&ansicht=papier`)} style={{ height: 64, fontSize: 20 }}>{T('pt_verkaufen')}</Knopf>
          )}
          {drucken ? <>
            {mitErmaessigt && (
              <Feld label={T('pt_kategorie')}>
                <Segment label={T('pt_kategorie')} wert={ermaessigt ? 'e' : 'n'} onChange={v => setErmaessigt(v === 'e')}
                  optionen={[['n', `${T('pt_normal')} · ${euro(einstellungen.preis_normal, lang)}`], ['e', `${T('pt_ermaessigt')} · ${euro(einstellungen.preis_verguenstigt, lang)}`]]} />
              </Feld>
            )}
            <Feld label={T('pt_wie_viele')} hinweis={T('pt_wie_viele_hinweis')}>
              <input value={anzahl} inputMode="numeric" onChange={e => { setAnzahl(e.target.value.replace(/\D/g, '')); setFehler('') }} style={eingabeStil} />
            </Feld>
            {fehler && <div role="alert"><FehlerText>{fehler}</FehlerText></div>}
            <Knopf voll icon={Printer} onClick={neuDrucken} disabled={sendet}>{T('pt_drucken_los')}</Knopf>
            <Knopf voll variante="rahmen" onClick={() => { setDrucken(false); setFehler('') }} disabled={sendet}>{T('cancel')}</Knopf>
          </> : <Knopf voll variante={stand.frei > 0 ? 'sekundaer' : 'primaer'} icon={Printer} onClick={() => setDrucken(true)}>{T(zeilen.length ? 'pt_weitere_drucken' : 'pt_drucken')}</Knopf>}

          {zeilen.length > 0 && !drucken && <>
            <Segment label={T('n_filter')} wert={filter} onChange={setFilter}
              optionen={FILTER.map(f => [f, `${T(`pt_filter_${f}`)} (${zeilen.filter(p => p.gruppe === f).length})`])} />
            {filter === 'frei' && stand.frei > 0 && <>
              <Knopf voll variante="sekundaer" icon={Printer} onClick={() => pdf(sichtbar)} disabled={sendet}>{T('pt_freie_drucken').replace('{n}', stand.frei)}</Knopf>
              <Knopf voll variante="rahmen" icon={Trash2} onClick={() => loeschen(sichtbar)} disabled={sendet}>{T('pt_freie_loeschen').replace('{n}', stand.frei)}</Knopf>
            </>}
            {filter === 'ungueltig' && stand.gesperrt > 0 && <Knopf voll variante="rahmen" icon={Trash2} onClick={() => loeschen(sichtbar.filter(p => p.status === 'gesperrt'))} disabled={sendet}>{T('pt_gesperrte_loeschen').replace('{n}', stand.gesperrt)}</Knopf>}
            {sichtbar.length === 0 ? <Leer text={T('pt_keine')} /> : (
              <Gruppe style={{ margin: 0 }}>
                {sichtbar.map((p, i) => (
                  <div key={p.id}>
                    {i > 0 && <Trenner />}
                    <Zeile icon={Ticket} titel={`${T('pt_nr')} ${papierNr(p.nummer)}`} onClick={() => setOffenId(p.id)}
                      untertitel={p.status === 'verkauft' && p.t ? [
                        T(p.t.verguenstigt ? 'pt_ermaessigt' : 'pt_normal'),
                        p.b.zahlung ? T(ZAHLART[p.b.zahlung.methode] ?? 'pt_bar') : null,
                        zeit(p.b.erstellt_am),
                        p.b.zahlung?.person?.voller_name,
                        p.b.kaeufer_name,
                        ['storniert', 'eingeloest'].includes(p.t.status) ? T(`pt_ticket_${p.t.status}`) : null,
                      ].filter(Boolean).join(' · ') : [T(p.verguenstigt ? 'pt_ermaessigt' : 'pt_normal'), p.status === 'gesperrt' ? `${T('pt_gesperrt')} ${zeit(p.gesperrt_am)}` : null].filter(Boolean).join(' · ')}
                      wert={euro(p.status === 'verkauft' && p.t ? p.t.preis : p.preis, lang)}
                      wertFarbe={p.t?.status === 'storniert' ? 'var(--danger)' : 'var(--text)'} />
                  </div>
                ))}
              </Gruppe>
            )}
          </>}
        </div>
      )}
    </Blatt>
  )
}
