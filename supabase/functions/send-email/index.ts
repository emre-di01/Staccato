import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import nodemailer from 'npm:nodemailer@6'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const SMTP_HOST = Deno.env.get('SMTP_HOST') ?? 'smtp.1blu.de'
const SMTP_PORT = parseInt(Deno.env.get('SMTP_PORT') ?? '465')
const SMTP_USER = Deno.env.get('SMTP_USER') ?? ''
const SMTP_PASS = Deno.env.get('SMTP_PASS') ?? ''
const SMTP_FROM = `Staccato <${Deno.env.get('SMTP_FROM') ?? 'staccato@401dev.de'}>`
const APP_URL   = (Deno.env.get('APP_URL') ?? 'http://localhost:5173').replace(/\/$/, '')

// Eine Verbindung, Mails nacheinander: viele gleichzeitige Verbindungen lehnt der Mailserver
// teilweise ab, dann fehlten einzelne Mails (z. B. bei neuem Lied an alle Kursschüler)
const transport = nodemailer.createTransport({
  host: SMTP_HOST,
  port: SMTP_PORT,
  secure: SMTP_PORT === 465,
  auth: { user: SMTP_USER, pass: SMTP_PASS },
  pool: true,
  maxConnections: 1,
})

// An alle Empfänger schicken; Fehlschläge ins Log statt stillschweigend verwerfen
async function anAlle<T>(art: string, liste: T[], senden: (e: T) => Promise<unknown>) {
  const erg = await Promise.allSettled(liste.map(senden))
  const fehler = erg.filter(r => r.status === 'rejected') as PromiseRejectedResult[]
  if (fehler.length) console.error(`[send-email] ${art}: ${fehler.length} von ${liste.length} fehlgeschlagen –`, String(fehler[0].reason))
  else console.log(`[send-email] ${art}: ${liste.length} verarbeitet`)
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return new Response('Method Not Allowed', { status: 405, headers: CORS })

  const authHeader = req.headers.get('Authorization')
  if (!authHeader?.startsWith('Bearer ')) {
    return new Response('Unauthorized', { status: 401, headers: CORS })
  }

  const userClient = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: authHeader } } },
  )
  const { data: { user }, error: authErr } = await userClient.auth.getUser()
  if (authErr || !user) {
    return new Response('Unauthorized', { status: 401, headers: CORS })
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  )

  let body: Record<string, unknown>
  try { body = await req.json() } catch {
    return new Response('Invalid JSON', { status: 400, headers: CORS })
  }

  // welcome emails contain plaintext passwords — only admin/superadmin may send them
  if (body.type === 'welcome') {
    const { data: profil } = await supabase.from('profiles').select('rolle').eq('id', user.id).single()
    if (!['admin', 'superadmin'].includes(profil?.rolle ?? '')) {
      return new Response('Forbidden', { status: 403, headers: CORS })
    }
  }

  try {
    const { type } = body
    if (type === 'welcome')              await sendWelcome(body, supabase)
    else if (type === 'event_invite')    await sendEventInvite(body, supabase)
    else if (type === 'new_piece')       await sendNewPiece(body, supabase)
    else if (type === 'stunde_abgesagt') await sendStundeAbgesagt(body, supabase)
    else if (type === 'neue_nachricht')  await sendNeueNachricht(body, supabase)
    else if (type === 'hausaufgaben')    await sendHausaufgaben(body, supabase)
    else if (type === 'neues_dokument')  await sendNeuesDokument(body, supabase)
    else if (type === 'rsvp_erinnerung')  await sendRsvpErinnerung(body, supabase)
    else if (type === 'schuleinladung')   await sendSchuleinladung(body, supabase, user.id)
    else if (type === 'tickets')          await sendTickets(body, supabase, userClient, user.id)
    else if (type === 'ticket_reservierung') await sendReservierung(body, supabase, user.id)
    else return new Response(JSON.stringify({ error: 'Unknown type' }), { status: 400, headers: CORS })

    return new Response(JSON.stringify({ ok: true }), { headers: { ...CORS, 'Content-Type': 'application/json' } })
  } catch (err) {
    console.error('[send-email]', err)
    return new Response(JSON.stringify({ error: (err as Error).message }), { status: 500, headers: CORS })
  }
})

// ─── Welcome ──────────────────────────────────────────────────

async function sendWelcome(body: Record<string, unknown>, _supabase: ReturnType<typeof createClient>) {
  const { email, voller_name, passwort, rolle } = body as {
    email: string; voller_name: string; passwort: string; rolle: string
  }
  const rollenText: Record<string, string> = {
    schueler: 'Schüler/in', lehrer: 'Lehrer/in',
    eltern: 'Elternteil', admin: 'Administrator/in', superadmin: 'Administrator/in',
  }
  await transport.sendMail({
    from: SMTP_FROM,
    to: email,
    subject: 'Willkommen bei Staccato – deine Zugangsdaten',
    html: html(`
      <h2 style="margin:0 0 8px;color:#1e293b">Hallo ${esc(voller_name)},</h2>
      <p style="margin:0 0 20px;color:#475569">dein Konto bei <strong>Staccato</strong> wurde angelegt.
      Du bist als <strong>${esc(rollenText[rolle] ?? rolle)}</strong> registriert.</p>

      <table style="background:#f8fafc;border-radius:10px;padding:20px;width:100%;border-collapse:collapse">
        <tr><td style="padding:6px 0;color:#64748b;font-size:14px;width:120px">E-Mail</td>
            <td style="padding:6px 0;font-weight:600;color:#1e293b">${esc(email)}</td></tr>
        <tr><td style="padding:6px 0;color:#64748b;font-size:14px">Passwort</td>
            <td style="padding:6px 0;font-weight:600;color:#1e293b">${esc(passwort)}</td></tr>
      </table>

      <p style="margin:20px 0 8px;color:#475569">Melde dich jetzt an und ändere dein Passwort unter <em>Profil → Passwort ändern</em>.</p>
      <a href="${APP_URL}${rolePfad(rolle)}" style="display:inline-block;background:#6366f1;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:700;font-size:15px">Zur App</a>
    `),
  })
}

// ─── Event Invitation ─────────────────────────────────────────

async function sendEventInvite(body: Record<string, unknown>, supabase: ReturnType<typeof createClient>) {
  const { event_id, profil_id } = body as { event_id: string; profil_id: string }

  // Nur an tatsächlich Eingeladene (sonst ließe sich jedem eine Einladung schicken)
  const { data: tn } = await supabase.from('event_teilnehmer').select('profil_id').eq('event_id', event_id).eq('profil_id', profil_id).maybeSingle()
  if (!tn) return

  const [{ data: event }, { data: profil }, { data: { user } }] = await Promise.all([
    supabase.from('events').select('titel, typ, beginn, ende, ort, beschreibung').eq('id', event_id).single(),
    supabase.from('profiles').select('voller_name, rolle, email_benachrichtigungen').eq('id', profil_id).single(),
    supabase.auth.admin.getUserById(profil_id),
  ])

  if (!user?.email || !event) return
  if (profil?.email_benachrichtigungen?.event_invite === false) return

  const beginn = new Date(event.beginn as string)
  const datum  = beginn.toLocaleDateString('de-DE', { weekday:'long', day:'numeric', month:'long', year:'numeric' })
  const uhrzeit = beginn.toLocaleTimeString('de-DE', { hour:'2-digit', minute:'2-digit' })
  const typLabel: Record<string, string> = {
    konzert: 'Konzert', vorspiel: 'Vorspiel', pruefung: 'Prüfung',
    veranstaltung: 'Veranstaltung', sonstiges: 'Veranstaltung',
  }

  await transport.sendMail({
    from: SMTP_FROM,
    to: user.email,
    subject: `Einladung: ${event.titel}`,
    html: html(`
      <h2 style="margin:0 0 8px;color:#1e293b">Hallo ${esc(profil?.voller_name ?? '')},</h2>
      <p style="margin:0 0 20px;color:#475569">du wurdest zu folgendem ${esc(typLabel[event.typ as string] ?? 'Event')} eingeladen:</p>

      <table style="background:#f8fafc;border-radius:10px;padding:20px;width:100%;border-collapse:collapse">
        <tr><td style="padding:6px 0;color:#64748b;font-size:14px;width:100px">Titel</td>
            <td style="padding:6px 0;font-weight:700;color:#1e293b;font-size:16px">${esc(event.titel as string)}</td></tr>
        <tr><td style="padding:6px 0;color:#64748b;font-size:14px">Datum</td>
            <td style="padding:6px 0;color:#1e293b">${datum}</td></tr>
        <tr><td style="padding:6px 0;color:#64748b;font-size:14px">Uhrzeit</td>
            <td style="padding:6px 0;color:#1e293b">${uhrzeit} Uhr</td></tr>
        ${event.ort ? `<tr><td style="padding:6px 0;color:#64748b;font-size:14px">Ort</td>
            <td style="padding:6px 0;color:#1e293b">${esc(event.ort as string)}</td></tr>` : ''}
        ${event.beschreibung ? `<tr><td style="padding:6px 0;color:#64748b;font-size:14px;vertical-align:top">Hinweis</td>
            <td style="padding:6px 0;color:#475569;font-size:14px">${esc(event.beschreibung as string)}</td></tr>` : ''}
      </table>

      <p style="margin:20px 0 8px;color:#475569">Bitte bestätige deine Teilnahme in der App.</p>
      <a href="${APP_URL}${rolePfad(profil?.rolle ?? '')}/events" style="display:inline-block;background:#6366f1;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:700;font-size:15px">Zur Veranstaltung →</a>
    `),
  })
}

// ─── New Piece ────────────────────────────────────────────────

async function sendNewPiece(body: Record<string, unknown>, supabase: ReturnType<typeof createClient>) {
  const { unterricht_id, stueck_id } = body as { unterricht_id: string; stueck_id: string }

  const [{ data: stueck }, { data: kurs }, { data: schuelerListe }] = await Promise.all([
    supabase.from('stuecke').select('titel, komponist').eq('id', stueck_id).single(),
    supabase.from('unterricht').select('name').eq('id', unterricht_id).single(),
    supabase.from('unterricht_schueler').select('schueler_id').eq('unterricht_id', unterricht_id).eq('status', 'aktiv'),
  ])

  if (!stueck || !kurs || !schuelerListe?.length) return

  await anAlle('new_piece', schuelerListe,
    async ({ schueler_id }: { schueler_id: string }) => {
      const [{ data: profil }, { data: { user } }] = await Promise.all([
        supabase.from('profiles').select('voller_name, email_benachrichtigungen').eq('id', schueler_id).single(),
        supabase.auth.admin.getUserById(schueler_id),
      ])
      if (!user?.email) return
      if (profil?.email_benachrichtigungen?.new_piece === false) return

      await transport.sendMail({
        from: SMTP_FROM,
        to: user.email,
        subject: `Neues Stück in deinem Kurs: ${stueck.titel}`,
        html: html(`
          <h2 style="margin:0 0 8px;color:#1e293b">Hallo ${esc(profil?.voller_name ?? '')},</h2>
          <p style="margin:0 0 20px;color:#475569">
            Im Kurs <strong>${esc(kurs.name as string)}</strong> wurde ein neues Stück hinzugefügt:
          </p>

          <table style="background:#f8fafc;border-radius:10px;padding:20px;width:100%;border-collapse:collapse">
            <tr><td style="padding:6px 0;color:#64748b;font-size:14px;width:120px">Titel</td>
                <td style="padding:6px 0;font-weight:700;color:#1e293b;font-size:16px">${esc(stueck.titel as string)}</td></tr>
            ${stueck.komponist ? `<tr><td style="padding:6px 0;color:#64748b;font-size:14px">Komponist</td>
                <td style="padding:6px 0;color:#1e293b">${esc(stueck.komponist as string)}</td></tr>` : ''}
            <tr><td style="padding:6px 0;color:#64748b;font-size:14px">Kurs</td>
                <td style="padding:6px 0;color:#1e293b">${esc(kurs.name as string)}</td></tr>
          </table>

          <p style="margin:20px 0 8px;color:#475569">Das Stück ist jetzt in deiner Staccato-App verfügbar.</p>
          <a href="${APP_URL}/schueler/kurse" style="display:inline-block;background:#6366f1;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:700;font-size:15px">Zum Kurs →</a>
        `),
      })
    })
}

// ─── Stunde abgesagt ──────────────────────────────────────────

async function sendStundeAbgesagt(body: Record<string, unknown>, supabase: ReturnType<typeof createClient>) {
  const { stunde_id } = body as { stunde_id: string }

  const { data: stunde } = await supabase
    .from('stunden')
    .select('beginn, notizen, unterricht(id, name, unterricht_schueler(schueler_id, status))')
    .eq('id', stunde_id)
    .single()

  if (!stunde) return
  const kurs = stunde.unterricht as { id: string; name: string; unterricht_schueler: { schueler_id: string; status: string }[] } | null
  if (!kurs) return

  const beginn  = new Date(stunde.beginn as string)
  const datum   = beginn.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })
  const uhrzeit = beginn.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
  const ids     = (kurs.unterricht_schueler ?? []).filter(us => us.status === 'aktiv').map(us => us.schueler_id)
  if (!ids.length) return

  await anAlle('stunde_abgesagt', ids, async (sid: string) => {
    const [{ data: profil }, { data: { user } }] = await Promise.all([
      supabase.from('profiles').select('voller_name, email_benachrichtigungen').eq('id', sid).single(),
      supabase.auth.admin.getUserById(sid),
    ])
    if (!user?.email) return
    if (profil?.email_benachrichtigungen?.stunde_abgesagt === false) return

    await transport.sendMail({
      from: SMTP_FROM, to: user.email,
      subject: `Stunde abgesagt: ${kurs.name} am ${datum}`,
      html: html(`
        <h2 style="margin:0 0 8px;color:#1e293b">Hallo ${esc(profil?.voller_name ?? '')},</h2>
        <p style="margin:0 0 20px;color:#475569">eine Stunde in deinem Kurs wurde abgesagt:</p>
        <table style="background:#f8fafc;border-radius:10px;padding:20px;width:100%;border-collapse:collapse">
          <tr><td style="padding:6px 0;color:#64748b;font-size:14px;width:120px">Kurs</td>
              <td style="padding:6px 0;font-weight:700;color:#1e293b">${esc(kurs.name)}</td></tr>
          <tr><td style="padding:6px 0;color:#64748b;font-size:14px">Datum</td>
              <td style="padding:6px 0;color:#1e293b">${datum}</td></tr>
          <tr><td style="padding:6px 0;color:#64748b;font-size:14px">Uhrzeit</td>
              <td style="padding:6px 0;color:#1e293b">${uhrzeit} Uhr</td></tr>
          ${stunde.notizen ? `<tr><td style="padding:6px 0;color:#64748b;font-size:14px;vertical-align:top">Grund</td>
              <td style="padding:6px 0;color:#475569;font-size:14px">${esc(stunde.notizen as string)}</td></tr>` : ''}
        </table>
        <a href="${APP_URL}/schueler/stundenplan" style="display:inline-block;margin-top:24px;background:#6366f1;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:700;font-size:15px">Zum Stundenplan →</a>
      `),
    })
  })
}

// ─── Neue Nachricht ───────────────────────────────────────────

async function sendNeueNachricht(body: Record<string, unknown>, supabase: ReturnType<typeof createClient>) {
  const { typ, empfaenger_id, kurs_id, betreff, inhalt, absender_id, nachricht_id } = body as {
    typ: string; empfaenger_id?: string; kurs_id?: string
    betreff: string; inhalt: string; absender_id: string; nachricht_id?: string
  }

  const { data: absender } = await supabase.from('profiles').select('voller_name').eq('id', absender_id).single()
  const absenderName = absender?.voller_name ?? 'Jemand'

  let empfaengerIds: string[] = []
  let kontextLabel = ''

  if (typ === 'direkt' && empfaenger_id) {
    empfaengerIds = [empfaenger_id]
    kontextLabel  = 'eine direkte Nachricht'
  } else if (typ === 'kurs' && kurs_id) {
    const { data: kurs } = await supabase
      .from('unterricht')
      .select('name, unterricht_schueler(schueler_id, status), unterricht_lehrer(lehrer_id)')
      .eq('id', kurs_id).single()
    if (kurs) {
      kontextLabel = `den Kurs „${(kurs as { name: string }).name}"`
      const sIds = ((kurs as { unterricht_schueler: { schueler_id: string; status: string }[] }).unterricht_schueler ?? [])
        .filter(us => us.status === 'aktiv').map(us => us.schueler_id)
      const lIds = ((kurs as { unterricht_lehrer: { lehrer_id: string }[] }).unterricht_lehrer ?? []).map(ul => ul.lehrer_id)
      empfaengerIds = [...new Set([...sIds, ...lIds])].filter(id => id !== absender_id)
    }
  }

  if (!empfaengerIds.length) return

  await anAlle('neue_nachricht', empfaengerIds, async (eid: string) => {
    const [{ data: profil }, { data: { user } }] = await Promise.all([
      supabase.from('profiles').select('voller_name, rolle, email_benachrichtigungen').eq('id', eid).single(),
      supabase.auth.admin.getUserById(eid),
    ])
    if (!user?.email) return
    if (profil?.email_benachrichtigungen?.new_message === false) return

    const msgUrl = nachricht_id
      ? APP_URL + rolePfad(profil?.rolle ?? '') + '/nachrichten?id=' + nachricht_id
      : APP_URL + rolePfad(profil?.rolle ?? '') + '/nachrichten'

    await transport.sendMail({
      from: SMTP_FROM, to: user.email,
      subject: `Neue Nachricht von ${absenderName}: ${betreff}`,
      html: html(`
        <h2 style="margin:0 0 8px;color:#1e293b">Hallo ${esc(profil?.voller_name ?? '')},</h2>
        <p style="margin:0 0 20px;color:#475569">
          <strong>${esc(absenderName)}</strong> hat dir eine Nachricht in ${esc(kontextLabel)} geschickt:
        </p>
        <table style="background:#f8fafc;border-radius:10px;padding:20px;width:100%;border-collapse:collapse">
          <tr><td style="padding:6px 0;color:#64748b;font-size:14px;width:80px">Betreff</td>
              <td style="padding:6px 0;font-weight:700;color:#1e293b">${esc(betreff)}</td></tr>
          <tr><td style="padding:6px 0;color:#64748b;font-size:14px;vertical-align:top">Nachricht</td>
              <td style="padding:6px 0;color:#475569;font-size:14px;line-height:1.6;white-space:pre-wrap">${esc(inhalt)}</td></tr>
        </table>
        <a href="${msgUrl}" style="display:inline-block;margin-top:24px;background:#6366f1;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:700;font-size:15px">Nachricht öffnen →</a>
      `),
    })
  })
}

// ─── Hausaufgaben ─────────────────────────────────────────────

async function sendHausaufgaben(body: Record<string, unknown>, supabase: ReturnType<typeof createClient>) {
  const { stunde_id, hausaufgaben } = body as { stunde_id: string; hausaufgaben: string }

  const { data: stunde } = await supabase
    .from('stunden')
    .select('beginn, unterricht(id, name, unterricht_schueler(schueler_id, status))')
    .eq('id', stunde_id)
    .single()

  if (!stunde) return
  const kurs = stunde.unterricht as { id: string; name: string; unterricht_schueler: { schueler_id: string; status: string }[] } | null
  if (!kurs) return

  const beginn = new Date(stunde.beginn as string)
  const datum  = beginn.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })
  const ids    = (kurs.unterricht_schueler ?? []).filter(us => us.status === 'aktiv').map(us => us.schueler_id)
  if (!ids.length) return

  await anAlle('hausaufgaben', ids, async (sid: string) => {
    const [{ data: profil }, { data: { user } }] = await Promise.all([
      supabase.from('profiles').select('voller_name, email_benachrichtigungen').eq('id', sid).single(),
      supabase.auth.admin.getUserById(sid),
    ])
    if (!user?.email) return
    if (profil?.email_benachrichtigungen?.hausaufgaben === false) return

    await transport.sendMail({
      from: SMTP_FROM, to: user.email,
      subject: `Hausaufgaben: ${kurs.name}`,
      html: html(`
        <h2 style="margin:0 0 8px;color:#1e293b">Hallo ${esc(profil?.voller_name ?? '')},</h2>
        <p style="margin:0 0 20px;color:#475569">für die Stunde vom <strong>${datum}</strong> gibt es Hausaufgaben:</p>
        <table style="background:#f8fafc;border-radius:10px;padding:20px;width:100%;border-collapse:collapse">
          <tr><td style="padding:6px 0;color:#64748b;font-size:14px;width:120px">Kurs</td>
              <td style="padding:6px 0;font-weight:700;color:#1e293b">${esc(kurs.name)}</td></tr>
          <tr><td style="padding:6px 0;color:#64748b;font-size:14px;vertical-align:top">Aufgabe</td>
              <td style="padding:6px 0;color:#1e293b;font-size:14px;line-height:1.6;white-space:pre-wrap">${esc(hausaufgaben)}</td></tr>
        </table>
        <a href="${APP_URL}/schueler/kurse" style="display:inline-block;margin-top:24px;background:#6366f1;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:700;font-size:15px">Zum Kurs →</a>
      `),
    })
  })
}

// ─── Neues Dokument ───────────────────────────────────────────

async function sendNeuesDokument(body: Record<string, unknown>, supabase: ReturnType<typeof createClient>) {
  const { profil_id, name, typ: dokTyp } = body as { profil_id: string; name: string; typ: string }

  const [{ data: profil }, { data: { user } }] = await Promise.all([
    supabase.from('profiles').select('voller_name, email_benachrichtigungen').eq('id', profil_id).single(),
    supabase.auth.admin.getUserById(profil_id),
  ])
  if (!user?.email) return
  if (profil?.email_benachrichtigungen?.neues_dokument === false) return

  const typLabel: Record<string, string> = {
    aufnahmeformular: 'Aufnahmeformular', vertrag: 'Vertrag',
    sepa: 'SEPA-Mandat', einverstaendnis: 'Einverständnis', sonstiges: 'Dokument',
  }

  await transport.sendMail({
    from: SMTP_FROM, to: user.email,
    subject: `Neues Dokument: ${name}`,
    html: html(`
      <h2 style="margin:0 0 8px;color:#1e293b">Hallo ${esc(profil?.voller_name ?? '')},</h2>
      <p style="margin:0 0 20px;color:#475569">ein neues Dokument wurde in dein Profil hochgeladen:</p>
      <table style="background:#f8fafc;border-radius:10px;padding:20px;width:100%;border-collapse:collapse">
        <tr><td style="padding:6px 0;color:#64748b;font-size:14px;width:80px">Name</td>
            <td style="padding:6px 0;font-weight:700;color:#1e293b">${esc(name)}</td></tr>
        <tr><td style="padding:6px 0;color:#64748b;font-size:14px">Typ</td>
            <td style="padding:6px 0;color:#1e293b">${esc(typLabel[dokTyp] ?? dokTyp)}</td></tr>
      </table>
      <p style="margin:20px 0 8px;color:#475569">Du kannst das Dokument in der App unter <em>Profil → Dokumente</em> abrufen.</p>
      <a href="${APP_URL}/profil" style="display:inline-block;background:#6366f1;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:700;font-size:15px">Zum Profil →</a>
    `),
  })
}

// ─── RSVP-Erinnerung ─────────────────────────────────────────

async function sendRsvpErinnerung(body: Record<string, unknown>, supabase: ReturnType<typeof createClient>) {
  const { event_id } = body as { event_id: string }

  const { data: event } = await supabase
    .from('events')
    .select('titel, beginn, ort, beschreibung, typ')
    .eq('id', event_id).single()

  const { data: offene } = await supabase
    .from('event_teilnehmer')
    .select('profil_id')
    .eq('event_id', event_id)
    .eq('zusage', 'offen')

  if (!event || !offene?.length) return

  const beginn  = new Date(event.beginn as string)
  const datum   = beginn.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const uhrzeit = beginn.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })

  await anAlle('rsvp_erinnerung', offene, async ({ profil_id }: { profil_id: string }) => {
    const [{ data: profil }, { data: { user } }] = await Promise.all([
      supabase.from('profiles').select('voller_name, rolle').eq('id', profil_id).single(),
      supabase.auth.admin.getUserById(profil_id),
    ])
    if (!user?.email) return

    await transport.sendMail({
      from: SMTP_FROM, to: user.email,
      subject: `Erinnerung: Bitte zusagen oder absagen – ${event.titel}`,
      html: html(`
        <h2 style="margin:0 0 8px;color:#1e293b">Hallo ${esc(profil?.voller_name ?? '')},</h2>
        <p style="margin:0 0 20px;color:#475569">
          Du hast noch nicht auf folgende Einladung geantwortet. Bitte sage zu oder ab:
        </p>
        <table style="background:#f8fafc;border-radius:10px;padding:20px;width:100%;border-collapse:collapse">
          <tr><td style="padding:6px 0;color:#64748b;font-size:14px;width:100px">Veranstaltung</td>
              <td style="padding:6px 0;font-weight:700;color:#1e293b;font-size:16px">${esc(event.titel as string)}</td></tr>
          <tr><td style="padding:6px 0;color:#64748b;font-size:14px">Datum</td>
              <td style="padding:6px 0;color:#1e293b">${datum}</td></tr>
          <tr><td style="padding:6px 0;color:#64748b;font-size:14px">Uhrzeit</td>
              <td style="padding:6px 0;color:#1e293b">${uhrzeit} Uhr</td></tr>
          ${event.ort ? `<tr><td style="padding:6px 0;color:#64748b;font-size:14px">Ort</td>
              <td style="padding:6px 0;color:#1e293b">${esc(event.ort as string)}</td></tr>` : ''}
        </table>
        <a href="${APP_URL}${rolePfad(profil?.rolle ?? '')}/events" style="display:inline-block;margin-top:24px;background:#6366f1;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:700;font-size:15px">Jetzt antworten →</a>
      `),
    })
  })
}

// ─── Schuleinladung ───────────────────────────────────────────

async function sendSchuleinladung(body: Record<string, unknown>, supabase: ReturnType<typeof createClient>, absenderId: string) {
  // Alle Angaben aus der gespeicherten Einladung – nicht aus dem Request, sonst
  // ließen sich beliebige Mails im Namen einer Schule verschicken
  const { token, voller_name } = body as { token: string; voller_name?: string }
  const { data: einladung } = await supabase.from('schul_einladungen')
    .select('email, rolle, status, eingeladen_von, schulen(name), unterricht(name), profiles!schul_einladungen_eingeladen_von_fkey(voller_name)')
    .eq('token', token).single()
  if (!einladung || einladung.status !== 'offen' || einladung.eingeladen_von !== absenderId) {
    throw new Error('Einladung nicht gefunden')
  }
  const email = einladung.email as string
  const rolle = einladung.rolle as string
  const schule_name = (einladung.schulen as { name?: string } | null)?.name ?? 'Staccato'
  const kurs_name = (einladung.unterricht as { name?: string } | null)?.name
  const eingeladen_von_name = (einladung.profiles as { voller_name?: string } | null)?.voller_name

  const rollenText: Record<string, string> = {
    schueler: 'Schüler/in', lehrer: 'Lehrer/in',
    eltern: 'Elternteil', admin: 'Administrator/in',
    superadmin: 'Administrator/in', vorstand: 'Vorstandsmitglied',
  }

  const inviteUrl = `${APP_URL}/einladung/${token}`
  const anrede    = voller_name ? `Hallo ${esc(voller_name)},` : 'Hallo,'
  const vonText   = eingeladen_von_name ? ` von <strong>${esc(eingeladen_von_name)}</strong>` : ''

  await transport.sendMail({
    from: SMTP_FROM,
    to: email,
    subject: `Einladung zu Staccato – ${schule_name}`,
    html: html(`
      <h2 style="margin:0 0 8px;color:#1e293b">${anrede}</h2>
      <p style="margin:0 0 20px;color:#475569">
        Du hast eine Einladung${vonText} erhalten,
        der Musikschule <strong>${esc(schule_name)}</strong> bei <strong>Staccato</strong>
        als <strong>${esc(rollenText[rolle] ?? rolle)}</strong> beizutreten.${kurs_name ? `
        Du wirst dabei direkt in den Kurs <strong>${esc(kurs_name)}</strong> aufgenommen.` : ''}
      </p>

      <p style="margin:0 0 24px;color:#475569">
        Klicke auf den Button, um dein Konto einzurichten und beizutreten:
      </p>

      <a href="${inviteUrl}" style="display:inline-block;background:#6366f1;color:#fff;padding:14px 32px;border-radius:8px;text-decoration:none;font-weight:700;font-size:15px">
        Einladung annehmen →
      </a>

      <p style="margin:24px 0 8px;color:#94a3b8;font-size:12px">
        Oder kopiere diesen Link: <a href="${inviteUrl}" style="color:#6366f1">${inviteUrl}</a>
      </p>
      <p style="margin:0;color:#94a3b8;font-size:12px">
        Der Link ist 7 Tage gültig.
      </p>
    `),
  })
}

// ─── Tickets ──────────────────────────────────────────────────

// Gültige Tickets einer Bestellung an den Käufer. Auslösen dürfen der Käufer selbst und wer für die
// Veranstaltung kassieren darf (darf_kassieren wird mit den Rechten des Aufrufers geprüft).
async function sendTickets(body: Record<string, unknown>, supabase: ReturnType<typeof createClient>, userClient: ReturnType<typeof createClient>, absenderId: string) {
  const { bestellung_id } = body as { bestellung_id: string }
  const { data: b } = await supabase.from('ticket_bestellungen')
    .select('id, event_id, kaeufer_id, events(titel, beginn, ort, raeume(name)), schulen(name, zeitzone, farbe)')
    .eq('id', bestellung_id).single()
  if (!b) throw new Error('Bestellung nicht gefunden')
  if (b.kaeufer_id !== absenderId) {
    const { data: darf } = await userClient.rpc('darf_kassieren', { p_event_id: b.event_id })
    if (darf !== true) throw new Error('Bestellung nicht gefunden')
  }
  if (!b.kaeufer_id) throw new Error('Kein Empfänger')

  const [{ data: tickets }, { data: profil }, { data: { user } }] = await Promise.all([
    supabase.from('tickets').select('id, code, preis').eq('bestellung_id', b.id).eq('status', 'gueltig').order('preis').order('id'),
    supabase.from('profiles').select('voller_name, sprache').eq('id', b.kaeufer_id).single(),
    supabase.auth.admin.getUserById(b.kaeufer_id as string),
  ])
  if (!tickets?.length) throw new Error('Keine gültigen Tickets')
  if (!user?.email) throw new Error('Keine E-Mail-Adresse')

  const event = b.events as { titel: string; beginn: string; ort: string | null; raeume: { name: string } | null }
  const { ticketMail } = await import('./tickets.ts')
  const mail = await ticketMail({
    name: (profil?.voller_name as string) ?? '', lang: (profil?.sprache as string) ?? 'de',
    event: { titel: event.titel, beginn: event.beginn, ort: event.ort || event.raeume?.name || null },
    schule: b.schulen as { name: string; zeitzone: string | null; farbe: string | null },
    tickets: tickets as { id: string; code: string; preis: number }[],
    link: `${APP_URL}/tickets?event=${b.event_id}`,
  })
  await transport.sendMail({ from: SMTP_FROM, to: user.email, subject: mail.subject, html: mail.html, attachments: mail.attachments })
}

// Bestätigung der eigenen Reservierung mit Betrag und Frist (nur an den Käufer, nur von ihm ausgelöst)
async function sendReservierung(body: Record<string, unknown>, supabase: ReturnType<typeof createClient>, absenderId: string) {
  const { bestellung_id } = body as { bestellung_id: string }
  const { data: b } = await supabase.from('ticket_bestellungen')
    .select('id, event_id, kaeufer_id, status, frist, events(titel, beginn, ort, raeume(name)), schulen(name, zeitzone)')
    .eq('id', bestellung_id).single()
  if (!b || b.kaeufer_id !== absenderId || b.status !== 'reserviert' || new Date(b.frist as string) <= new Date()) {
    throw new Error('Reservierung nicht gefunden')
  }
  const [{ data: tickets }, { data: profil }, { data: { user } }] = await Promise.all([
    supabase.from('tickets').select('preis').eq('bestellung_id', b.id).eq('status', 'reserviert'),
    supabase.from('profiles').select('voller_name, sprache').eq('id', absenderId).single(),
    supabase.auth.admin.getUserById(absenderId),
  ])
  if (!tickets?.length) throw new Error('Keine reservierten Tickets')
  if (!user?.email) throw new Error('Keine E-Mail-Adresse')

  const event = b.events as { titel: string; beginn: string; ort: string | null; raeume: { name: string } | null }
  const { reservierungMail } = await import('./reservierung.ts')
  const mail = reservierungMail({
    name: (profil?.voller_name as string) ?? '', lang: (profil?.sprache as string) ?? 'de',
    event: { titel: event.titel, beginn: event.beginn, ort: event.ort || event.raeume?.name || null },
    schule: b.schulen as { name: string; zeitzone: string | null },
    anzahl: tickets.length,
    betrag: tickets.reduce((s, t) => s + Math.round(Number(t.preis) * 100), 0) / 100,
    frist: b.frist as string,
    link: `${APP_URL}/tickets?event=${b.event_id}`,
  })
  await transport.sendMail({ from: SMTP_FROM, to: user.email, subject: mail.subject, html: html(mail.content) })
}

// ─── Helpers ──────────────────────────────────────────────────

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

function esc(str: string): string {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')
}

function html(content: string): string {
  return `<!DOCTYPE html><html lang="de"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Staccato</title></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:40px 20px">
  <tr><td align="center">
    <table width="100%" style="max-width:560px;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,.08)">
      <tr><td style="background:#6366f1;padding:28px 32px">
        <p style="margin:0;color:#fff;font-size:22px;font-weight:800;letter-spacing:-.5px">🎵 Staccato</p>
        <p style="margin:4px 0 0;color:#c7d2fe;font-size:13px">Musikschule</p>
      </td></tr>
      <tr><td style="padding:32px">
        ${content}
        <hr style="margin:32px 0;border:none;border-top:1px solid #e2e8f0">
        <p style="margin:0;color:#94a3b8;font-size:12px">Diese Nachricht wurde automatisch von Staccato versandt. Bitte nicht direkt antworten.</p>
      </td></tr>
    </table>
  </td></tr>
</table>
</body></html>`
}
