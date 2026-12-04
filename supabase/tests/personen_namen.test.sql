-- pgTAP: personen_namen() liefert Namen nur für Personen, mit denen man zu tun hat
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path TO public, extensions;
SELECT plan(9);
CREATE FUNCTION pg_temp.als(p uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true), set_config('request.jwt.claim.sub', p::text, true), set_config('request.jwt.claim.role', 'authenticated', true);
  SET LOCAL ROLE authenticated;
END $$;
INSERT INTO schulen (id, name, aktiv) VALUES ('f1111111-1111-1111-1111-111111111111', 'PN A', true), ('f2222222-2222-2222-2222-222222222222', 'PN B', true);
INSERT INTO auth.users (id, aud, role, email, encrypted_password, created_at, updated_at)
SELECT ('fa000000-0000-0000-0000-00000000000' || n)::uuid, 'authenticated', 'authenticated', 'pn' || n || '@test.local', '', now(), now() FROM generate_series(1, 7) n;
INSERT INTO profiles (id, voller_name, rolle, schule_id, letzte_schule_id)
SELECT ('fa000000-0000-0000-0000-00000000000' || n)::uuid, name, r::user_rolle, s::uuid, s::uuid FROM (VALUES
 (1, 'Admin A', 'admin', 'f1111111-1111-1111-1111-111111111111'),
 (2, 'Lehrer A', 'lehrer', 'f1111111-1111-1111-1111-111111111111'),
 (3, 'Schüler A', 'schueler', 'f1111111-1111-1111-1111-111111111111'),
 (4, 'Elternteil A', 'eltern', 'f1111111-1111-1111-1111-111111111111'),
 (5, 'Lehrer Fremd', 'lehrer', 'f1111111-1111-1111-1111-111111111111'),
 (6, 'Schüler Fremd', 'schueler', 'f1111111-1111-1111-1111-111111111111'),
 (7, 'Admin B', 'admin', 'f2222222-2222-2222-2222-222222222222')) v(n, name, r, s)
ON CONFLICT (id) DO UPDATE SET voller_name = EXCLUDED.voller_name, rolle = EXCLUDED.rolle, schule_id = EXCLUDED.schule_id, letzte_schule_id = EXCLUDED.letzte_schule_id;
INSERT INTO unterricht (id, schule_id, name, typ, abrechnungs_typ) VALUES
 ('fc000000-0000-0000-0000-000000000001', 'f1111111-1111-1111-1111-111111111111', 'Kurs', 'gruppe', 'pauschale'),
 ('fc000000-0000-0000-0000-000000000002', 'f1111111-1111-1111-1111-111111111111', 'Fremdkurs', 'gruppe', 'pauschale');
INSERT INTO unterricht_lehrer (unterricht_id, lehrer_id, rolle) VALUES
 ('fc000000-0000-0000-0000-000000000001', 'fa000000-0000-0000-0000-000000000002', 'hauptlehrer'),
 ('fc000000-0000-0000-0000-000000000002', 'fa000000-0000-0000-0000-000000000005', 'hauptlehrer');
INSERT INTO unterricht_schueler (unterricht_id, schueler_id, status) VALUES
 ('fc000000-0000-0000-0000-000000000001', 'fa000000-0000-0000-0000-000000000003', 'aktiv'),
 ('fc000000-0000-0000-0000-000000000002', 'fa000000-0000-0000-0000-000000000006', 'aktiv');
INSERT INTO eltern_schueler (eltern_id, schueler_id) VALUES ('fa000000-0000-0000-0000-000000000004', 'fa000000-0000-0000-0000-000000000003');
INSERT INTO nachrichten (gesendet_von, empfaenger_id, schule_id, betreff, inhalt, typ) VALUES
 ('fa000000-0000-0000-0000-000000000001', NULL, 'f1111111-1111-1111-1111-111111111111', 'Rund', 'x', 'broadcast'),
 ('fa000000-0000-0000-0000-000000000007', NULL, 'f2222222-2222-2222-2222-222222222222', 'Andere Schule', 'x', 'broadcast'),
 ('fa000000-0000-0000-0000-000000000005', 'fa000000-0000-0000-0000-000000000006', 'f1111111-1111-1111-1111-111111111111', 'Nicht für A', 'x', 'direkt');

CREATE TEMP TABLE alle AS SELECT array_agg(id) AS ids FROM profiles WHERE id::text LIKE 'fa000000%';
GRANT SELECT ON alle TO authenticated, anon;

SELECT pg_temp.als('fa000000-0000-0000-0000-000000000003');
SELECT is((SELECT string_agg(voller_name, ',' ORDER BY voller_name) FROM personen_namen((SELECT ids FROM alle))),
  'Admin A,Lehrer A,Schüler A', 'Schüler: Absender Rundschreiben, eigene Lehrkraft, sich selbst');
SELECT is((SELECT count(*) FROM personen_namen((SELECT ids FROM alle)) WHERE voller_name IN ('Lehrer Fremd', 'Schüler Fremd', 'Admin B')), 0::bigint, 'Schüler: keine Fremden, keine andere Schule');
SELECT is((SELECT avatar_url FROM personen_namen(ARRAY['fa000000-0000-0000-0000-000000000002'::uuid])), NULL, 'Nur Name und Foto (Spalten id, voller_name, avatar_url)');
SELECT is((SELECT count(*) FROM profiles WHERE id = 'fa000000-0000-0000-0000-000000000002'), 0::bigint, 'Profil der Lehrkraft bleibt direkt unlesbar');
RESET ROLE;

SELECT pg_temp.als('fa000000-0000-0000-0000-000000000004');
SELECT ok((SELECT count(*) FROM personen_namen((SELECT ids FROM alle)) WHERE voller_name = 'Lehrer A') = 1, 'Eltern: Lehrkraft des Kindes');
SELECT is((SELECT count(*) FROM personen_namen((SELECT ids FROM alle)) WHERE voller_name IN ('Lehrer Fremd', 'Schüler Fremd')), 0::bigint, 'Eltern: keine Fremden');
RESET ROLE;

SELECT pg_temp.als('fa000000-0000-0000-0000-000000000006');
SELECT ok((SELECT count(*) FROM personen_namen((SELECT ids FROM alle)) WHERE voller_name = 'Lehrer Fremd') = 1, 'Direkte Nachricht: Absender sichtbar');
RESET ROLE;

SELECT pg_temp.als('fa000000-0000-0000-0000-000000000005');
SELECT ok((SELECT count(*) FROM personen_namen((SELECT ids FROM alle)) WHERE voller_name = 'Schüler Fremd') = 1, 'Empfänger eigener Nachricht sichtbar');
RESET ROLE;

SELECT set_config('request.jwt.claims', '', true), set_config('request.jwt.claim.sub', '', true);
SET LOCAL ROLE anon;
SELECT is((SELECT count(*) FROM personen_namen((SELECT ids FROM alle))), 0::bigint, 'Ohne Anmeldung: nichts');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
