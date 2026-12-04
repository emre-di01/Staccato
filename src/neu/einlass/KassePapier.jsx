// Kasse: vorgedruckte Papiertickets verkaufen. Alle Tickets nacheinander scannen (oder Nummer eintippen),
// je Ticket Normal oder Ermäßigt wählen, einmal kassieren. Erst dann sind sie gültig.
import { useRef, useState } from 'react'
import { Banknote, CreditCard, Hash, ScanLine, X } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useApp } from '../../context/AppContext'
import { Gruppe, Trenner, Knopf, FehlerText, Feld, eingabeStil } from '../../ui'
import { useKameraScan, KameraVollbild } from '../kamera'
import { sicherAusfuehren, geldKurz } from '../tickets'
import { papierEingabe, papierNr, papierSumme } from '../papier'

const QR_FORMATE = ['qr_code']
const GLEICHER_CODE_MS = 4000
const GRUENDE = ['geschlossen', 'anzahl', 'nicht_frei', 'preis', 'zu_wenig_frei', 'betrag', 'methode', 'verboten', 'netz']

// Ticket suchen. Ergebnis { ok, … } oder { ok: false, grund, nummer?, event_titel? }
async function finden(eventId, eingabe) {
  try {
    const { data, error } = await supabase.rpc('papier_finden', { p_event_id: eventId, p_eingabe: eingabe })
    if (!error) return data
    return { ok: false, grund: error.code === '42501' ? 'verboten' : 'netz' }
  } catch { return { ok: false, grund: 'netz' } }
}

export default function KassePapier({ ev, onFertig }) {
  const { T, lang } = useApp()
  const [posten, setPosten] = useState([])        // [{ id, nummer, preis_normal, preis_verguenstigt, verguenstigt }]
  const [eintippen, setEintippen] = useState(false)
  const [eingabe, setEingabe] = useState('')
  const [scannt, setScannt] = useState(false)
  const [name, setName] = useState('')
  const [meldung, setMeldung] = useState(null)    // { ok, text }
  const [sendet, setSendet] = useState(false)
  const [fehler, setFehler] = useState('')
  const [netz, setNetz] = useState(false)
  // bleibt bei Wiederholung nach Netzfehler gleich, damit nichts doppelt verkauft wird
  const [vorgang, setVorgang] = useState(() => crypto.randomUUID())
  const [unklar, setUnklar] = useState(false)     // Netzfehler: Liste erst nach Klärung änderbar
  const [methode, setMethode] = useState(null)
  const listeRef = useRef(posten)
  listeRef.current = posten

  const betrag = papierSumme(posten)
  const gesperrt = m => sendet || (netz && methode !== m)

  // Meldung zu einem gefundenen oder abgelehnten Ticket; fügt gefundene hinzu
  async function hinzufuegen(text) {
    const code = papierEingabe(text)
    if (!code) return { ok: false, text: T('pt_fehler_eingabe') }
    const r = await finden(ev.id, code)
    if (!r.ok) {
      const nr = r.nummer ? `${T('pt_nr')} ${papierNr(r.nummer)}: ` : ''
      return { ok: false, text: nr + T(`pt_kasse_${['unbekannt', 'falsche_veranstaltung', 'verkauft', 'gesperrt', 'verboten'].includes(r.grund) ? r.grund : 'netz'}`).replace('{titel}', r.event_titel ?? '') }
    }
    if (listeRef.current.some(p => p.id === r.id)) return { ok: true, text: T('pt_schon_dabei').replace('{nr}', papierNr(r.nummer)) }
    const neu = [...listeRef.current, { id: r.id, nummer: r.nummer, preis_normal: Number(r.preis_normal), preis_verguenstigt: r.preis_verguenstigt == null ? null : Number(r.preis_verguenstigt), verguenstigt: false }]
    listeRef.current = neu
    setPosten(neu)
    setFehler('')
    return { ok: true, text: T('pt_dazu').replace('{nr}', papierNr(r.nummer)) }
  }

  async function eintippenFertig(e) {
    e.preventDefault()
    const m = await hinzufuegen(eingabe)
    setMeldung(m)
    if (m.ok) setEingabe('')
  }

  function umschalten(id, verguenstigt) {
    setFehler('')
    setPosten(posten.map(p => p.id === id ? { ...p, verguenstigt } : p))
  }

  async function verkaufen(m) {
    setMethode(m)
    setUnklar(true)
    setSendet(true)
    setFehler('')
    const r = await sicherAusfuehren('papier_verkaufen', {
      p_event_id: ev.id, p_posten: posten.map(p => ({ id: p.id, verguenstigt: p.verguenstigt })),
      p_betrag: betrag, p_vorgang: vorgang, p_methode: m, p_name: name.trim() || null,
    })
    setSendet(false)
    setNetz(r.grund === 'netz')
    if (r.ok) {
      setUnklar(false); setPosten([]); setName(''); setMeldung(null); setVorgang(crypto.randomUUID())
      onFertig({ anzahl: r.anzahl, papier: true })
      return
    }
    const nr = r.nummer ? ` (${T('pt_nr')} ${papierNr(r.nummer)})` : ''
    setFehler(T(`pt_verkauf_${GRUENDE.includes(r.grund) ? r.grund : 'netz'}`) + nr)
  }

  // Der Server hat abgelehnt, es wurde nichts gebucht
  function neuBeginnen() {
    setUnklar(false); setFehler(''); setNetz(false); setVorgang(crypto.randomUUID())
  }

  return (
    <div style={{ margin: '0 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
      <Knopf voll icon={ScanLine} onClick={() => { setMeldung(null); setScannt(true) }} disabled={unklar} style={{ height: 64, fontSize: 20 }}>{T(posten.length ? 'pt_weiteres_scannen' : 'pt_scannen')}</Knopf>
      {eintippen ? (
        <form onSubmit={eintippenFertig} style={{ display: 'flex', gap: 10, alignItems: 'flex-end' }}>
          <div style={{ flex: 1 }}>
            <Feld label={T('pt_nummer_eingeben')}>
              <input value={eingabe} inputMode="numeric" autoFocus disabled={unklar} onChange={e => { setEingabe(e.target.value); setMeldung(null) }} style={eingabeStil} />
            </Feld>
          </div>
          <Knopf type="submit" disabled={unklar || !eingabe.trim()} style={{ height: 52 }}>{T('pt_hinzufuegen')}</Knopf>
        </form>
      ) : <Knopf voll variante="rahmen" icon={Hash} onClick={() => setEintippen(true)} disabled={unklar}>{T('pt_nummer_eintippen')}</Knopf>}
      {meldung && <div role={meldung.ok ? 'status' : 'alert'} style={{ fontSize: 17, fontWeight: 600, color: meldung.ok ? 'var(--success)' : 'var(--danger)' }}>{meldung.text}</div>}

      {posten.length === 0 ? (
        <p style={{ margin: '6px 0 0', fontSize: 17, lineHeight: 1.45, color: 'var(--text-2)' }}>{T('pt_kasse_leer')}</p>
      ) : <>
        <Gruppe style={{ margin: 0 }}>
          {posten.map((p, i) => (
            <div key={p.id}>
              {i > 0 && <Trenner />}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 64, padding: '8px 4px 8px 16px' }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 17, fontWeight: 700 }}>{T('pt_nr')} {papierNr(p.nummer)}</div>
                  <div style={{ fontSize: 15, color: 'var(--text-2)' }}>{geldKurz(p.verguenstigt ? p.preis_verguenstigt : p.preis_normal, lang)}</div>
                </div>
                {p.preis_verguenstigt != null && (
                  <div role="group" aria-label={`${T('pt_nr')} ${papierNr(p.nummer)}`} style={{ display: 'flex', padding: 3, borderRadius: 12, background: 'var(--n-fill-2)', gap: 3 }}>
                    {[[false, 'pt_normal'], [true, 'pt_ermaessigt']].map(([v, k]) => (
                      <button key={k} type="button" aria-pressed={p.verguenstigt === v} disabled={unklar} onClick={() => umschalten(p.id, v)}
                        style={{ minHeight: 44, padding: '0 10px', borderRadius: 9, border: 'none', fontFamily: 'inherit', fontSize: 15, fontWeight: 700, cursor: 'pointer',
                          background: p.verguenstigt === v ? 'var(--primary)' : 'transparent', color: p.verguenstigt === v ? 'var(--primary-fg)' : 'var(--text)' }}>{T(k)}</button>
                    ))}
                  </div>
                )}
                <button type="button" aria-label={T('pt_entfernen').replace('{nr}', papierNr(p.nummer))} disabled={unklar} onClick={() => setPosten(posten.filter(x => x.id !== p.id))}
                  style={{ width: 44, height: 44, borderRadius: 22, border: 'none', background: 'transparent', color: 'var(--text-2)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><X size={20} /></button>
              </div>
            </div>
          ))}
        </Gruppe>
        <Feld label={T('pt_name_freiwillig')} hinweis={T('pt_name_hinweis')}>
          <input value={name} maxLength={100} autoComplete="off" disabled={unklar} onChange={e => setName(e.target.value)} style={eingabeStil} />
        </Feld>
        <div style={{ textAlign: 'center', fontSize: 28, fontWeight: 800 }}>{T('tk_zusammen').replace('{betrag}', geldKurz(betrag, lang))}</div>
        {fehler && <div role="alert"><FehlerText>{fehler}</FehlerText></div>}
        <Knopf voll icon={Banknote} onClick={() => verkaufen('bar')} disabled={gesperrt('bar')} style={{ height: 64, fontSize: 20 }}>{T(betrag > 0 ? 'tk_geld_erhalten' : 'pt_ausgeben').replace('{betrag}', geldKurz(betrag, lang))}</Knopf>
        {betrag > 0 && <Knopf voll variante="sekundaer" icon={CreditCard} onClick={() => verkaufen('karte')} disabled={gesperrt('karte')} style={{ height: 64, fontSize: 20 }}>{T('tk_karte_erhalten').replace('{betrag}', geldKurz(betrag, lang))}</Knopf>}
        {/* Nach einem Netzfehler ist offen, ob gebucht wurde: dann nur derselbe Vorgang nochmal */}
        {unklar && !sendet && fehler && !netz && <Knopf voll variante="rahmen" onClick={neuBeginnen}>{T('ka_neu_beginnen')}</Knopf>}
      </>}
      {scannt && <PapierScanner titel={ev.titel} anzahl={posten.length} onTreffer={hinzufuegen} onClose={() => setScannt(false)} />}
    </div>
  )
}

// Kamera bleibt offen: ein Ticket nach dem anderen; unten steht, was zuletzt erkannt wurde
function PapierScanner({ titel, anzahl, onTreffer, onClose }) {
  const { T } = useApp()
  const [meldung, setMeldung] = useState(null)
  const beschaeftigt = useRef(false)
  const letzter = useRef({ text: '', bis: 0 })

  async function erkannt(text) {
    if (beschaeftigt.current || (text === letzter.current.text && Date.now() < letzter.current.bis)) return
    beschaeftigt.current = true
    const m = await onTreffer(text)
    try { navigator.vibrate?.(m.ok ? 80 : [180, 90, 180]) } catch { /* nicht überall erlaubt */ }
    setMeldung(m)
    letzter.current = { text, bis: Date.now() + GLEICHER_CODE_MS }
    beschaeftigt.current = false
  }
  const { videoRef, canvasRef, fehler } = useKameraScan(erkannt, QR_FORMATE, { dauerhaft: true })

  return (
    <KameraVollbild titel={titel} hinweis={T('pt_scan_hinweis')} rahmen={{ w: 260, h: 260 }} onClose={onClose} videoRef={videoRef} canvasRef={canvasRef} fehler={fehler}
      unten={
        <div style={{ padding: '14px 16px calc(14px + env(safe-area-inset-bottom, 0px))', display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'center', textAlign: 'center' }}>
          <div role="status" style={{ minHeight: 26, fontSize: 20, fontWeight: 800, color: meldung ? (meldung.ok ? '#4ADE80' : '#F87171') : '#F5F5F7' }}>
            {meldung?.text ?? (anzahl === 1 ? T('pt_im_korb_1') : T('pt_im_korb_n').replace('{n}', anzahl))}
          </div>
          <button onClick={onClose} style={{ width: 'min(360px, 100%)', height: 60, borderRadius: 16, border: 'none', background: '#FFFFFF', color: '#111114', fontFamily: 'inherit', fontSize: 20, fontWeight: 800, cursor: 'pointer' }}>
            {T('pt_scannen_fertig')}
          </button>
        </div>
      } />
  )
}
