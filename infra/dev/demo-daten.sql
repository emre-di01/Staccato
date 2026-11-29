-- Demo-Daten: fiktive „Musikschule Klangwerk“ (Dev-Cloud; auf Prod als Testzugang für den geschlossenen Play-Test).
-- Nur über infra/dev/demo-daten.sh ausführen (setzt __PASSWORT__ und __NUR_TESTKONTO__ ein).
-- Wiederholbar: löscht die Demo-Schule samt Konten und legt alles neu an, Termine relativ zu heute.
-- Alle Namen, Adressen und Konten sind erfunden. Liedtexte nur gemeinfrei.

CREATE OR REPLACE FUNCTION pg_temp.d(k text) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT md5('klangwerk:' || k)::uuid $$;

-- ── Aufräumen ──────────────────────────────────────────────────────────
DO $$
DECLARE s uuid := pg_temp.d('schule');
BEGIN
  -- Sperre geteilter Testkonten aufheben, sonst lassen sie sich nicht löschen
  IF to_regclass('public.geteilte_konten') IS NOT NULL THEN
    EXECUTE $q$DELETE FROM public.geteilte_konten WHERE user_id IN (SELECT id FROM auth.users WHERE email LIKE '%@klangwerk.example')$q$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM schulen WHERE id = s) THEN RETURN; END IF;
  DELETE FROM vorstand_aufgaben WHERE schule_id = s;
  DELETE FROM vorstand_protokolle WHERE schule_id = s;
  DELETE FROM vorstand_ziele WHERE schule_id = s;
  DELETE FROM interessenten WHERE schule_id = s;  -- vor den Räumen (probe_raum_id)
  DELETE FROM inventar WHERE schule_id = s;
  DELETE FROM inventar_kategorien WHERE schule_id = s;
  DELETE FROM ticket_einstellungen WHERE event_id IN (SELECT id FROM events WHERE schule_id = s);
  DELETE FROM eltern_schueler WHERE eltern_id IN (SELECT user_id FROM schul_mitgliedschaften WHERE schule_id = s);
  DELETE FROM lehrer_instrumente WHERE instrument_id IN (SELECT id FROM instrumente WHERE schule_id = s);
  -- Fremde Konten (z. B. Test Admin) nur aus der Demo-Schule austragen, nie löschen
  UPDATE profiles SET letzte_schule_id = schule_id
   WHERE letzte_schule_id = s AND id NOT IN (SELECT id FROM auth.users WHERE email LIKE '%@klangwerk.example');
  DELETE FROM schul_mitgliedschaften
   WHERE schule_id = s AND user_id NOT IN (SELECT id FROM auth.users WHERE email LIKE '%@klangwerk.example');
  -- Demo-Konten parken, damit demo_schule_loeschen sie nicht anfasst (delete_auth_user lässt nur Admins zu)
  UPDATE profiles SET schule_id = '00000000-0000-0000-0000-000000000001', letzte_schule_id = '00000000-0000-0000-0000-000000000001'
   WHERE id IN (SELECT id FROM auth.users WHERE email LIKE '%@klangwerk.example');
  DELETE FROM schul_mitgliedschaften WHERE schule_id = s;
  PERFORM demo_schule_loeschen(s);
  DELETE FROM auth.users WHERE email LIKE '%@klangwerk.example';
END $$;

-- ── Schule ─────────────────────────────────────────────────────────────
INSERT INTO schulen (id, name, adresse, telefon, email, website, farbe, sprachen, aktiv, zeitzone,
                     inventar_prefix, kuendigungsfrist, plan, hat_vorstand, hat_inventar, rechtsform, ist_gemeinnuetzig)
VALUES (pg_temp.d('schule'), 'Musikschule Klangwerk', 'Lindenallee 12, 12345 Musterstadt', '01234 567890',
        'info@klangwerk.example', 'https://klangwerk.example', '#6d4aff', ARRAY['de','en','tr']::sprache[], true,
        'Europe/Berlin', 'KW', '3 Monate zum Quartalsende', 'pro', true, true, 'ev', true);

-- ── Konten ─────────────────────────────────────────────────────────────
CREATE TEMP TABLE demo_konten (k text, email text, name text, rolle user_rolle, tel text, geb date) ON COMMIT DROP;
INSERT INTO demo_konten VALUES
  ('admin',    'admin@klangwerk.example',    'Clara Weber',     'admin',    '01234 567801', '1979-04-12'),
  ('jonas',    'lehrer@klangwerk.example',   'Jonas Hoffmann',  'lehrer',   '01234 567802', '1985-09-03'),
  ('leyla',    'leyla@klangwerk.example',    'Leyla Aydın',     'lehrer',   '01234 567803', '1990-01-27'),
  ('markus',   'markus@klangwerk.example',   'Markus Brandt',   'lehrer',   '01234 567804', '1972-06-18'),
  ('petra',    'vorstand@klangwerk.example', 'Petra König',     'vorstand', '01234 567805', '1968-11-30'),
  ('thomas',   'thomas@klangwerk.example',   'Thomas Wagner',   'vorstand', '01234 567806', '1975-02-14'),
  ('sabine',   'eltern@klangwerk.example',   'Sabine Fischer',  'eltern',   '01234 567807', '1983-07-22'),
  ('mia',      'schueler@klangwerk.example', 'Mia Fischer',     'schueler', NULL,           '2013-05-09'),
  ('ben',      'ben@klangwerk.example',      'Ben Schulz',      'schueler', NULL,           '2011-03-15'),
  ('emma',     'emma@klangwerk.example',     'Emma Becker',     'schueler', '01234 567810', '2006-08-01'),
  ('noah',     'noah@klangwerk.example',     'Noah Richter',    'schueler', NULL,           '2012-12-04'),
  ('lina',     'lina@klangwerk.example',     'Lina Wolf',       'schueler', NULL,           '2014-10-19'),
  ('elias',    'elias@klangwerk.example',    'Elias Neumann',   'schueler', '01234 567813', '2004-04-25'),
  ('hannah',   'hannah@klangwerk.example',   'Hannah Schwarz',  'schueler', NULL,           '2012-01-30'),
  ('deniz',    'deniz@klangwerk.example',    'Deniz Yılmaz',    'schueler', NULL,           '2013-06-11'),
  ('sophie',   'sophie@klangwerk.example',   'Sophie Zimmermann','schueler', NULL,          '2011-09-07'),
  ('paul',     'paul@klangwerk.example',     'Paul Krüger',     'schueler', NULL,           '2014-02-02'),
  ('lea',      'lea@klangwerk.example',      'Lea Hartmann',    'schueler', NULL,           '2012-11-21'),
  ('finn',     'finn@klangwerk.example',     'Finn Lange',      'schueler', '01234 567819', '1998-03-08');

INSERT INTO auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                        confirmation_token, recovery_token, email_change_token_new, email_change)
SELECT '00000000-0000-0000-0000-000000000000', pg_temp.d(k), 'authenticated', 'authenticated', email,
       -- __NUR_TESTKONTO__ (Prod): nur das Schülerkonto bekommt das bekannte Passwort, alle anderen ein zufälliges
       extensions.crypt(CASE WHEN __NUR_TESTKONTO__ AND k <> 'mia' THEN encode(extensions.gen_random_bytes(24), 'base64')
                             ELSE '__PASSWORT__' END, extensions.gen_salt('bf')), now(),
       '{"provider":"email","providers":["email"]}'::jsonb,
       jsonb_build_object('voller_name', name, 'schule_id', pg_temp.d('schule')),
       now(), now(), '', '', '', ''
FROM demo_konten;

INSERT INTO auth.identities (id, user_id, provider_id, provider, identity_data, created_at, updated_at, last_sign_in_at)
SELECT pg_temp.d(k), pg_temp.d(k), pg_temp.d(k)::text, 'email',
       jsonb_build_object('sub', pg_temp.d(k)::text, 'email', email, 'email_verified', true), now(), now(), now()
FROM demo_konten;

UPDATE profiles p SET rolle = k.rolle, telefon = k.tel, geburtsdatum = k.geb, aktiv = true,
       adresse = (10 + length(k.name)) || ' Musterweg, 12345 Musterstadt',
       kann_kurse_anlegen = (k.rolle = 'lehrer'),
       erziehungsberechtigter_name = CASE WHEN k.k = 'mia' THEN 'Sabine Fischer' END,
       erziehungsberechtigter_email = CASE WHEN k.k = 'mia' THEN 'eltern@klangwerk.example' END
FROM demo_konten k WHERE p.id = pg_temp.d(k.k);

INSERT INTO schul_mitgliedschaften (user_id, schule_id, rolle, aktiv)
SELECT pg_temp.d(k), pg_temp.d('schule'), rolle, true FROM demo_konten;

-- Keine Mails an die erfundenen Adressen (.example ist nie zustellbar)
UPDATE profiles SET email_benachrichtigungen = '{"lesson_reminder":false,"event_invite":false,"hausaufgaben":false,
  "neues_dokument":false,"new_message":false,"new_piece":false,"stunde_abgesagt":false,"push":{"tickets":false}}'::jsonb
WHERE id IN (SELECT pg_temp.d(k) FROM demo_konten);

-- Schülerkonto Mia wird von vielen geteilt (Tester): Passwort, E-Mail, persönliche Angaben, Löschen gesperrt
DO $$ BEGIN
  IF to_regclass('public.geteilte_konten') IS NOT NULL THEN
    EXECUTE $q$INSERT INTO public.geteilte_konten (user_id, notiz) VALUES ($q$ || quote_literal(pg_temp.d('mia')) || $q$::uuid, 'Demo-Schülerkonto für Tester') ON CONFLICT DO NOTHING$q$;
  END IF;
END $$;

-- Das bestehende Dev-Testkonto wird zusätzlich Admin der Demo-Schule (Schulwechsler)
INSERT INTO schul_mitgliedschaften (user_id, schule_id, rolle, aktiv)
SELECT u.id, pg_temp.d('schule'), 'admin', true FROM auth.users u WHERE u.email = 'admin@staccato-test.example'
ON CONFLICT DO NOTHING;

INSERT INTO eltern_schueler (eltern_id, schueler_id) VALUES (pg_temp.d('sabine'), pg_temp.d('mia'));

-- ── Räume, Instrumente ─────────────────────────────────────────────────
INSERT INTO raeume (id, schule_id, name, kapazitaet, ausstattung, farbe, aktiv) VALUES
  (pg_temp.d('r1'), pg_temp.d('schule'), 'Raum 1 – Klavier',  4,  ARRAY['Flügel','Notenständer'], '#6d4aff', true),
  (pg_temp.d('r2'), pg_temp.d('schule'), 'Raum 2 – Gitarre',  8,  ARRAY['Verstärker','Fußbänke'], '#22a06b', true),
  (pg_temp.d('r3'), pg_temp.d('schule'), 'Probenraum',        12, ARRAY['Schlagzeug','PA-Anlage','Keyboard'], '#e5484d', true),
  (pg_temp.d('r4'), pg_temp.d('schule'), 'Konzertsaal',       120, ARRAY['Flügel','Bühne','Beamer'], '#f5a524', true);

INSERT INTO instrumente (id, schule_id, name_de, name_en, name_tr, icon, aktiv) VALUES
  (pg_temp.d('i_klavier'),  pg_temp.d('schule'), 'Klavier',    'Piano',  'Piyano',  '🎹', true),
  (pg_temp.d('i_gitarre'),  pg_temp.d('schule'), 'Gitarre',    'Guitar', 'Gitar',   '🎸', true),
  (pg_temp.d('i_gesang'),   pg_temp.d('schule'), 'Gesang',     'Voice',  'Şan',     '🎤', true),
  (pg_temp.d('i_violine'),  pg_temp.d('schule'), 'Violine',    'Violin', 'Keman',   '🎻', true),
  (pg_temp.d('i_schlagzeug'), pg_temp.d('schule'), 'Schlagzeug', 'Drums', 'Davul',  '🥁', true);

INSERT INTO lehrer_instrumente VALUES
  (pg_temp.d('jonas'), pg_temp.d('i_klavier')), (pg_temp.d('leyla'), pg_temp.d('i_gitarre')),
  (pg_temp.d('leyla'), pg_temp.d('i_gesang')),  (pg_temp.d('markus'), pg_temp.d('i_violine')),
  (pg_temp.d('markus'), pg_temp.d('i_gesang'));

-- ── Kurse ──────────────────────────────────────────────────────────────
CREATE TEMP TABLE demo_kurse (k text, name text, typ unterricht_typ, inst text, raum text, tag wochentag,
                              von time, bis time, farbe text, lehrer text[], schueler text[]) ON COMMIT DROP;
INSERT INTO demo_kurse VALUES
  ('k_klavier_mia', 'Klavier – Mia',         'einzel',   'i_klavier', 'r1', 'mo', '15:00', '15:45', '#6d4aff', ARRAY['jonas'],  ARRAY['mia']),
  ('k_klavier_ben', 'Klavier – Ben',         'einzel',   'i_klavier', 'r1', 'mo', '16:00', '16:45', '#6d4aff', ARRAY['jonas'],  ARRAY['ben']),
  ('k_klavier_fort','Klavier Fortgeschrittene','gruppe', 'i_klavier', 'r1', 'mi', '17:00', '18:00', '#8e6bff', ARRAY['jonas'],  ARRAY['sophie','elias','lea']),
  ('k_gitarre',     'Gitarre Anfänger',      'gruppe',   'i_gitarre', 'r2', 'di', '17:00', '18:00', '#22a06b', ARRAY['leyla'],  ARRAY['noah','deniz','paul','hannah']),
  ('k_gesang_emma', 'Gesang – Emma',         'einzel',   'i_gesang',  'r2', 'mi', '16:00', '16:45', '#e93d82', ARRAY['leyla'],  ARRAY['emma']),
  ('k_chor',        'Kinderchor Klangwerk',  'chor',     'i_gesang',  'r4', 'do', '17:00', '18:00', '#f5a524', ARRAY['markus'], ARRAY['mia','lina','hannah','deniz','sophie','paul','lea','noah']),
  ('k_violine',     'Violine – Lina',        'einzel',   'i_violine', 'r1', 'fr', '15:30', '16:15', '#0091ff', ARRAY['markus'], ARRAY['lina']),
  ('k_band',        'Ensemble „Taktlos“',    'ensemble', 'i_gitarre', 'r3', 'fr', '18:00', '19:30', '#e5484d', ARRAY['leyla','markus'], ARRAY['emma','elias','finn','ben','petra','thomas']);

INSERT INTO unterricht (id, schule_id, name, typ, instrument_id, raum_id, wochentag, uhrzeit_von, uhrzeit_bis,
                        abrechnungs_typ, pauschale_monat, aktiv, farbe)
SELECT pg_temp.d(k), pg_temp.d('schule'), name, typ, pg_temp.d(inst), pg_temp.d(raum), tag, von, bis,
       'pauschale', CASE typ WHEN 'einzel' THEN 85 WHEN 'gruppe' THEN 45 ELSE 20 END, true, farbe
FROM demo_kurse;

INSERT INTO unterricht_lehrer (unterricht_id, lehrer_id, rolle, seit)
SELECT pg_temp.d(k.k), pg_temp.d(l.l), CASE WHEN l.n = 1 THEN 'hauptlehrer' ELSE 'co_lehrer' END::lehrer_rolle_typ,
       current_date - 400
FROM demo_kurse k, unnest(k.lehrer) WITH ORDINALITY l(l, n);

INSERT INTO unterricht_schueler (unterricht_id, schueler_id, status, eingetreten_am, stimmgruppe)
SELECT pg_temp.d(k.k), pg_temp.d(s.s), 'aktiv', current_date - (90 + s.n * 20)::int,
       CASE WHEN k.typ = 'chor' THEN (ARRAY['sopran','alt'])[1 + s.n % 2]::stimmgruppe_typ END
FROM demo_kurse k, unnest(k.schueler) WITH ORDINALITY s(s, n);

-- Stunden: sechs Wochen zurück bis acht Wochen voraus
SELECT stunden_generieren(pg_temp.d(k), current_date - 42, current_date + 56) FROM demo_kurse;

UPDATE stunden st SET status = 'stattgefunden',
       notizen = (ARRAY['Tonleitern geübt, Haltung deutlich besser.', 'Neues Stück angefangen, erste Zeile sitzt.',
                        'Rhythmus mit Metronom geübt.', 'Vorspiel vorbereitet, Ablauf einmal durchgespielt.',
                        'Gute Stunde, sehr konzentriert.'])[1 + abs(hashtext(st.id::text)) % 5],
       hausaufgaben = (ARRAY['Takte 1–16 täglich 10 Minuten üben.', 'Tonleiter C-Dur und G-Dur, langsam.',
                             'Liedtext auswendig lernen.', 'Mit Metronom bei 80 bpm üben.', NULL])[1 + abs(hashtext(st.id::text || 'h')) % 5]
FROM unterricht u WHERE u.id = st.unterricht_id AND u.schule_id = pg_temp.d('schule') AND st.beginn < now();

-- Eine Stunde in den Herbstferien abgesagt, eine kommende ebenfalls
UPDATE stunden SET status = 'abgesagt', absage_grund = 'Lehrkraft krank', notizen = NULL, hausaufgaben = NULL
WHERE id = (SELECT id FROM stunden WHERE unterricht_id = pg_temp.d('k_gitarre') AND beginn < now() ORDER BY beginn DESC OFFSET 2 LIMIT 1);
UPDATE stunden SET status = 'abgesagt', absage_grund = 'Probe für das Winterkonzert im Saal'
WHERE id = (SELECT id FROM stunden WHERE unterricht_id = pg_temp.d('k_violine') AND beginn > now() ORDER BY beginn OFFSET 1 LIMIT 1);

INSERT INTO anwesenheit (stunde_id, schueler_id, status, fortschritt, erfasst_von, erfasst_am)
SELECT st.id, us.schueler_id,
       (ARRAY['anwesend','anwesend','anwesend','anwesend','anwesend','anwesend','zu_spaet','entschuldigt','abwesend','anwesend'])
         [1 + abs(hashtext(st.id::text || us.schueler_id::text)) % 10]::anwesenheit_status,
       (ARRAY['sehr_gut','gut','gut','befriedigend'])[1 + abs(hashtext(us.schueler_id::text || st.id::text)) % 4]::lernfortschritt,
       (SELECT lehrer_id FROM unterricht_lehrer WHERE unterricht_id = st.unterricht_id AND rolle = 'hauptlehrer' LIMIT 1),
       st.ende
FROM stunden st JOIN unterricht_schueler us ON us.unterricht_id = st.unterricht_id
WHERE st.status = 'stattgefunden' AND st.unterricht_id IN (SELECT pg_temp.d(k) FROM demo_kurse);

-- ── Repertoire (nur gemeinfreie Werke und Texte) ───────────────────────
INSERT INTO stuecke (id, schule_id, titel, komponist, tonart, tempo, takt, liedtext, liedtext_md, notizen, anmerkungen, erstellt_von) VALUES
  (pg_temp.d('s_elise'), pg_temp.d('schule'), 'Für Elise', 'Ludwig van Beethoven', 'a-Moll', 'Poco moto', '3/8', NULL, true, NULL,
   'Linke Hand zuerst allein üben. Pedal erst ab Takt 9.', pg_temp.d('jonas')),
  (pg_temp.d('s_menuett'), pg_temp.d('schule'), 'Menuett in G', 'Christian Petzold', 'G-Dur', 'Allegretto', '3/4', NULL, true, NULL,
   'Aus dem Notenbüchlein für Anna Magdalena Bach.', pg_temp.d('jonas')),
  (pg_temp.d('s_kanon'), pg_temp.d('schule'), 'Kanon in D', 'Johann Pachelbel', 'D-Dur', 'Andante', '4/4', NULL, true,
   '{title: Kanon in D}' || chr(10) || '[D]   [A]   [Bm]   [F#m]' || chr(10) || '[G]   [D]   [G]   [A]', NULL, pg_temp.d('markus')),
  (pg_temp.d('s_ode'), pg_temp.d('schule'), 'Ode an die Freude', 'Ludwig van Beethoven / Friedrich Schiller', 'D-Dur', '♩ = 100', '4/4',
   '## Strophe' || chr(10) || 'Freude, schöner Götterfunken,' || chr(10) || 'Tochter aus Elysium,' || chr(10) ||
   'Wir betreten feuertrunken,' || chr(10) || 'Himmlische, dein Heiligtum!' || chr(10) || chr(10) || '## Refrain' || chr(10) ||
   'Deine Zauber binden wieder,' || chr(10) || 'Was die Mode streng geteilt;' || chr(10) ||
   'Alle Menschen werden Brüder,' || chr(10) || 'Wo dein sanfter Flügel weilt.', true,
   '{title: Ode an die Freude}' || chr(10) || '[D]Freude, schöner [A]Götterfunken,' || chr(10) || '[D]Tochter aus E[A]lysi[D]um,',
   'Für den Kinderchor einen Ton tiefer (C-Dur).', pg_temp.d('markus')),
  (pg_temp.d('s_mond'), pg_temp.d('schule'), 'Der Mond ist aufgegangen', 'Johann A. P. Schulz / Matthias Claudius', 'F-Dur', 'ruhig', '4/4',
   '### 1. Strophe' || chr(10) || 'Der Mond ist aufgegangen,' || chr(10) || 'Die goldnen Sternlein prangen' || chr(10) ||
   'Am Himmel hell und klar;' || chr(10) || 'Der Wald steht schwarz und schweiget,' || chr(10) ||
   'Und aus den Wiesen steiget' || chr(10) || 'Der weiße Nebel wunderbar.', true,
   '[F]Der Mond ist [C]aufge[F]gangen,' || chr(10) || 'die [B]goldnen [F]Sternlein [C]prangen', NULL, pg_temp.d('markus')),
  (pg_temp.d('s_kein'), pg_temp.d('schule'), 'Kein schöner Land', 'Volkslied / Anton Wilhelm von Zuccalmaglio', 'G-Dur', 'gemächlich', '3/4',
   'Kein schöner Land in dieser Zeit,' || chr(10) || 'Als hier das unsre weit und breit,' || chr(10) ||
   'Wo wir uns finden' || chr(10) || 'Wohl unter Linden' || chr(10) || 'Zur Abendzeit.', true,
   '[G]Kein schöner Land in [D]dieser [G]Zeit,' || chr(10) || 'als [C]hier das unsre [G]weit und [D]breit',
   'Gitarre: Wechselschlag, Kapodaster 2.', pg_temp.d('leyla')),
  (pg_temp.d('s_green'), pg_temp.d('schule'), 'Greensleeves', 'Traditionell (England)', 'a-Moll', '♩ = 90', '6/8', NULL, true,
   '[Am]Alas, my [G]love, you [Am]do me [E]wrong', 'Zupfmuster p-i-m-a.', pg_temp.d('leyla')),
  (pg_temp.d('s_scarb'), pg_temp.d('schule'), 'Scarborough Fair', 'Traditionell (England)', 'd-Moll', 'ruhig', '3/4',
   'Are you going to Scarborough Fair?' || chr(10) || 'Parsley, sage, rosemary and thyme,' || chr(10) ||
   'Remember me to one who lives there,' || chr(10) || 'For once she was a true love of mine.', true,
   '[Dm]Are you going to [C]Scarborough [Dm]Fair?', 'Duett mit Gitarre beim Winterkonzert.', pg_temp.d('leyla'));

INSERT INTO unterricht_stuecke (unterricht_id, stueck_id, reihenfolge, status) VALUES
  (pg_temp.d('k_klavier_mia'), pg_temp.d('s_menuett'), 1, 'aktuell'),
  (pg_temp.d('k_klavier_mia'), pg_temp.d('s_ode'), 2, 'abgeschlossen'),
  (pg_temp.d('k_klavier_ben'), pg_temp.d('s_elise'), 1, 'aktuell'),
  (pg_temp.d('k_klavier_fort'), pg_temp.d('s_elise'), 1, 'aktuell'),
  (pg_temp.d('k_klavier_fort'), pg_temp.d('s_kanon'), 2, 'geplant'),
  (pg_temp.d('k_gitarre'), pg_temp.d('s_kein'), 1, 'aktuell'),
  (pg_temp.d('k_gitarre'), pg_temp.d('s_green'), 2, 'geplant'),
  (pg_temp.d('k_gesang_emma'), pg_temp.d('s_scarb'), 1, 'aktuell'),
  (pg_temp.d('k_chor'), pg_temp.d('s_ode'), 1, 'aktuell'),
  (pg_temp.d('k_chor'), pg_temp.d('s_mond'), 2, 'aktuell'),
  (pg_temp.d('k_chor'), pg_temp.d('s_kein'), 3, 'abgeschlossen'),
  (pg_temp.d('k_violine'), pg_temp.d('s_kanon'), 1, 'aktuell'),
  (pg_temp.d('k_band'), pg_temp.d('s_scarb'), 1, 'aktuell'),
  (pg_temp.d('k_band'), pg_temp.d('s_green'), 2, 'aktuell');

-- ── Veranstaltungen ────────────────────────────────────────────────────
INSERT INTO events (id, schule_id, titel, typ, beschreibung, beginn, ende, ort, raum_id, oeffentlich, erstellt_von) VALUES
  (pg_temp.d('e_winter'), pg_temp.d('schule'), 'Winterkonzert', 'konzert',
   'Chor, Ensemble und Solist:innen der Musikschule. Einlass 30 Minuten vor Beginn.',
   date_trunc('day', now() + interval '20 days') + interval '17 hours', date_trunc('day', now() + interval '20 days') + interval '19 hours',
   'Konzertsaal Klangwerk', pg_temp.d('r4'), true, pg_temp.d('admin')),
  (pg_temp.d('e_vorspiel'), pg_temp.d('schule'), 'Klavier-Vorspielabend', 'vorspiel',
   'Alle Klavierschüler:innen spielen ein Stück. Eltern sind herzlich eingeladen.',
   date_trunc('day', now() + interval '9 days') + interval '17 hours 30 minutes', date_trunc('day', now() + interval '9 days') + interval '19 hours',
   NULL, pg_temp.d('r1'), false, pg_temp.d('jonas')),
  (pg_temp.d('e_pruefung'), pg_temp.d('schule'), 'Theorieprüfung D1', 'pruefung', 'Grundlagen Notenlehre und Gehörbildung.',
   date_trunc('day', now() + interval '33 days') + interval '14 hours', date_trunc('day', now() + interval '33 days') + interval '15 hours 30 minutes',
   NULL, pg_temp.d('r3'), false, pg_temp.d('markus')),
  (pg_temp.d('e_sitzung'), pg_temp.d('schule'), 'Vorstandssitzung Dezember', 'vorstandssitzung', 'Haushalt 2027, Winterkonzert, Instrumentenkauf.',
   date_trunc('day', now() + interval '6 days') + interval '18 hours 30 minutes', date_trunc('day', now() + interval '6 days') + interval '20 hours',
   'Büro', NULL, false, pg_temp.d('admin')),
  (pg_temp.d('e_herbst'), pg_temp.d('schule'), 'Herbstfest', 'veranstaltung', 'Offene Tür mit Instrumenten zum Ausprobieren.',
   date_trunc('day', now() - interval '25 days') + interval '14 hours', date_trunc('day', now() - interval '25 days') + interval '18 hours',
   'Musikschule Klangwerk', NULL, true, pg_temp.d('admin'));

INSERT INTO event_teilnehmer (event_id, profil_id, zusage, rolle)
SELECT pg_temp.d('e_winter'), pg_temp.d(x), z::zusage_status, 'mitwirkend'
FROM (VALUES ('mia','zugesagt'),('lina','zugesagt'),('hannah','zugesagt'),('deniz','offen'),('sophie','zugesagt'),('paul','abgesagt'),
             ('lea','zugesagt'),('noah','offen'),('emma','zugesagt'),('elias','zugesagt'),('finn','zugesagt'),('ben','offen'),
             ('leyla','zugesagt'),('markus','zugesagt')) v(x, z)
UNION ALL
SELECT pg_temp.d('e_vorspiel'), pg_temp.d(x), z::zusage_status, 'mitwirkend'
FROM (VALUES ('mia','zugesagt'),('ben','offen'),('sophie','zugesagt'),('elias','abgesagt'),('lea','zugesagt'),('jonas','zugesagt')) v(x, z)
UNION ALL
SELECT pg_temp.d('e_pruefung'), pg_temp.d(x), 'offen', 'teilnehmend' FROM unnest(ARRAY['emma','elias','sophie']) x
UNION ALL
SELECT pg_temp.d('e_sitzung'), pg_temp.d(x), z::zusage_status, 'teilnehmend'
FROM (VALUES ('petra','zugesagt'),('thomas','offen'),('admin','zugesagt')) v(x, z);

INSERT INTO event_stuecke (event_id, stueck_id, reihenfolge, interpret) VALUES
  (pg_temp.d('e_winter'), pg_temp.d('s_mond'), 1, 'Kinderchor Klangwerk'),
  (pg_temp.d('e_winter'), pg_temp.d('s_ode'), 2, 'Kinderchor Klangwerk'),
  (pg_temp.d('e_winter'), pg_temp.d('s_scarb'), 3, 'Emma Becker & Ensemble „Taktlos“'),
  (pg_temp.d('e_winter'), pg_temp.d('s_green'), 4, 'Ensemble „Taktlos“'),
  (pg_temp.d('e_vorspiel'), pg_temp.d('s_menuett'), 1, 'Mia Fischer'),
  (pg_temp.d('e_vorspiel'), pg_temp.d('s_elise'), 2, 'Sophie Zimmermann');

-- Tickets fürs Winterkonzert (Shop bleibt aus, Reservierung über die App)
INSERT INTO ticket_einstellungen (event_id, aktiv, kapazitaet, preis_normal, preis_verguenstigt, frist_tage)
VALUES (pg_temp.d('e_winter'), true, 120, 12, 6, 7);

-- ── Nachrichten ────────────────────────────────────────────────────────
INSERT INTO nachrichten (schule_id, typ, betreff, inhalt, gesendet_von, empfaenger_id, kurs_id, gesendet_am) VALUES
  (pg_temp.d('schule'), 'broadcast', 'Winterkonzert – Tickets ab sofort',
   'Liebe Mitglieder, die Tickets für unser Winterkonzert sind jetzt in der App reservierbar. Wir freuen uns auf euch!',
   pg_temp.d('admin'), NULL, NULL, now() - interval '2 days'),
  (pg_temp.d('schule'), 'broadcast', 'Ferienzeiten',
   'In den Weihnachtsferien findet kein Unterricht statt. Der erste Unterrichtstag im neuen Jahr ist der 7. Januar.',
   pg_temp.d('admin'), NULL, NULL, now() - interval '9 days'),
  (pg_temp.d('schule'), 'kurs', 'Bitte Kapodaster mitbringen',
   'Hallo zusammen, nächste Woche brauchen wir alle einen Kapodaster. Wer keinen hat, kann einen ausleihen.',
   pg_temp.d('leyla'), NULL, pg_temp.d('k_gitarre'), now() - interval '1 day'),
  (pg_temp.d('schule'), 'direkt', 'Vorspielabend',
   'Hallo Mia, magst du beim Vorspielabend das Menuett spielen? Du bist super vorbereitet!',
   pg_temp.d('jonas'), pg_temp.d('mia'), NULL, now() - interval '3 hours'),
  (pg_temp.d('schule'), 'direkt', 'Vertretung Freitag',
   'Hallo Leyla, kannst du am Freitag die Bandprobe allein übernehmen? Ich bin auf einer Fortbildung.',
   pg_temp.d('markus'), pg_temp.d('leyla'), NULL, now() - interval '5 hours');

-- ── Interessenten ──────────────────────────────────────────────────────
INSERT INTO interessenten (schule_id, voller_name, email, telefon, geburtsdatum, instrument_id, wunsch_lehrer, status, probe_datum, probe_raum_id, notizen, angemeldet_am) VALUES
  (pg_temp.d('schule'), 'Lukas Meier', 'lukas.meier@beispiel.example', '01234 999001', '2015-03-02', pg_temp.d('i_klavier'), pg_temp.d('jonas'),
   'probe', date_trunc('day', now() + interval '3 days') + interval '16 hours', pg_temp.d('r1'), 'Hat schon ein E-Piano zu Hause.', now() - interval '10 days'),
  (pg_temp.d('schule'), 'Aylin Demir', 'aylin.demir@beispiel.example', NULL, '2010-07-14', pg_temp.d('i_gitarre'), pg_temp.d('leyla'),
   'kontaktiert', NULL, NULL, 'Rückruf am Wochenende gewünscht.', now() - interval '4 days'),
  (pg_temp.d('schule'), 'Familie Schmitt', 'schmitt@beispiel.example', '01234 999003', NULL, pg_temp.d('i_gesang'), NULL,
   'interessent', NULL, NULL, 'Zwei Kinder (7 und 9) für den Kinderchor.', now() - interval '1 day'),
  (pg_temp.d('schule'), 'Max Bauer', 'max.bauer@beispiel.example', NULL, '1995-11-11', pg_temp.d('i_schlagzeug'), NULL,
   'angebot', NULL, NULL, 'Erwachsener Einsteiger, Angebot Einzelunterricht 45 min verschickt.', now() - interval '15 days');

-- ── Inventar ───────────────────────────────────────────────────────────
INSERT INTO inventar_kategorien (id, schule_id, name, icon) VALUES
  (pg_temp.d('ik_inst'), pg_temp.d('schule'), 'Instrumente', '🎻'),
  (pg_temp.d('ik_technik'), pg_temp.d('schule'), 'Technik', '🔌'),
  (pg_temp.d('ik_moebel'), pg_temp.d('schule'), 'Möbel', '🪑');

-- Einzeln, damit der Nummern-Trigger die vorige Zeile sieht
INSERT INTO inventar (schule_id, kategorie_id, laufnummer, inventarnummer, name, hersteller, seriennummer, kaufdatum, anschaffungswert, zustand, notizen) VALUES
  (pg_temp.d('schule'), pg_temp.d('ik_inst'), 0, '', 'Flügel C3', 'Yamaha', 'Y-0001-DEMO', '2015-05-01', 18500, 'gut', 'Stimmung zweimal jährlich.');
INSERT INTO inventar (schule_id, kategorie_id, laufnummer, inventarnummer, name, hersteller, seriennummer, kaufdatum, anschaffungswert, zustand, notizen) VALUES
  (pg_temp.d('schule'), pg_temp.d('ik_inst'), 0, '', 'Leihgeige 3/4', 'Höfner', NULL, '2022-09-01', 420, 'gebraucht', 'Zurzeit an Lina Wolf verliehen.');
INSERT INTO inventar (schule_id, kategorie_id, laufnummer, inventarnummer, name, hersteller, seriennummer, kaufdatum, anschaffungswert, zustand, notizen) VALUES
  (pg_temp.d('schule'), pg_temp.d('ik_inst'), 0, '', 'Konzertgitarre', 'Alhambra', NULL, '2021-03-15', 390, 'gut', NULL);
INSERT INTO inventar (schule_id, kategorie_id, laufnummer, inventarnummer, name, hersteller, seriennummer, kaufdatum, anschaffungswert, zustand, notizen) VALUES
  (pg_temp.d('schule'), pg_temp.d('ik_inst'), 0, '', 'Schlagzeug-Set', 'Pearl', NULL, '2019-01-20', 1200, 'defekt', 'Snare-Fell gerissen.');
INSERT INTO inventar (schule_id, kategorie_id, laufnummer, inventarnummer, name, hersteller, seriennummer, kaufdatum, anschaffungswert, zustand, notizen) VALUES
  (pg_temp.d('schule'), pg_temp.d('ik_technik'), 0, '', 'PA-Anlage', 'the box', NULL, '2020-06-10', 850, 'gut', NULL);
INSERT INTO inventar (schule_id, kategorie_id, laufnummer, inventarnummer, name, hersteller, seriennummer, kaufdatum, anschaffungswert, zustand, notizen) VALUES
  (pg_temp.d('schule'), pg_temp.d('ik_technik'), 0, '', 'Beamer Saal', 'Epson', NULL, '2023-02-01', 640, 'neu', NULL);
INSERT INTO inventar (schule_id, kategorie_id, laufnummer, inventarnummer, name, hersteller, seriennummer, kaufdatum, anschaffungswert, zustand, notizen) VALUES
  (pg_temp.d('schule'), pg_temp.d('ik_moebel'), 0, '', 'Notenständer (10 Stück)', 'K&M', NULL, '2018-08-01', 300, 'gebraucht', NULL);

-- ── Vorstand ───────────────────────────────────────────────────────────
INSERT INTO vorstand_ziele (id, schule_id, titel, beschreibung, zeitraum_typ, zeitraum_wert, verantwortlicher_id, status, erstellt_von) VALUES
  (pg_temp.d('z1'), pg_temp.d('schule'), '20 neue Mitglieder gewinnen', 'Schwerpunkt Kinderchor und Gitarre.', 'jahr',
   extract(year from now())::text, pg_temp.d('petra'), 'in_bearbeitung', pg_temp.d('petra')),
  (pg_temp.d('z2'), pg_temp.d('schule'), 'Neues Schlagzeug anschaffen', 'Förderantrag bei der Stadt stellen.', 'quartal',
   'Q' || extract(quarter from now())::text || ' ' || extract(year from now())::text, pg_temp.d('thomas'), 'offen', pg_temp.d('petra'));

INSERT INTO vorstand_aufgaben (schule_id, ziel_id, titel, verantwortlicher_id, faellig_am, status, erstellt_von) VALUES
  (pg_temp.d('schule'), pg_temp.d('z1'), 'Flyer für das Winterkonzert drucken', pg_temp.d('petra'), current_date + 5, 'erledigt', pg_temp.d('petra')),
  (pg_temp.d('schule'), pg_temp.d('z1'), 'Schnupperstunden an der Grundschule anbieten', pg_temp.d('admin'), current_date + 30, 'in_bearbeitung', pg_temp.d('petra')),
  (pg_temp.d('schule'), pg_temp.d('z1'), 'Webseite: Seite für den Kinderchor', pg_temp.d('thomas'), current_date + 14, 'offen', pg_temp.d('petra')),
  (pg_temp.d('schule'), pg_temp.d('z2'), 'Drei Angebote einholen', pg_temp.d('thomas'), current_date + 10, 'offen', pg_temp.d('petra')),
  (pg_temp.d('schule'), pg_temp.d('z2'), 'Förderantrag ausfüllen', pg_temp.d('petra'), current_date + 21, 'offen', pg_temp.d('petra'));

INSERT INTO vorstand_protokolle (schule_id, titel, sitzungstyp, datum, teilnehmer_ids, beschluesse, inhalt, erstellt_von) VALUES
  (pg_temp.d('schule'), 'Vorstandssitzung Oktober', 'vorstandssitzung', current_date - 35,
   ARRAY[pg_temp.d('petra'), pg_temp.d('thomas'), pg_temp.d('admin')],
   '1. Winterkonzert findet im Konzertsaal statt (einstimmig).' || chr(10) || '2. Ticketpreis 12 €, ermäßigt 6 €.',
   'TOP 1: Rückblick Herbstfest – rund 80 Gäste, 6 Probestunden vereinbart.' || chr(10) ||
   'TOP 2: Winterkonzert – Planung, Helfer für Einlass und Kasse gesucht.' || chr(10) ||
   'TOP 3: Verschiedenes – Schlagzeug defekt, Ersatz wird geprüft.', pg_temp.d('petra'));

SELECT (SELECT count(*) FROM profiles WHERE schule_id = pg_temp.d('schule')) AS konten,
       (SELECT count(*) FROM unterricht WHERE schule_id = pg_temp.d('schule')) AS kurse,
       (SELECT count(*) FROM stunden s JOIN unterricht u ON u.id = s.unterricht_id WHERE u.schule_id = pg_temp.d('schule')) AS stunden,
       (SELECT count(*) FROM anwesenheit a JOIN stunden s ON s.id = a.stunde_id JOIN unterricht u ON u.id = s.unterricht_id
         WHERE u.schule_id = pg_temp.d('schule')) AS anwesenheit,
       (SELECT count(*) FROM events WHERE schule_id = pg_temp.d('schule')) AS events,
       (SELECT count(*) FROM stuecke WHERE schule_id = pg_temp.d('schule')) AS stuecke;
