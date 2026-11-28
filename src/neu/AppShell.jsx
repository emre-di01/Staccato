import { useEffect, useRef } from 'react'
import { Link, Outlet, useLocation, matchPath } from 'react-router-dom'
import { House, CalendarDays, Music, CircleUser, Users, Landmark, Heart } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { ToastContainer } from '../components/Toast'
import { ConfirmModal } from '../components/ConfirmModal'
import OfflineBanner from '../components/layout/OfflineBanner'
import { GLOBAL_CSS } from '../components/layout/globalCss'
import { UI_CSS } from '../ui'
import { useUngelesen } from './daten'
import { adminReiter } from './admin/navigation'
import AdminSeitenleiste from './admin/Seitenleiste'
import ZiehenAktualisieren from './ZiehenAktualisieren'
import { istRuhig, useVersionBereit } from '../lib/aktualisieren'

// Reiter der neuen Oberfläche je Rolle. `auch` = weitere Pfade, bei denen der Reiter aktiv ist.
const GEMEINSAM = ['/einstellungen', '/profil', '/meine-dateien', '/tickets', '/einlass', '/kasse']
const REITER = {
  schueler: [
    { to: '/schueler',             icon: House,        label: 'n_tab_start',   auch: [] },
    { to: '/schueler/stundenplan', icon: CalendarDays, label: 'n_tab_termine', auch: ['/schueler/events'] },
    { to: '/schueler/repertoire',  icon: Music,        label: 'n_tab_lieder',  auch: [] },
    { to: '/schueler/ich',         icon: CircleUser,   label: 'n_tab_ich',     auch: ['/schueler/profil', '/schueler/nachrichten', '/schueler/kurse', '/schueler/dateien', '/schueler/faq', ...GEMEINSAM] },
  ],
  lehrer: [
    { to: '/lehrer',             icon: House,        label: 'n_tab_start',   auch: [] },
    { to: '/lehrer/anwesenheit', icon: CalendarDays, label: 'n_tab_termine', auch: ['/lehrer/events', '/lehrer/stundenplan'] },
    { to: '/lehrer/kurse',       icon: Users,        label: 'nl_tab_kurse',  auch: ['/lehrer/stunde', '/lehrer/schueler'] },
    { to: '/lehrer/repertoire',  icon: Music,        label: 'n_tab_lieder',  auch: [] },
    { to: '/lehrer/ich',         icon: CircleUser,   label: 'n_tab_ich',     auch: ['/lehrer/profil', '/lehrer/nachrichten', '/lehrer/tools', ...GEMEINSAM] },
  ],
  vorstand: [
    { to: '/vorstand',             icon: House,        label: 'n_tab_start',   auch: [] },
    { to: '/vorstand/stundenplan', icon: CalendarDays, label: 'n_tab_termine', auch: ['/vorstand/events'] },
    { to: '/vorstand/repertoire',  icon: Music,        label: 'n_tab_lieder',  auch: [] },
    { to: '/vorstand/bereich',     icon: Landmark,     label: 'na_vorstand',   auch: ['/vorstand/ziele', '/vorstand/protokolle', '/vorstand/inventar'] },
    { to: '/vorstand/ich',         icon: CircleUser,   label: 'n_tab_ich',     auch: ['/vorstand/profil', '/vorstand/nachrichten', '/vorstand/kurse', '/vorstand/dateien', '/vorstand/faq', '/vorstand/tools', ...GEMEINSAM] },
  ],
  eltern: [
    { to: '/eltern',             icon: House,        label: 'n_tab_start',    auch: [] },
    { to: '/eltern/stundenplan', icon: CalendarDays, label: 'n_tab_termine',  auch: ['/eltern/events'] },
    { to: '/eltern/kinder',      icon: Heart,        label: 'ne_tab_kinder',  auch: [] },
    { to: '/eltern/ich',         icon: CircleUser,   label: 'n_tab_ich',      auch: ['/eltern/profil', '/eltern/nachrichten', '/eltern/dateien', '/eltern/tools', ...GEMEINSAM] },
  ],
}

// Seiten, die schon im neuen Design gebaut sind (bringen eigene Abstände mit)
const NEUE_SEITEN = [
  '/schueler', '/schueler/stundenplan', '/schueler/events', '/schueler/repertoire', '/schueler/repertoire/:stueckId', '/schueler/ich',
  '/schueler/nachrichten', '/schueler/kurse', '/schueler/kurse/:id', '/schueler/dateien', '/schueler/faq', '/schueler/profil',
  '/lehrer', '/lehrer/kurse', '/lehrer/kurse/:id', '/lehrer/stunde/:id', '/lehrer/ich', '/lehrer/profil',
  '/lehrer/anwesenheit', '/lehrer/repertoire', '/lehrer/schueler', '/lehrer/nachrichten', '/lehrer/tools', '/schueler/tools',
  '/lehrer/kurse/:id/repertoire', '/lehrer/events/:id/repertoire', '/schueler/events/:id/repertoire',
  '/lehrer/repertoire/:stueckId', '/lehrer/kurse/:kursId/repertoire/:stueckId', '/lehrer/events/:kursId/repertoire/:stueckId',
  '/schueler/events/:kursId/repertoire/:stueckId', '/lehrer/kurse/:id/unterrichtsmodus',
  '/lehrer/kurse/:id/verwalten', '/lehrer/repertoire/:stueckId/bearbeiten', '/lehrer/stundenplan',
  '/admin', '/admin/unterricht', '/admin/verwaltung', '/admin/ich', '/admin/profil', '/admin/tools', '/admin/mitglieder', '/admin/interessenten', '/admin/nachrichten',
  '/admin/events', '/admin/raeume', '/admin/instrumente', '/admin/inventar', '/admin/ticketshop', '/admin/ticketshop/sumup', '/admin/rechnungen', '/admin/einstellungen',
  '/vorstand/ziele', '/vorstand/protokolle', '/superadmin', '/superadmin/demos',
  '/vorstand', '/vorstand/bereich', '/vorstand/inventar', '/vorstand/stundenplan', '/vorstand/events', '/vorstand/repertoire', '/vorstand/repertoire/:stueckId',
  '/vorstand/events/:id/repertoire', '/vorstand/events/:kursId/repertoire/:stueckId', '/vorstand/kurse', '/vorstand/kurse/:id', '/vorstand/ich',
  '/vorstand/nachrichten', '/vorstand/dateien', '/vorstand/faq', '/vorstand/profil', '/vorstand/tools',
  '/eltern', '/eltern/stundenplan', '/eltern/kinder', '/eltern/kinder/:id', '/eltern/ich', '/eltern/nachrichten', '/eltern/dateien', '/eltern/profil', '/eltern/tools',
  '/admin/kurse', '/admin/kurse/:id', '/admin/kurse/:id/verwalten', '/admin/kurse/:id/repertoire', '/admin/kurse/:id/unterrichtsmodus',
  '/admin/stundenplan', '/admin/woche', '/admin/stunde/:id', '/admin/repertoire', '/admin/repertoire/:stueckId', '/admin/repertoire/:stueckId/bearbeiten',
  '/admin/kurse/:kursId/repertoire/:stueckId', '/admin/events/:id/repertoire', '/admin/events/:kursId/repertoire/:stueckId',
  ...GEMEINSAM,
]
const VOLLBILD = [
  '/schueler/repertoire/:stueckId', '/schueler/events/:kursId/repertoire/:stueckId',
  '/lehrer/repertoire/:stueckId', '/lehrer/kurse/:kursId/repertoire/:stueckId', '/lehrer/events/:kursId/repertoire/:stueckId',
  '/lehrer/kurse/:id/unterrichtsmodus',
  '/admin/repertoire/:stueckId', '/admin/kurse/:kursId/repertoire/:stueckId', '/admin/events/:kursId/repertoire/:stueckId',
  '/admin/kurse/:id/unterrichtsmodus',
  '/vorstand/repertoire/:stueckId', '/vorstand/events/:kursId/repertoire/:stueckId',
]

const passt = (muster, pfad) => muster.some(m => matchPath({ path: m, end: true }, pfad))

// Erster Reiter (Start) nur bei exaktem Pfad, sonst auch für Unterseiten
function istAktiv(reiter, pfad, erster) {
  if (erster) return pfad === reiter.to
  return [reiter.to, ...reiter.auch].some(p => pfad === p || pfad.startsWith(p + '/'))
}

export default function AppShell() {
  const { T, rolle, abo, toasts, removeToast, confirmState, resolveConfirm } = useApp()
  const istAdmin = rolle === 'admin' || rolle === 'superadmin'
  const reiter = istAdmin ? adminReiter(abo) : (REITER[rolle] ?? REITER.schueler)
  const { pathname } = useLocation()
  const { data: ungelesen = [] } = useUngelesen()
  const neueSeite = passt(NEUE_SEITEN, pathname)
  const vollbild  = passt(VOLLBILD, pathname)
  // Neue Version: der nächste Tipp auf einen Reiter lädt die App vollständig neu
  const neueVersion = useVersionBereit()

  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  const leiste = useRef(null)
  useLeisteAusrichten(leiste, rolle === 'superadmin')

  const badgeFuer = r => (r.label === 'n_tab_ich' ? ungelesen.length : 0)

  return (
    <div className="n-shell" style={{ minHeight: '100dvh', background: 'var(--bg)', color: 'var(--text)' }}>
      <a href="#n-inhalt" className="skip-link">{T('n_zum_inhalt')}</a>

      {/* Computer: Seitenleiste */}
      <aside className="n-seitenleiste" aria-label={T('n_hauptmenue')}>
        {istAdmin ? <AdminSeitenleiste ungelesen={ungelesen.length} /> : <>
        <div style={{ padding: '28px 20px 24px', fontSize: 24, fontWeight: 800, letterSpacing: '-0.02em' }}>Staccato</div>
        <nav style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: '0 12px' }}>
          {reiter.map((r, i) => {
            const aktiv = istAktiv(r, pathname, i === 0)
            const Icon = r.icon
            const badge = badgeFuer(r)
            return (
              <Link key={r.to} to={r.to} reloadDocument={neueVersion} aria-current={aktiv ? 'page' : undefined} style={{
                display: 'flex', alignItems: 'center', gap: 14, minHeight: 52, padding: '0 14px', borderRadius: 14, textDecoration: 'none',
                fontSize: 17, fontWeight: aktiv ? 700 : 500, color: aktiv ? 'var(--primary)' : 'var(--text)',
                background: aktiv ? 'var(--n-tint)' : 'transparent',
              }}>
                <Icon aria-hidden="true" size={24} strokeWidth={aktiv ? 2.1 : 1.8} />
                <span style={{ flex: 1 }}>{T(r.label)}</span>
                {badge > 0 && <span style={{ minWidth: 24, height: 24, padding: '0 7px', borderRadius: 12, background: 'var(--primary)', color: 'var(--primary-fg)', fontSize: 14, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{badge > 9 ? '9+' : badge}</span>}
              </Link>
            )
          })}
        </nav>
        </>}
      </aside>

      <main id="n-inhalt" className={`n-inhalt${vollbild ? ' n-vollbild' : ''}`}>
        <OfflineBanner />
        <div key={pathname} className="n-seite" style={neueSeite ? undefined : { maxWidth: 1000, margin: '0 auto', padding: '20px 16px' }}>
          <Outlet />
        </div>
      </main>

      {/* Handy: Reiterleiste */}
      {!vollbild && (
        <nav ref={leiste} className="n-reiterleiste" aria-label={T('n_hauptmenue')}>
          {reiter.map((r, i) => {
            const aktiv = istAktiv(r, pathname, i === 0)
            const Icon = r.icon
            const badge = badgeFuer(r)
            return (
              <Link key={r.to} to={r.to} reloadDocument={neueVersion} aria-current={aktiv ? 'page' : undefined} style={{
                flex: 1, minHeight: 56, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3,
                textDecoration: 'none', fontSize: 13, fontWeight: aktiv ? 700 : 500, color: aktiv ? 'var(--primary)' : 'var(--text-2)', position: 'relative',
              }}>
                <Icon aria-hidden="true" size={26} strokeWidth={aktiv ? 2.1 : 1.8} />
                {T(r.label)}
                {badge > 0 && <span aria-label={`${badge} ${T('n_ungelesen')}`} style={{ position: 'absolute', top: 2, left: 'calc(50% + 8px)', minWidth: 20, height: 20, padding: '0 6px', borderRadius: 10, background: 'var(--primary)', color: 'var(--primary-fg)', fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{badge > 9 ? '9+' : badge}</span>}
              </Link>
            )
          })}
        </nav>
      )}

      <ZiehenAktualisieren aktiv={!vollbild && !istRuhig(pathname)} />
      <ToastContainer toasts={toasts} onRemove={removeToast} />
      {confirmState && (
        <ConfirmModal
          message={confirmState.message}
          sub={confirmState.sub}
          confirmLabel={confirmState.confirmLabel}
          cancelLabel={confirmState.cancelLabel}
          dangerous={confirmState.dangerous ?? true}
          neu
          onConfirm={() => resolveConfirm(true)}
          onCancel={() => resolveConfirm(false)}
        />
      )}

      <style>{GLOBAL_CSS}</style>
      <style>{UI_CSS + SHELL_CSS}</style>
    </div>
  )
}

// iOS (Home-Bildschirm-App): Beim Kaltstart ist das Anzeigefenster um die Höhe der
// Statusleiste zu kurz (unten weißer Streifen, Reiterleiste zu hoch), bis iOS bei der
// ersten Bedienung neu misst. Scrollen hilft nicht (gemessen), deshalb die Viewport-Angabe umschalten.
function iosLuecke() {
  const standalone = navigator.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches
  if (!standalone || !/iPhone|iPod/.test(navigator.userAgent)) return 0
  const hoch = window.matchMedia?.('(orientation: portrait)').matches
  const soll = hoch ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height)
  const luecke = soll - window.innerHeight
  return luecke > 0 && luecke <= 100 ? luecke : 0
}

function useLeisteAusrichten(ref, messen) {
  useEffect(() => {
    let rahmen = 0, versuche = 0
    const ausrichten = () => {
      cancelAnimationFrame(rahmen)
      rahmen = requestAnimationFrame(() => {
        if (iosLuecke() && versuche++ < 8) {
          // Viewport-Angabe kurz umschalten: zwingt iOS, Safe-Area und Fenstergröße neu zu berechnen
          const meta = document.querySelector('meta[name="viewport"]')
          const inhalt = meta?.getAttribute('content')
          if (meta && inhalt) {
            meta.setAttribute('content', inhalt.replace(/,\s*viewport-fit=cover/, ''))
            requestAnimationFrame(() => {
              meta.setAttribute('content', inhalt)
              setTimeout(() => { if (messen) iosMessung('nachher') }, 100)
            })
          }
        }
        const el = ref.current
        if (el) {
          el.style.position = 'absolute'
          void el.offsetHeight
          el.style.position = ''
        }
      })
    }
    if (messen) iosMessung('start')
    const tipp = () => setTimeout(() => iosMessung('nach Tipp'), 300)
    if (messen) window.addEventListener('touchstart', tipp, { once: true, passive: true })
    const zeiten = [0, 150, 500, 1200, 2500].map(ms => setTimeout(ausrichten, ms))
    const sichtbar = () => { if (document.visibilityState === 'visible') ausrichten() }
    const vv = window.visualViewport
    window.addEventListener('resize', ausrichten)
    window.addEventListener('orientationchange', ausrichten)
    window.addEventListener('pageshow', ausrichten)
    document.addEventListener('visibilitychange', sichtbar)
    vv?.addEventListener('resize', ausrichten)
    return () => {
      zeiten.forEach(clearTimeout)
      cancelAnimationFrame(rahmen)
      window.removeEventListener('touchstart', tipp)
      window.removeEventListener('resize', ausrichten)
      window.removeEventListener('orientationchange', ausrichten)
      window.removeEventListener('pageshow', ausrichten)
      document.removeEventListener('visibilitychange', sichtbar)
      vv?.removeEventListener('resize', ausrichten)
    }
  }, [ref, messen])
}

// Nur für Superadmins auf dem iPhone: Messwerte oben einblenden (vorübergehend, zur Fehlersuche)
function iosMessung(wann) {
  if (!iosLuecke() && !document.getElementById('ios-messung')) return
  let el = document.getElementById('ios-messung')
  if (!el) {
    el = document.createElement('div')
    el.id = 'ios-messung'
    el.style.cssText = 'position:fixed;top:env(safe-area-inset-top,0px);left:8px;z-index:99999;font:11px/1.3 monospace;background:rgba(0,0,0,.75);color:#fff;padding:4px 6px;border-radius:6px;pointer-events:none;white-space:pre'
    document.body.appendChild(el)
  }
  const z = `${wann} ${Math.round(performance.now())}ms: iH ${window.innerHeight} vv ${Math.round(window.visualViewport?.height ?? 0)} sH ${screen.height} sa ${navigator.standalone}`
  el.textContent = (el.textContent ? el.textContent + '\n' : '') + z
}

const SHELL_CSS = `
  .n-seitenleiste { display: none; }
  .n-inhalt { padding-bottom: calc(96px + env(safe-area-inset-bottom, 0px)); padding-top: env(safe-area-inset-top, 0px); }
  .n-inhalt.n-vollbild { padding-bottom: 0; }
  .n-reiterleiste {
    position: fixed; left: 0; right: 0; bottom: 0; z-index: 100; display: flex; padding: 6px 8px;
    padding-bottom: calc(6px + env(safe-area-inset-bottom, 0px));
    background: var(--n-bar); backdrop-filter: blur(20px) saturate(160%); -webkit-backdrop-filter: blur(20px) saturate(160%);
    border-top: 1px solid var(--n-sep);
  }
  /* Glas-Effekt: schwebende Reiterleiste wie eine Glaskapsel */
  html[data-liquid] .n-reiterleiste {
    left: 12px; right: 12px; bottom: calc(10px + env(safe-area-inset-bottom, 0px)); padding: 6px 8px;
    border-radius: 32px; border-top: none; backdrop-filter: var(--n-glas-filter); -webkit-backdrop-filter: var(--n-glas-filter);
    box-shadow: var(--n-glas-kante);
  }
  html[data-liquid] .n-inhalt:not(.n-vollbild) { padding-bottom: calc(110px + env(safe-area-inset-bottom, 0px)); }
  @media (min-width: 900px) {
    .n-seitenleiste { display: block; position: fixed; top: 0; bottom: 0; left: 0; width: 260px; border-right: 1px solid var(--n-sep); background: var(--bg); overflow-y: auto; }
    .n-inhalt { margin-left: 260px; padding-bottom: 40px; padding-top: 24px; }
    .n-inhalt.n-vollbild { padding-top: 0; }
    .n-reiterleiste { display: none; }
    html[data-liquid] .n-seitenleiste {
      top: 12px; bottom: 12px; left: 12px; width: 248px; border-right: none; border-radius: 28px;
      background: var(--n-bar); backdrop-filter: var(--n-glas-filter); -webkit-backdrop-filter: var(--n-glas-filter);
      box-shadow: var(--n-glas-kante);
    }
    html[data-liquid] .n-inhalt:not(.n-vollbild) { padding-bottom: 40px; }
    html[data-liquid] .n-inhalt { margin-left: 272px; }
  }
`
