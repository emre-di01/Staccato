// Neue Ticketbestellung an die Admins der Schule (Push-Schalter „tickets“, Standard an).
// Ausgelöst vom Datenbank-Trigger ticket_bestellung_melden über den internen Auftrag 'ticket_admin'.
// deno-lint-ignore-file no-explicit-any
export async function ticketAnAdmins(supabase: any, webpush: any, appUrl: string, bestellungId: string, ereignis: string): Promise<Response> {
  const text = (t: string, status = 200) => new Response(t, { status, headers: { 'Content-Type': 'text/plain' } })
  const { data: b } = await supabase.from('ticket_bestellungen')
    .select('id, schule_id, kaeufer_id, kaeufer_name, demo, events(titel)').eq('id', bestellungId).maybeSingle()
  if (!b) return text('not found', 404)

  const [{ data: tickets }, { data: kaeufer }, { data: admins }] = await Promise.all([
    supabase.from('tickets').select('preis').eq('bestellung_id', b.id),
    b.kaeufer_id ? supabase.from('profiles').select('voller_name').eq('id', b.kaeufer_id).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from('schul_mitgliedschaften').select('user_id').eq('schule_id', b.schule_id).eq('aktiv', true).in('rolle', ['admin', 'superadmin']),
  ])
  const ids = [...new Set((admins ?? []).map((a: { user_id: string }) => a.user_id))].filter(id => id !== b.kaeufer_id)
  if (!ids.length) return text('ok – 0')

  const { data: prefs } = await supabase.from('profiles').select('id, email_benachrichtigungen').in('id', ids)
  const empfaenger = (prefs ?? [])
    .filter((p: { email_benachrichtigungen: Record<string, any> | null }) => p.email_benachrichtigungen?.push?.tickets !== false)
    .map((p: { id: string }) => p.id)
  if (!empfaenger.length) return text('ok – 0')

  const { data: subs } = await supabase.from('push_subscriptions')
    .select('endpoint, p256dh, auth_key, platform').in('user_id', empfaenger)
  const web = (subs ?? []).filter((s: { platform: string | null; endpoint: string | null }) => (s.platform ?? 'web') === 'web' && s.endpoint)
  if (!web.length) return text('ok – 0')

  const anzahl = tickets?.length ?? 0
  const summe = (tickets ?? []).reduce((s: number, t: { preis: number }) => s + Math.round(Number(t.preis) * 100), 0) / 100
  const name = b.kaeufer_name || kaeufer?.voller_name || 'Jemand'
  const titel = b.events?.titel ?? 'Veranstaltung'
  const ueberschrift = ereignis === 'reserviert' ? '🎟️ Neue Reservierung' : ereignis === 'online' ? '🎟️ Online verkauft' : '🎟️ Neue Tickets'
  const betrag = summe > 0 ? ` – ${summe.toFixed(2).replace('.', ',')} €` : ''
  const zusatz = (ereignis === 'reserviert' ? ', noch nicht bezahlt' : '') + (b.demo ? ' (Demo)' : '')
  const payload = JSON.stringify({
    title: ueberschrift,
    body: `${name}: ${anzahl} ${anzahl === 1 ? 'Ticket' : 'Tickets'} für „${titel}“${betrag}${zusatz}`,
    url: appUrl + '/admin/events',
  })

  let gesendet = 0
  await Promise.allSettled(web.map(async (sub: { endpoint: string; p256dh: string; auth_key: string }) => {
    try {
      await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth_key } }, payload)
      gesendet++
    } catch (err: unknown) {
      const status = (err as { statusCode?: number }).statusCode
      console.error('Ticket-Push fehlgeschlagen:', status ?? String(err))
      if (status === 404 || status === 410) await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
    }
  }))
  console.log(`Ticket-Meldung (${ereignis}): ${gesendet} Push`)
  return text(`ok – ${gesendet}`)
}
