import { createClient } from 'jsr:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

const VAPID_PUBLIC_KEY  = Deno.env.get('VAPID_PUBLIC_KEY')!
const VAPID_PRIVATE_KEY = Deno.env.get('VAPID_PRIVATE_KEY')!
const VAPID_SUBJECT     = Deno.env.get('VAPID_SUBJECT')!
const APP_URL           = (Deno.env.get('APP_URL') ?? 'http://localhost:5173').replace(/\/$/, '')
const FCM_SA_JSON       = Deno.env.get('FIREBASE_SERVICE_ACCOUNT') ?? ''

webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY)

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
)

// ── FCM HTTP v1 via Service Account JWT ──────────────────────
async function getFcmAccessToken(sa: Record<string, string>): Promise<string> {
  const now = Math.floor(Date.now() / 1000)
  const enc = new TextEncoder()
  const b64url = (buf: ArrayBuffer) =>
    btoa(String.fromCharCode(...new Uint8Array(buf)))
      .replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')

  const header  = b64url(enc.encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).buffer)
  const payload = b64url(enc.encode(JSON.stringify({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now, exp: now + 3600,
  })).buffer)

  const pemBody = sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s/g, '')
  const der     = Uint8Array.from(atob(pemBody), c => c.charCodeAt(0))
  const key     = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'])
  const sig     = b64url(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(`${header}.${payload}`)))

  const res  = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${header}.${payload}.${sig}`,
  })
  const json = await res.json()
  return json.access_token
}

async function sendFcm(fcmToken: string, title: string, body: string, url: string): Promise<boolean> {
  if (!FCM_SA_JSON) return false
  try {
    const sa          = JSON.parse(FCM_SA_JSON)
    const accessToken = await getFcmAccessToken(sa)
    const res         = await fetch(
      `https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: {
            token: fcmToken,
            notification: { title, body },
            data: { url },
            android: { notification: { sound: 'default', channel_id: 'staccato_default' } },
          },
        }),
      },
    )
    if (!res.ok) {
      const err = await res.json()
      if (err?.error?.status === 'NOT_FOUND' || err?.error?.status === 'UNREGISTERED') {
        await supabase.from('push_subscriptions').delete().eq('fcm_token', fcmToken)
      }
      console.error('FCM error:', err?.error?.message)
      return false
    }
    return true
  } catch (e) {
    console.error('FCM send failed:', e)
    return false
  }
}

function rolePfad(rolle: string): string {
  switch (rolle) {
    case 'lehrer':     return '/lehrer'
    case 'schueler':   return '/schueler'
    case 'admin':
    case 'superadmin': return '/admin'
    case 'eltern':     return '/eltern'
    case 'vorstand':   return '/vorstand'
    default:           return ''
  }
}

async function sendPushToRecipients(
  recipients: { id: string; url: string }[],
  title: string,
  body: string,
): Promise<number> {
  if (!recipients.length) return 0
  const urlMap = Object.fromEntries(recipients.map(r => [r.id, r.url]))

  const { data: subs } = await supabase
    .from('push_subscriptions')
    .select('endpoint, p256dh, auth_key, fcm_token, platform, user_id')
    .in('user_id', recipients.map(r => r.id))
  if (!subs?.length) { console.log('No push subscriptions found for users'); return 0 }

  let gesendet = 0
  await Promise.allSettled(subs.map(async sub => {
    const url = urlMap[sub.user_id] ?? APP_URL

    if (sub.platform === 'android' || sub.platform === 'ios') {
      if (sub.fcm_token && await sendFcm(sub.fcm_token, title, body, url)) gesendet++
      return
    }

    // Web Push (VAPID)
    const payload = JSON.stringify({ title, body, url })
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth_key } },
        payload,
      )
      gesendet++
      console.log('Web push sent to', sub.user_id)
    } catch (err: unknown) {
      const status = (err as { statusCode?: number }).statusCode
      console.error('Web push failed for', sub.user_id, status ?? String(err))
      if (status === 404 || status === 410) {
        await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
      }
    }
  }))
  return gesendet
}

const CORS_HEADERS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type' }

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: CORS_HEADERS })
  }

  // ── Interner Aufruf (Datenbank-Trigger ticket_bestellung_melden) ──
  const intern = req.headers.get('x-internal-secret')
  if (intern !== null) {
    if (!Deno.env.get('INTERNAL_SECRET') || intern !== Deno.env.get('INTERNAL_SECRET')) {
      return new Response('Forbidden', { status: 403, headers: CORS_HEADERS })
    }
    const p = await req.json().catch(() => ({})) as { type?: string; bestellung_id?: string; ereignis?: string }
    if (p.type === 'ticket_admin' && p.bestellung_id && p.ereignis) return await ticketAnAdmins(p.bestellung_id, p.ereignis)
    return new Response('missing payload', { status: 400, headers: CORS_HEADERS })
  }

  const authHeader = req.headers.get('Authorization')
  if (!authHeader?.startsWith('Bearer ')) {
    return new Response('Unauthorized', { status: 401, headers: CORS_HEADERS })
  }
  const userClient = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: authHeader } } },
  )
  const { data: { user }, error: authErr } = await userClient.auth.getUser()
  if (authErr || !user) {
    return new Response('Unauthorized', { status: 401, headers: CORS_HEADERS })
  }

  const payload = await req.json()

  // ── Neue Nachricht ──────────────────────────────────────────
  if (payload.nachricht_id) {
    const { data: msg } = await supabase
      .from('nachrichten')
      .select('typ, betreff, gesendet_von, empfaenger_id, kurs_id, schule_id')
      .eq('id', payload.nachricht_id)
      .single()
    if (!msg) return new Response('not found', { status: 404 })

    const { data: sender } = await supabase.from('profiles').select('voller_name').eq('id', msg.gesendet_von).single()

    let rawIds: string[] = []
    if (msg.typ === 'direkt' && msg.empfaenger_id) {
      rawIds = [msg.empfaenger_id]
    } else if (msg.typ === 'broadcast') {
      const { data } = await supabase.from('profiles').select('id').eq('schule_id', msg.schule_id).eq('aktiv', true).neq('id', msg.gesendet_von)
      rawIds = (data ?? []).map((p: { id: string }) => p.id)
    } else if (msg.typ === 'kurs' && msg.kurs_id) {
      const [{ data: schueler }, { data: lehrer }] = await Promise.all([
        supabase.from('unterricht_schueler').select('schueler_id').eq('unterricht_id', msg.kurs_id),
        supabase.from('unterricht_lehrer').select('lehrer_id').eq('unterricht_id', msg.kurs_id),
      ])
      rawIds = [
        ...(schueler ?? []).map((r: { schueler_id: string }) => r.schueler_id),
        ...(lehrer   ?? []).map((r: { lehrer_id:   string }) => r.lehrer_id),
      ].filter(id => id !== msg.gesendet_von)
    }

    const pushKey = msg.typ === 'broadcast' ? 'broadcast' : msg.typ === 'kurs' ? 'kurs' : 'new_message'
    const { data: prefs } = await supabase
      .from('profiles')
      .select('id, rolle, email_benachrichtigungen')
      .in('id', rawIds)
    const recipients = (prefs ?? [])
      .filter((p: { email_benachrichtigungen: Record<string, unknown> | null }) => {
        const push = p.email_benachrichtigungen?.push as Record<string, boolean> | undefined
        return push?.[pushKey] !== false
      })
      .map((p: { id: string; rolle: string }) => ({
        id: p.id,
        url: APP_URL + rolePfad(p.rolle) + '/nachrichten?id=' + payload.nachricht_id,
      }))

    const n = await sendPushToRecipients(recipients, msg.betreff, `von ${sender?.voller_name ?? 'Staccato'}`)
    return new Response(`ok – ${n}`, { headers: { 'Content-Type': 'text/plain' } })
  }

  // ── Neues Stück im Kurs ────────────────────────────────────
  if (payload.type === 'new_piece') {
    const { unterricht_id, stueck_id } = payload as { unterricht_id: string; stueck_id: string }
    const [{ data: stueck }, { data: kurs }, { data: schuelerListe }] = await Promise.all([
      supabase.from('stuecke').select('titel').eq('id', stueck_id).single(),
      supabase.from('unterricht').select('name').eq('id', unterricht_id).single(),
      supabase.from('unterricht_schueler').select('schueler_id').eq('unterricht_id', unterricht_id).eq('status', 'aktiv'),
    ])
    if (!stueck || !kurs) return new Response('not found', { status: 404 })

    const roheIds = (schuelerListe ?? []).map((r: { schueler_id: string }) => r.schueler_id)
    const { data: prefs } = await supabase.from('profiles').select('id, email_benachrichtigungen').in('id', roheIds)
    const recipients = (prefs ?? [])
      .filter((p: { email_benachrichtigungen: Record<string, unknown> | null }) => {
        const push = p.email_benachrichtigungen?.push as Record<string, boolean> | undefined
        return push?.kurs !== false
      })
      .map((p: { id: string }) => ({
        id: p.id,
        url: APP_URL + '/schueler/kurse',
      }))

    const n = await sendPushToRecipients(recipients, `Neues Stück: ${stueck.titel}`, `Im Kurs „${kurs.name}"`)
    return new Response(`ok – ${n}`, { headers: { 'Content-Type': 'text/plain' } })
  }

  // ── Einladung zu einer Veranstaltung ───────────────────────
  // Auslösen dürfen Admins der Schule und wer die Veranstaltung angelegt hat; benachrichtigt
  // werden nur Personen, die tatsächlich als Teilnehmer eingetragen sind.
  if (payload.type === 'event_invite') {
    const { event_id, profil_ids } = payload as { event_id: string; profil_ids: string[] }
    if (!event_id || !Array.isArray(profil_ids) || !profil_ids.length) return new Response('missing payload', { status: 400, headers: CORS_HEADERS })

    const { data: ev } = await supabase.from('events')
      .select('titel, beginn, schule_id, erstellt_von, schulen(zeitzone)').eq('id', event_id).is('geloescht_am', null).maybeSingle()
    if (!ev) return new Response('not found', { status: 404, headers: CORS_HEADERS })

    if (ev.erstellt_von !== user.id) {
      const { data: m } = await supabase.from('schul_mitgliedschaften').select('rolle')
        .eq('user_id', user.id).eq('schule_id', ev.schule_id).in('rolle', ['admin', 'superadmin']).maybeSingle()
      const { data: p } = await supabase.from('profiles').select('rolle').eq('id', user.id).single()
      if (!m && p?.rolle !== 'superadmin') return new Response('Forbidden', { status: 403, headers: CORS_HEADERS })
    }

    const { data: tn } = await supabase.from('event_teilnehmer').select('profil_id').eq('event_id', event_id).in('profil_id', profil_ids.slice(0, 500))
    const ids = (tn ?? []).map((t: { profil_id: string }) => t.profil_id).filter((id: string) => id !== user.id)
    if (!ids.length) return new Response('ok – 0', { headers: { 'Content-Type': 'text/plain' } })

    const { data: prefs } = await supabase.from('profiles').select('id, rolle, email_benachrichtigungen').in('id', ids)
    const recipients = (prefs ?? [])
      .filter((p: { email_benachrichtigungen: Record<string, unknown> | null }) => {
        const push = p.email_benachrichtigungen?.push as Record<string, boolean> | undefined
        return push?.event_invite !== false
      })
      .map((p: { id: string; rolle: string }) => ({ id: p.id, url: APP_URL + rolePfad(p.rolle) + '/events' }))

    const zone = (ev.schulen as { zeitzone?: string } | null)?.zeitzone || 'Europe/Berlin'
    const wann = new Date(ev.beginn as string).toLocaleString('de-DE', { weekday: 'short', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: zone })
    const n = await sendPushToRecipients(recipients, `Einladung: ${ev.titel}`, `${wann} Uhr – bitte zu- oder absagen`)
    return new Response(`ok – ${n}`, { headers: { 'Content-Type': 'text/plain' } })
  }

  return new Response('missing payload', { status: 400 })
})

// Neue Ticketbestellung an die Admins der Schule (Schalter „tickets“, Standard an)
async function ticketAnAdmins(bestellungId: string, ereignis: string): Promise<Response> {
  const text = (t: string) => new Response(t, { headers: { 'Content-Type': 'text/plain' } })
  const { data: b } = await supabase.from('ticket_bestellungen')
    .select('id, schule_id, kaeufer_id, kaeufer_name, demo, events(titel)').eq('id', bestellungId).maybeSingle()
  if (!b) return new Response('not found', { status: 404, headers: CORS_HEADERS })

  const [{ data: tickets }, { data: kaeufer }, { data: admins }] = await Promise.all([
    supabase.from('tickets').select('preis').eq('bestellung_id', b.id),
    b.kaeufer_id ? supabase.from('profiles').select('voller_name').eq('id', b.kaeufer_id).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from('schul_mitgliedschaften').select('user_id').eq('schule_id', b.schule_id).eq('aktiv', true).in('rolle', ['admin', 'superadmin']),
  ])
  const ids = [...new Set((admins ?? []).map((a: { user_id: string }) => a.user_id))].filter(id => id !== b.kaeufer_id)
  if (!ids.length) return text('ok – 0')

  const { data: prefs } = await supabase.from('profiles').select('id, email_benachrichtigungen').in('id', ids)
  const recipients = (prefs ?? [])
    .filter((p: { email_benachrichtigungen: Record<string, unknown> | null }) => {
      const push = p.email_benachrichtigungen?.push as Record<string, boolean> | undefined
      return push?.tickets !== false
    })
    .map((p: { id: string }) => ({ id: p.id, url: APP_URL + '/admin/events' }))

  const anzahl = tickets?.length ?? 0
  const summe = (tickets ?? []).reduce((s: number, t: { preis: number }) => s + Math.round(Number(t.preis) * 100), 0) / 100
  const name = (b.kaeufer_name as string | null) || (kaeufer as { voller_name?: string } | null)?.voller_name || 'Jemand'
  const titel = (b.events as { titel?: string } | null)?.titel ?? 'Veranstaltung'
  const ueberschrift = ereignis === 'reserviert' ? '🎟️ Neue Reservierung' : ereignis === 'online' ? '🎟️ Online verkauft' : '🎟️ Neue Tickets'
  const betrag = summe > 0 ? ` – ${summe.toFixed(2).replace('.', ',')} €` : ''
  const zusatz = (ereignis === 'reserviert' ? ', noch nicht bezahlt' : '') + (b.demo ? ' (Demo)' : '')
  const n = await sendPushToRecipients(recipients, ueberschrift, `${name}: ${anzahl} ${anzahl === 1 ? 'Ticket' : 'Tickets'} für „${titel}“${betrag}${zusatz}`)
  return text(`ok – ${n}`)
}
