-- pgTAP: Papiertickets – drucken, an der Kasse verkaufen, Einlass (läuft in einer Transaktion, ROLLBACK am Ende)
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path TO public, extensions;
SELECT plan(55);

CREATE FUNCTION pg_temp.als(p uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  SET LOCAL ROLE authenticated;
END $$;

-- Schule A: Admin, Helfer (Kasse + Scannen), Schüler; Schule B: Admin
INSERT INTO schulen (id, name, aktiv) VALUES
  ('81111111-1111-1111-1111-111111111111', 'Papier A', true),
  ('82222222-2222-2222-2222-222222222222', 'Papier B', true);
INSERT INTO auth.users (id, aud, role, email, encrypted_password, created_at, updated_at)
SELECT ('8' || n || '000000-0000-0000-0000-000000000000')::uuid, 'authenticated', 'authenticated', 'pt' || n || '@test.local', '', now(), now()
FROM unnest(ARRAY['a', 'b', 'c', 'd']) n;
INSERT INTO profiles (id, voller_name, rolle, schule_id, letzte_schule_id)
SELECT id::uuid, name, rolle::user_rolle, schule::uuid, schule::uuid FROM (VALUES
  ('8a000000-0000-0000-0000-000000000000', 'Admin A',   'admin',    '81111111-1111-1111-1111-111111111111'),
  ('8b000000-0000-0000-0000-000000000000', 'Helfer A',  'schueler', '81111111-1111-1111-1111-111111111111'),
  ('8c000000-0000-0000-0000-000000000000', 'Schüler A', 'schueler', '81111111-1111-1111-1111-111111111111'),
  ('8d000000-0000-0000-0000-000000000000', 'Admin B',   'admin',    '82222222-2222-2222-2222-222222222222')) v(id, name, rolle, schule)
ON CONFLICT (id) DO UPDATE SET voller_name = EXCLUDED.voller_name, rolle = EXCLUDED.rolle, schule_id = EXCLUDED.schule_id, letzte_schule_id = EXCLUDED.letzte_schule_id;
INSERT INTO schul_mitgliedschaften (user_id, schule_id, rolle, aktiv)
SELECT id, schule_id, rolle, true FROM profiles WHERE id::text LIKE '8_000000-0000-0000-0000-000000000000'
ON CONFLICT (user_id, schule_id) DO UPDATE SET rolle = EXCLUDED.rolle, aktiv = true;
INSERT INTO events (id, schule_id, titel, typ, beginn, oeffentlich, erstellt_von) VALUES
  ('83000000-0000-0000-0000-000000000001', '81111111-1111-1111-1111-111111111111', 'Konzert', 'konzert', now() + interval '2 hours', true, '8a000000-0000-0000-0000-000000000000'),
  ('83000000-0000-0000-0000-000000000002', '81111111-1111-1111-1111-111111111111', 'Zweites', 'konzert', now() + interval '30 days', true, '8a000000-0000-0000-0000-000000000000'),
  ('83000000-0000-0000-0000-000000000003', '82222222-2222-2222-2222-222222222222', 'Schule B', 'konzert', now() + interval '30 days', true, '8d000000-0000-0000-0000-000000000000');
INSERT INTO ticket_einstellungen (event_id, kapazitaet, preis_normal, preis_verguenstigt, aktiv) VALUES
  ('83000000-0000-0000-0000-000000000001', 3, 15, 10, false),
  ('83000000-0000-0000-0000-000000000002', 10, 20, NULL, false),
  ('83000000-0000-0000-0000-000000000003', 5, 12, NULL, false);
INSERT INTO ticket_freigaben (event_id, profil_id, kasse, scannen) VALUES
  ('83000000-0000-0000-0000-000000000001', '8b000000-0000-0000-0000-000000000000', true, true);

-- ── Drucken ──
SELECT pg_temp.als('8c000000-0000-0000-0000-000000000000');
SELECT throws_ok($$SELECT papiertickets_anlegen('83000000-0000-0000-0000-000000000001', 2)$$, '42501', NULL, 'Schüler druckt nicht');
RESET ROLE;
SELECT pg_temp.als('8b000000-0000-0000-0000-000000000000');
SELECT throws_ok($$SELECT papiertickets_anlegen('83000000-0000-0000-0000-000000000001', 2)$$, '42501', NULL, 'Kassen-Helfer druckt nicht');
RESET ROLE;
SELECT pg_temp.als('8d000000-0000-0000-0000-000000000000');
SELECT throws_ok($$SELECT papiertickets_anlegen('83000000-0000-0000-0000-000000000001', 2)$$, '42501', NULL, 'Admin anderer Schule druckt nicht');
SELECT is(papiertickets_anlegen('83000000-0000-0000-0000-000000000003', 1)->>'von', '1', 'Admin B druckt für eigene Schule');
SELECT is((SELECT count(*) FROM ticket_papier WHERE event_id = '83000000-0000-0000-0000-000000000001'), 0::bigint, 'Admin B sieht Papiertickets von A nicht');
RESET ROLE;
SELECT pg_temp.als('8a000000-0000-0000-0000-000000000000');
SELECT is(papiertickets_anlegen('83000000-0000-0000-0000-000000000001', 5), '{"ok": true, "von": 1, "bis": 5}'::jsonb, 'Admin druckt fünf');
SELECT is(papiertickets_anlegen('83000000-0000-0000-0000-000000000001', 2, true)->>'von', '6', 'Ermäßigte: Nummern laufen weiter');
SELECT is(papiertickets_anlegen('83000000-0000-0000-0000-000000000002', 1, true)->>'grund', 'kein_ermaessigt', 'Ohne ermäßigten Preis keine ermäßigten Tickets');
SELECT is(papiertickets_anlegen('83000000-0000-0000-0000-000000000001', 0)->>'grund', 'anzahl', 'Anzahl 0 abgelehnt');
SELECT is(papiertickets_anlegen('83000000-0000-0000-0000-000000000001', 201)->>'grund', 'anzahl', 'Mehr als 200 abgelehnt');
SELECT is(papiertickets_anlegen('83000000-0000-0000-0000-000000000002', 1)->>'von', '1', 'Zweite Veranstaltung beginnt bei 1');
SELECT is((SELECT count(*) FROM ticket_papier WHERE event_id = '83000000-0000-0000-0000-000000000001'), 7::bigint, 'Admin liest Papiertickets');
SELECT is((SELECT string_agg(nummer || ':' || preis || ':' || verguenstigt, ',' ORDER BY nummer) FROM ticket_papier WHERE nummer IN (1, 6) AND event_id = '83000000-0000-0000-0000-000000000001'), '1:15.00:false,6:10.00:true', 'Kategorie und Preis beim Drucken festgelegt');
SELECT is((SELECT count(*) FROM ticket_papier WHERE event_id = '83000000-0000-0000-0000-000000000001' AND status = 'frei'), 7::bigint, 'Gedruckt = frei');
SELECT throws_ok($$INSERT INTO ticket_papier (event_id, nummer, preis) VALUES ('83000000-0000-0000-0000-000000000001', 99, 1)$$, '42501', NULL, 'Kein direktes Schreiben');
-- Nr. 5 verloren
SELECT is((SELECT papierticket_sperren(id, true) FROM ticket_papier WHERE nummer = 5 AND event_id = '83000000-0000-0000-0000-000000000001')->>'ok', 'true', 'Sperren');
RESET ROLE;

-- Codes für die Tests
CREATE TEMP TABLE pc AS SELECT p.nummer, p.code, p.event_id FROM ticket_papier p WHERE p.event_id::text LIKE '83%';
GRANT SELECT ON pc TO authenticated;
CREATE FUNCTION pg_temp.c(n integer, e text DEFAULT '1') RETURNS text LANGUAGE sql AS $$ SELECT code FROM pc WHERE nummer = n AND event_id = ('83000000-0000-0000-0000-00000000000' || e)::uuid $$;
CREATE FUNCTION pg_temp.pid(n integer) RETURNS text LANGUAGE sql SECURITY DEFINER AS $$ SELECT id::text FROM ticket_papier WHERE nummer = n AND event_id = '83000000-0000-0000-0000-000000000001' $$;

-- ── Kasse: finden ──
SELECT pg_temp.als('8b000000-0000-0000-0000-000000000000');
SELECT is((SELECT count(*) FROM ticket_papier), 0::bigint, 'Helfer liest die Tabelle nicht (Codes)');
SELECT is((SELECT r->>'nummer' || ':' || (r->>'preis') || ':' || (r->>'verguenstigt') FROM papier_finden('83000000-0000-0000-0000-000000000001', '3') r), '3:15.00:false', 'Per Nummer gefunden, mit Kategorie');
SELECT is(papier_finden('83000000-0000-0000-0000-000000000001', ' ' || upper(pg_temp.c(4)) || ' ')->>'nummer', '4', 'Per Code gefunden');
SELECT is(papier_finden('83000000-0000-0000-0000-000000000001', '99')->>'grund', 'unbekannt', 'Unbekannte Nummer');
SELECT is(papier_finden('83000000-0000-0000-0000-000000000001', pg_temp.c(1, '2'))->>'grund', 'falsche_veranstaltung', 'Ticket der anderen Veranstaltung');
SELECT is(papier_finden('83000000-0000-0000-0000-000000000001', pg_temp.c(1, '3'))->>'grund', 'unbekannt', 'Andere Schule wird nicht verraten');
SELECT is(papier_finden('83000000-0000-0000-0000-000000000001', '5')->>'grund', 'gesperrt', 'Gesperrtes erkannt');
SELECT throws_ok($$SELECT papier_finden('83000000-0000-0000-0000-000000000002', '1')$$, '42501', NULL, 'Ohne Freigabe für die Veranstaltung nicht');

-- ── Kasse: verkaufen ──
CREATE TEMP TABLE v AS SELECT gen_random_uuid() AS id;
SELECT is(papier_verkaufen('83000000-0000-0000-0000-000000000001', jsonb_build_array(jsonb_build_object('id', pg_temp.pid(1)), jsonb_build_object('id', pg_temp.pid(6))),
  25, (SELECT id FROM v), 'bar'), '{"ok": true, "anzahl": 2}'::jsonb, 'Zwei verkauft (normal + ermäßigt)');
SELECT is(papier_verkaufen('83000000-0000-0000-0000-000000000001', jsonb_build_array(jsonb_build_object('id', pg_temp.pid(1)), jsonb_build_object('id', pg_temp.pid(6))),
  25, (SELECT id FROM v), 'bar')->>'anzahl', '2', 'Wiederholung verbucht nichts doppelt');
SELECT is(papier_verkaufen('83000000-0000-0000-0000-000000000001', jsonb_build_array(jsonb_build_object('id', pg_temp.pid(7), 'verguenstigt', false)), 15, gen_random_uuid())->>'grund', 'betrag', 'Kategorie lässt sich an der Kasse nicht ändern');
SELECT is(papier_finden('83000000-0000-0000-0000-000000000001', '1')->>'grund', 'verkauft', 'Verkauftes nicht nochmal');
SELECT is(papier_verkaufen('83000000-0000-0000-0000-000000000001', jsonb_build_array(jsonb_build_object('id', pg_temp.pid(1))), 15, gen_random_uuid())->>'grund', 'nicht_frei', 'Verkauftes nicht nochmal verkaufen');
SELECT is(papier_verkaufen('83000000-0000-0000-0000-000000000001', jsonb_build_array(jsonb_build_object('id', pg_temp.pid(5))), 15, gen_random_uuid())->>'grund', 'nicht_frei', 'Gesperrtes nicht verkaufen');
SELECT is(papier_verkaufen('83000000-0000-0000-0000-000000000001', jsonb_build_array(jsonb_build_object('id', pg_temp.pid(3))), 10, gen_random_uuid())->>'grund', 'betrag', 'Falscher Betrag');
SELECT is(papier_verkaufen('83000000-0000-0000-0000-000000000001', jsonb_build_array(jsonb_build_object('id', pg_temp.pid(3)), jsonb_build_object('id', pg_temp.pid(4))), 30, gen_random_uuid())->>'grund', 'zu_wenig_frei', 'Kontingent: nur noch ein Platz');
SELECT is(papier_verkaufen('83000000-0000-0000-0000-000000000001', jsonb_build_array(jsonb_build_object('id', pg_temp.pid(3)), jsonb_build_object('id', pg_temp.pid(3))), 30, gen_random_uuid())->>'grund', 'anzahl', 'Doppelter Posten');
SELECT is(papier_verkaufen('83000000-0000-0000-0000-000000000001', jsonb_build_array(jsonb_build_object('id', pg_temp.pid(3))), 15, gen_random_uuid(), 'scheck')->>'grund', 'methode', 'Unbekannte Zahlart');
SELECT is((SELECT count(*) FROM jsonb_array_elements(abendkasse_reservierungen('83000000-0000-0000-0000-000000000001'))), 0::bigint, 'Kauf ohne Namen nicht in der Namensliste');
SELECT is(papier_verkaufen('83000000-0000-0000-0000-000000000001', jsonb_build_array(jsonb_build_object('id', pg_temp.pid(3))), 15, gen_random_uuid(), 'karte', '  Erna Muster ')->>'ok', 'true', 'Letzter Platz mit Namen, Karte');
SELECT is((SELECT x->>'name' FROM jsonb_array_elements(abendkasse_reservierungen('83000000-0000-0000-0000-000000000001')) x), 'Erna Muster', 'Mit Namen in der Liste');
SELECT is((SELECT (e->>'frei') || '/' || (e->>'papier') FROM jsonb_array_elements(meine_kassen_events()) e WHERE e->>'id' = '83000000-0000-0000-0000-000000000001'), '0/true', 'Kasse: Event trotz ausgeschaltetem Verkauf, ausverkauft');
RESET ROLE;

SELECT is((SELECT string_agg(t.preis || ':' || t.verguenstigt || ':' || t.status, ',' ORDER BY p.nummer) FROM ticket_papier p JOIN tickets t ON t.id = p.ticket_id AND t.code = p.code
  WHERE p.event_id = '83000000-0000-0000-0000-000000000001'), '15.00:false:gueltig,15.00:false:gueltig,10.00:true:gueltig', 'Gültige Tickets mit aufgedrucktem Code');
SELECT is((SELECT string_agg(methode || ':' || betrag, ',' ORDER BY betrag) FROM ticket_zahlungen z JOIN ticket_bestellungen b ON b.id = z.bestellung_id
  WHERE b.event_id = '83000000-0000-0000-0000-000000000001' AND b.herkunft = 'papier'), 'karte:15.00,bar:25.00', 'Zahlungen erfasst');

SELECT pg_temp.als('8c000000-0000-0000-0000-000000000000');
SELECT throws_ok($$SELECT papier_verkaufen('83000000-0000-0000-0000-000000000001', '[]'::jsonb, 0, gen_random_uuid())$$, '42501', NULL, 'Schüler verkauft nicht');
RESET ROLE;

-- ── Löschen ──
SELECT pg_temp.als('8b000000-0000-0000-0000-000000000000');
SELECT throws_ok($$SELECT papiertickets_loeschen('83000000-0000-0000-0000-000000000001', '{}')$$, '42501', NULL, 'Helfer löscht nicht');
RESET ROLE;
SELECT pg_temp.als('8a000000-0000-0000-0000-000000000000');
SELECT is(papiertickets_loeschen('83000000-0000-0000-0000-000000000001', ARRAY[pg_temp.pid(7)::uuid, pg_temp.pid(1)::uuid])->>'anzahl', '1', 'Nur Unverkaufte werden gelöscht');
SELECT is((SELECT string_agg(nummer || ':' || status, ',' ORDER BY nummer) FROM ticket_papier WHERE nummer IN (1, 7) AND event_id = '83000000-0000-0000-0000-000000000001'), '1:verkauft,7:geloescht', 'Verkauftes bleibt, gelöschtes bleibt belegt');
SELECT is(papiertickets_anlegen('83000000-0000-0000-0000-000000000001', 1)->>'von', '8', 'Nummern gelöschter werden nicht neu vergeben');
SELECT is((SELECT papierticket_sperren(id, false) FROM ticket_papier WHERE nummer = 7 AND event_id = '83000000-0000-0000-0000-000000000001')->>'grund', 'geloescht', 'Gelöschtes lässt sich nicht wieder freigeben');
RESET ROLE;
SELECT pg_temp.als('8b000000-0000-0000-0000-000000000000');
SELECT is(papier_finden('83000000-0000-0000-0000-000000000001', '7')->>'grund', 'geloescht', 'Kasse weist gelöschtes ab');
RESET ROLE;

-- ── Einlass ──
SELECT pg_temp.als('8b000000-0000-0000-0000-000000000000');
SELECT is(ticket_scannen('83000000-0000-0000-0000-000000000001', pg_temp.c(4), gen_random_uuid())->>'ergebnis', 'nicht_verkauft', 'Unverkauftes abgewiesen');
SELECT is(ticket_scannen('83000000-0000-0000-0000-000000000001', pg_temp.c(5), gen_random_uuid())->>'ergebnis', 'gesperrt', 'Gesperrtes abgewiesen');
SELECT is(ticket_scannen('83000000-0000-0000-0000-000000000001', pg_temp.c(7), gen_random_uuid())->>'ergebnis', 'gesperrt', 'Gelöschtes abgewiesen');
SELECT is(ticket_scannen('83000000-0000-0000-0000-000000000001', pg_temp.c(1, '2'), gen_random_uuid())->>'ergebnis', 'falsche_veranstaltung', 'Papierticket anderer Veranstaltung');
SELECT is((SELECT r->>'ergebnis' || ':' || (r->>'papier_nr') || ':' || (r->>'verguenstigt') FROM ticket_scannen('83000000-0000-0000-0000-000000000001', pg_temp.c(6), gen_random_uuid()) r), 'ok:6:true', 'Verkauftes ermäßigtes eingelassen');
SELECT is(ticket_scannen('83000000-0000-0000-0000-000000000001', pg_temp.c(6), gen_random_uuid())->>'ergebnis', 'schon_eingeloest', 'Nicht zweimal');
SELECT is((SELECT r->>'ergebnis' || ':' || (r->>'papier_nr') FROM ticket_pruefen('83000000-0000-0000-0000-000000000001', pg_temp.c(1)) r), 'gueltig:1', 'Prüfmodus kennt Papiertickets');
SELECT is(ticket_pruefen('83000000-0000-0000-0000-000000000001', pg_temp.c(4))->>'ergebnis', 'nicht_verkauft', 'Prüfmodus: unverkauft');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
