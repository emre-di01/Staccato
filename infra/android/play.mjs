// Google Play Developer API ohne Zusatzpakete – siehe docs/android.md
//   node infra/android/play.mjs hoechster                     höchster versionCode aller Spuren (0 = noch keiner)
//   node infra/android/play.mjs hochladen <aab> [spur] [status]  AAB hochladen und in die Spur stellen
// Spur: internal (Standard), alpha (geschlossener Test), beta, production
// Status: completed (Standard) oder draft (Pflicht, solange die App bei Play noch nie veröffentlicht war)
// Dienstkonto: STACCATO_PLAY_KONTO oder ~/.staccato-android/play-dienstkonto.json
import { readFileSync, statSync } from 'node:fs'
import { createSign } from 'node:crypto'
import { homedir } from 'node:os'

const PAKET = 'de.staccato.app'
const API = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PAKET}`
const QUELLE = new URL(process.env.STACCATO_QUELLE ? `file://${process.env.STACCATO_QUELLE}/` : '../../', import.meta.url)
const KONTO = process.env.STACCATO_PLAY_KONTO || `${homedir()}/.staccato-android/play-dienstkonto.json`

function b64url(x) { return Buffer.from(x).toString('base64url') }

async function token() {
  const k = JSON.parse(readFileSync(KONTO, 'utf8'))
  const jetzt = Math.floor(Date.now() / 1000)
  const kopf = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const inhalt = b64url(JSON.stringify({
    iss: k.client_email, scope: 'https://www.googleapis.com/auth/androidpublisher',
    aud: 'https://oauth2.googleapis.com/token', iat: jetzt, exp: jetzt + 3600,
  }))
  const sig = createSign('RSA-SHA256').update(`${kopf}.${inhalt}`).sign(k.private_key, 'base64url')
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${kopf}.${inhalt}.${sig}` }),
  })
  const j = await r.json()
  if (!j.access_token) throw new Error(`Anmeldung bei Google fehlgeschlagen: ${JSON.stringify(j)}`)
  return j.access_token
}

async function api(t, pfad, { method = 'GET', body, roh, typ } = {}) {
  const url = pfad.startsWith('http') ? pfad : `${API}${pfad}`
  const r = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${t}`, 'Content-Type': typ || 'application/json' },
    body: roh ?? (body ? JSON.stringify(body) : undefined),
    ...(roh ? { duplex: 'half' } : {}),
  })
  const text = await r.text()
  if (!r.ok) throw new Error(`${method} ${pfad}: ${r.status} ${text}`)
  return text ? JSON.parse(text) : {}
}

async function hoechster(t) {
  const edit = await api(t, '/edits', { method: 'POST', body: {} })
  try {
    const { tracks = [] } = await api(t, `/edits/${edit.id}/tracks`)
    const { bundles = [] } = await api(t, `/edits/${edit.id}/bundles`)
    const codes = [
      ...tracks.flatMap(s => (s.releases || []).flatMap(r => r.versionCodes || [])),
      ...bundles.map(b => b.versionCode),
    ].map(Number)
    return Math.max(0, ...codes)
  } finally {
    await api(t, `/edits/${edit.id}`, { method: 'DELETE' }).catch(() => {})
  }
}

async function versionshinweis() {
  const { CHANGELOG } = await import(new URL('src/changelog.js', QUELLE))
  const e = CHANGELOG[0]
  const text = sprache => e.features.map(f => `• ${f[sprache] || f.de}`).join('\n').slice(0, 500)
  return [
    { language: 'de-DE', text: text('de') },
    { language: 'en-US', text: text('en') },
    { language: 'tr-TR', text: text('tr') },
  ]
}

async function hochladen(t, datei, spur = 'internal', status = 'completed') {
  const edit = await api(t, '/edits', { method: 'POST', body: {} })
  try {
    const groesse = statSync(datei).size
    console.log(`Lade ${datei} hoch (${(groesse / 1e6).toFixed(1)} MB) …`)
    const bundle = await api(t,
      `https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications/${PAKET}/edits/${edit.id}/bundles?uploadType=media`,
      { method: 'POST', roh: readFileSync(datei), typ: 'application/octet-stream' })
    const code = String(bundle.versionCode)
    const name = JSON.parse(readFileSync(new URL('package.json', QUELLE))).version
    await api(t, `/edits/${edit.id}/tracks/${spur}`, {
      method: 'PUT',
      body: { track: spur, releases: [{ name, versionCodes: [code], status, releaseNotes: await versionshinweis() }] },
    })
    await api(t, `/edits/${edit.id}:commit`, { method: 'POST' })
    console.log(`Fertig: versionCode ${code} (${name}) in Spur „${spur}“, Status ${status}`)
  } catch (e) {
    await api(t, `/edits/${edit.id}`, { method: 'DELETE' }).catch(() => {})
    if (/draft app/i.test(e.message) && status !== 'draft') {
      console.log('Die App ist bei Play noch nicht veröffentlicht – lade als Entwurf hoch.')
      return hochladen(t, datei, spur, 'draft')
    }
    throw e
  }
}

async function status(t) {
  const edit = await api(t, '/edits', { method: 'POST', body: {} })
  try {
    const { tracks = [] } = await api(t, `/edits/${edit.id}/tracks`)
    for (const s of tracks) for (const r of s.releases || [])
      console.log(`${s.track.padEnd(12)} ${String(r.name || '').padEnd(14)} ${(r.versionCodes || []).join(',').padEnd(10)} ${r.status}`)
    if (!tracks.length) console.log('keine Spuren')
  } finally {
    await api(t, `/edits/${edit.id}`, { method: 'DELETE' }).catch(() => {})
  }
}

const [befehl, ...arg] = process.argv.slice(2)
try {
  statSync(KONTO)
} catch {
  console.error(`Kein Play-Dienstkonto unter ${KONTO} – siehe docs/android.md („Automatisch hochladen“)`)
  process.exit(3)
}
const t = await token()
if (befehl === 'hoechster') console.log(await hoechster(t))
else if (befehl === 'status') await status(t)
else if (befehl === 'hochladen' && arg[0]) await hochladen(t, ...arg)
else { console.error('Aufruf: play.mjs hoechster | status | hochladen <aab> [spur] [status]'); process.exit(2) }
