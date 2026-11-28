// Android-App (Capacitor): ersetzt Browserfunktionen, die es in der WebView nicht gibt.
// Wird nur in der App geladen (main.jsx); die Seiten rufen weiter window.open, a.download und navigator.share auf.
import { registerPlugin } from '@capacitor/core'
import { App } from '@capacitor/app'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { t } from '../i18n/translations'
import { setupNativePushListeners } from './nativePush'

const Staccato = registerPlugin('Staccato')
const T = key => t(localStorage.getItem('staccato_lang') || 'de', key)

const alsBase64 = blob => new Promise((resolve, reject) => {
  const r = new FileReader()
  r.onload = () => resolve(r.result.slice(r.result.indexOf(',') + 1))
  r.onerror = () => reject(r.error)
  r.readAsDataURL(blob)
})

const sichererName = name => (name || 'datei').replace(/[\\/:*?"<>|]/g, '_')

async function inCache(blob, name) {
  const { uri } = await Filesystem.writeFile({ path: `teilen/${sichererName(name)}`, data: await alsBase64(blob), directory: Directory.Cache, recursive: true })
  return uri
}

// ─── Herunterladen ────────────────────────────────────────────
async function speichern(url, name) {
  const blob = await (await fetch(url)).blob()
  await Staccato.speichern({ name: sichererName(name), typ: blob.type.split(';')[0] || 'application/octet-stream', daten: await alsBase64(blob), meldung: T('app_gespeichert') })
}

const lokal = a => a.hasAttribute('download') && /^(blob|data):/.test(a.href)
const melden = e => Staccato.meldung({ text: `${T('app_speichern_fehler')} ${e?.message ?? ''}`.trim() })

function downloadsAbfangen() {
  const klick = HTMLAnchorElement.prototype.click
  // Nicht eingehängte Links (document.createElement('a')) lösen im Dokument kein Ereignis aus
  HTMLAnchorElement.prototype.click = function () {
    if (lokal(this)) speichern(this.href, this.download).catch(melden)
    else klick.call(this)
  }
  document.addEventListener('click', e => {
    const a = e.target.closest?.('a[download]')
    if (!a || !lokal(a)) return
    e.preventDefault()
    speichern(a.href, a.download).catch(melden)
  }, true)
}

// ─── window.open: Druckansicht, Datei oder Link ───────────────
export function fensterErsatz(oeffne, drucke) {
  let html = ''
  let gedruckt = false
  const drucken = () => { if (html && !gedruckt) { gedruckt = true; drucke(html) } }
  return {
    closed: false,
    document: { write: s => { html += s }, close: drucken, open() {} },
    print: drucken,
    focus() {},
    close() { this.closed = true },
    get location() { return { assign: oeffne, replace: oeffne, set href(u) { oeffne(u) } } },
    set location(u) { oeffne(String(u)) },
  }
}

function fensterErsetzen() {
  const drucke = html => {
    const titel = new DOMParser().parseFromString(html, 'text/html').title
    Staccato.drucken({ html, titel: titel || 'Staccato' }).catch(melden)
  }
  // Fremde Adressen öffnet Capacitor im Browser bzw. in der passenden App
  const oeffne = u => window.location.assign(u)
  window.open = url => {
    if (url) oeffne(url)
    return fensterErsatz(oeffne, drucke)
  }
}

// ─── Teilen ───────────────────────────────────────────────────
function teilenErsetzen() {
  if (navigator.share) return
  navigator.canShare = () => true
  navigator.share = async ({ files, title, text, url }) => {
    try {
      if (files?.length) await Share.share({ title, text, files: await Promise.all(files.map(f => inCache(f, f.name))) })
      else await Share.share({ title, text, url })
    } catch (e) {
      throw /cancel/i.test(e?.message ?? '') ? new DOMException(e.message, 'AbortError') : e
    }
  }
}

// ─── Navigation ───────────────────────────────────────────────
// Adresse innerhalb der App, sonst null
export function interneAdresse(url, host) {
  try {
    const u = new URL(url, `https://${host}`)
    return u.protocol === 'https:' && u.hostname === host ? u.pathname + u.search + u.hash : null
  } catch { return null }
}

function gehe(ziel) {
  // Anmelde-Links bringen Zugangsdaten mit, die beim Laden gelesen werden
  if (/access_token=|refresh_token=|[?&]code=|error_code=/.test(ziel)) {
    window.history.replaceState(null, '', ziel)
    window.location.reload()
    return
  }
  window.history.pushState(null, '', ziel)
  window.dispatchEvent(new PopStateEvent('popstate'))
}

const WURZEL = /^\/(login|superadmin|admin|lehrer|schueler|vorstand|eltern)?\/?$/

function zurueckTaste({ canGoBack }) {
  // Offenes Blatt oder Modal zuerst schließen; beide hören auf Escape (Modal am Element, Blatt am Fenster)
  const offen = [...document.querySelectorAll('[role="dialog"], [role="alertdialog"]')].at(-1)
  if (offen) { offen.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return }
  if (canGoBack && !WURZEL.test(window.location.pathname)) window.history.back()
  else App.minimizeApp()
}

export function starte() {
  downloadsAbfangen()
  fensterErsetzen()
  teilenErsetzen()
  App.addListener('backButton', zurueckTaste)
  const oeffneIntern = url => {
    const ziel = interneAdresse(url, window.location.hostname)
    if (ziel) gehe(ziel)
  }
  App.addListener('appUrlOpen', ({ url }) => oeffneIntern(url))
  setupNativePushListeners(oeffneIntern)
}
