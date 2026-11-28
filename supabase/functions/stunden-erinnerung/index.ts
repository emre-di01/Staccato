import { createClient } from 'jsr:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'
import { kontoDateienLoeschen } from '../_shared/kontoDateien.ts'

const VAPID_PUBLIC_KEY  = Deno.env.get('VAPID_PUBLIC_KEY')!
const VAPID_PRIVATE_KEY = Deno.env.get('VAPID_PRIVATE_KEY')!
const VAPID_SUBJECT     = Deno.env.get('VAPID_SUBJECT')!
const APP_URL           = (Deno.env.get('APP_URL') ?? 'http://localhost:5173').replace(/\/$/, '')

webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY)

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
)

Deno.serve(async (req) => {
  // Nur interner Aufruf via pg_cron/pg_net erlaubt — kein öffentlicher Zugriff
  const secret = req.headers.get('x-internal-secret')
  if (!secret || secret !== Deno.env.get('INTERNAL_SECRET')) {
    return new Response('Forbidden', { status: 403 })
  }
  // Nur Weg und Kennwort prüfen, nichts versenden
  if (req.headers.get('x-nur-pruefen')) return new Response('ok – geprüft', { status: 200 })

  // Weitere interne Aufträge: pg_cron konto-dateien-loeschen, Trigger ticket_bestellung_melden
  const { aufgabe, bestellung_id, ereignis } = await req.json().catch(() => ({})) as { aufgabe?: string; bestellung_id?: string; ereignis?: string }
  if (aufgabe === 'dateien') return await kontoDateienLoeschen(supabase)
  if (aufgabe === 'ticket_admin' && bestellung_id && ereignis) {
    const { ticketAnAdmins } = await import('./ticketMeldung.ts')
    return await ticketAnAdmins(supabase, webpush, APP_URL, bestellung_id, ereignis)
  }
  if (aufgabe) return new Response('Unbekannte Aufgabe', { status: 400 })

  const jetzt = new Date()
  const morgenStart = new Date(jetzt)
  morgenStart.setDate(jetzt.getDate() + 1)
  morgenStart.setHours(0, 0, 0, 0)
  const morgenEnde = new Date(morgenStart)
  morgenEnde.setHours(23, 59, 59, 999)

  // Alle Stunden von morgen laden
  const { data: stunden } = await supabase
    .from('stunden')
    .select('id, beginn, unterricht_id, unterricht(name, schule_id)')
    .gte('beginn', morgenStart.toISOString())
    .lte('beginn', morgenEnde.toISOString())
    .eq('status', 'geplant')

  if (!stunden?.length) {
    console.log('Keine Stunden morgen')
    return new Response('ok – keine Stunden', { status: 200 })
  }

  let gesendet = 0
  let gemailt = 0

  for (const stunde of stunden) {
    const unterrichtId = stunde.unterricht_id
    const kursName = (stunde.unterricht as { name: string } | null)?.name ?? 'Unterricht'
    const uhrzeit = new Date(stunde.beginn).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' })

    // Schüler + Lehrer des Kurses
    const [{ data: schuelerListe }, { data: lehrerListe }] = await Promise.all([
      supabase.from('unterricht_schueler').select('schueler_id').eq('unterricht_id', unterrichtId).eq('status', 'aktiv'),
      supabase.from('unterricht_lehrer').select('lehrer_id').eq('unterricht_id', unterrichtId),
    ])

    const alleIds = [
      ...(schuelerListe ?? []).map((r: { schueler_id: string }) => r.schueler_id),
      ...(lehrerListe  ?? []).map((r: { lehrer_id:   string }) => r.lehrer_id),
    ]
    if (!alleIds.length) continue

    // Einstellungen laden: Push (Standard an) und E-Mail (Standard aus)
    const { data: prefs } = await supabase
      .from('profiles')
      .select('id, rolle, voller_name, email_benachrichtigungen')
      .in('id', alleIds)

    const rolleMap = Object.fromEntries((prefs ?? []).map((p: { id: string; rolle: string }) => [p.id, p.rolle]))
    const pfadFuer = (id: string) => (rolleMap[id] === 'lehrer' ? '/lehrer/anwesenheit' : '/schueler/stundenplan')

    // E-Mail an alle, die die Terminerinnerung per Mail eingeschaltet haben
    const perMail = (prefs ?? []).filter((p: { email_benachrichtigungen: Record<string, unknown> | null }) =>
      p.email_benachrichtigungen?.lesson_reminder === true)
    for (const p of perMail as { id: string; voller_name: string | null }[]) {
      try {
        const { data: { user } } = await supabase.auth.admin.getUserById(p.id)
        if (!user?.email) continue
        await erinnerungsMail(user.email, p.voller_name ?? '', kursName, uhrzeit, APP_URL + pfadFuer(p.id))
        gemailt++
      } catch (e) {
        console.error('Erinnerungsmail fehlgeschlagen:', String(e))
      }
    }

    const empfaenger = (prefs ?? []).filter((p: { email_benachrichtigungen: Record<string, unknown> | null }) => {
      const push = p.email_benachrichtigungen?.push as Record<string, boolean> | undefined
      return push?.erinnerung !== false
    })
    if (!empfaenger.length) continue

    const { data: subs } = await supabase
      .from('push_subscriptions')
      .select('endpoint, p256dh, auth_key, user_id')
      .in('user_id', empfaenger.map((p: { id: string }) => p.id))
    if (!subs?.length) continue

    await Promise.allSettled(subs.map(async (sub: { endpoint: string; p256dh: string; auth_key: string; user_id: string }) => {
      const payload = JSON.stringify({
        title: `⏰ Morgen: ${kursName}`,
        body: `Um ${uhrzeit} Uhr`,
        url: APP_URL + pfadFuer(sub.user_id),
      })
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth_key } },
          payload,
        )
        gesendet++
      } catch (err: unknown) {
        const status = (err as { statusCode?: number }).statusCode
        if (status === 404 || status === 410) {
          await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
        }
      }
    }))
  }

  console.log(`Erinnerungen gesendet: ${gesendet} Push, ${gemailt} Mails`)
  return new Response(`ok – ${gesendet} Erinnerungen gesendet, ${gemailt} Mails`, { status: 200 })
})

// ─── E-Mail ───────────────────────────────────────────────────
// nodemailer erst bei Bedarf laden (die meisten Tage gibt es keine Mail-Empfänger)
let transport: { sendMail: (m: Record<string, unknown>) => Promise<unknown> } | null = null
async function erinnerungsMail(an: string, name: string, kurs: string, uhrzeit: string, link: string) {
  if (!transport) {
    const nodemailer = (await import('npm:nodemailer@6')).default
    const port = parseInt(Deno.env.get('SMTP_PORT') ?? '465')
    transport = nodemailer.createTransport({
      host: Deno.env.get('SMTP_HOST') ?? 'smtp.1blu.de', port, secure: port === 465,
      auth: { user: Deno.env.get('SMTP_USER') ?? '', pass: Deno.env.get('SMTP_PASS') ?? '' },
      pool: true, maxConnections: 1,
    })
  }
  const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  await transport.sendMail({
    from: `Staccato <${Deno.env.get('SMTP_FROM') ?? 'staccato@401dev.de'}>`,
    to: an,
    subject: `Erinnerung: morgen ${kurs} um ${uhrzeit} Uhr`,
    html: `<!DOCTYPE html><html lang="de"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Staccato</title></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:40px 20px"><tr><td align="center">
<table width="100%" style="max-width:560px;background:#fff;border-radius:16px;overflow:hidden">
<tr><td style="background:#6366f1;padding:28px 32px"><p style="margin:0;color:#fff;font-size:22px;font-weight:800">🎵 Staccato</p></td></tr>
<tr><td style="padding:32px">
<h2 style="margin:0 0 8px;color:#1e293b">Hallo ${esc(name)},</h2>
<p style="margin:0 0 20px;color:#475569">morgen hast du Unterricht:</p>
<table style="background:#f8fafc;border-radius:10px;padding:20px;width:100%;border-collapse:collapse">
<tr><td style="padding:6px 0;color:#64748b;font-size:14px;width:120px">Kurs</td><td style="padding:6px 0;font-weight:700;color:#1e293b">${esc(kurs)}</td></tr>
<tr><td style="padding:6px 0;color:#64748b;font-size:14px">Uhrzeit</td><td style="padding:6px 0;color:#1e293b">${uhrzeit} Uhr</td></tr>
</table>
<a href="${link}" style="display:inline-block;margin-top:24px;background:#6366f1;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:700;font-size:15px">Zum Stundenplan →</a>
<hr style="margin:32px 0;border:none;border-top:1px solid #e2e8f0">
<p style="margin:0;color:#94a3b8;font-size:12px">Diese Erinnerung kannst du in der App unter Einstellungen → E-Mail abschalten.</p>
</td></tr></table></td></tr></table></body></html>`,
  })
}
