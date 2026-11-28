-- demo_schule_loeschen: lief beim nächtlichen demo_bereinigen (Cron, intern) auf einen Fehler, sobald die
-- abgelaufene Demo-Schule Konten hatte – delete_auth_user lässt nur Admins/Superadmins zu, nicht interne Aufrufe.
-- Außerdem: Interessenten mit Probe-Raum blockierten das Löschen der Räume (FK), Vorstand/Inventar/Eltern
-- blieben liegen, und Konten mit weiteren Schulen, deren Profil noch auf die Demo-Schule zeigte, blockierten
-- das Löschen der Schule.
-- Die Berechtigung prüft die Funktion am Anfang selbst; die Konten löscht sie deshalb direkt.

CREATE OR REPLACE FUNCTION demo_schule_loeschen(p_schule_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $$
BEGIN
  IF NOT public.ist_intern() AND public.meine_rolle() IS DISTINCT FROM 'superadmin' THEN RAISE EXCEPTION 'Keine Berechtigung' USING ERRCODE = '42501'; END IF;
  UPDATE public.demo_anfragen SET status = 'archiviert' WHERE schule_id = p_schule_id;

  -- Ticketbestellungen zuerst (Events mit Bestellungen sind sonst nicht löschbar); Tickets und Zahlungen per CASCADE
  DELETE FROM public.ticket_bestellungen WHERE schule_id = p_schule_id;
  DELETE FROM public.ticket_einstellungen WHERE event_id IN (SELECT id FROM public.events WHERE schule_id = p_schule_id);

  -- Sessions
  DELETE FROM public.session_reaktionen WHERE session_id IN (SELECT id FROM public.unterricht_sessions WHERE schule_id = p_schule_id);
  DELETE FROM public.session_teilnehmer WHERE session_id IN (SELECT id FROM public.unterricht_sessions WHERE schule_id = p_schule_id);
  DELETE FROM public.unterricht_sessions WHERE schule_id = p_schule_id;

  -- Stunden + Anwesenheit
  DELETE FROM public.anwesenheit WHERE stunde_id IN (
    SELECT s.id FROM public.stunden s JOIN public.unterricht u ON u.id = s.unterricht_id WHERE u.schule_id = p_schule_id);
  DELETE FROM public.stunden_lehrer WHERE stunde_id IN (
    SELECT s.id FROM public.stunden s JOIN public.unterricht u ON u.id = s.unterricht_id WHERE u.schule_id = p_schule_id);
  DELETE FROM public.stunden WHERE unterricht_id IN (SELECT id FROM public.unterricht WHERE schule_id = p_schule_id);

  -- Unterricht-Verknüpfungen
  DELETE FROM public.unterricht_stuecke  WHERE unterricht_id IN (SELECT id FROM public.unterricht WHERE schule_id = p_schule_id);
  DELETE FROM public.unterricht_schueler WHERE unterricht_id IN (SELECT id FROM public.unterricht WHERE schule_id = p_schule_id);
  DELETE FROM public.unterricht_lehrer   WHERE unterricht_id IN (SELECT id FROM public.unterricht WHERE schule_id = p_schule_id);
  DELETE FROM public.unterricht WHERE schule_id = p_schule_id;

  -- Events
  DELETE FROM public.event_stuecke    WHERE event_id IN (SELECT id FROM public.events WHERE schule_id = p_schule_id);
  DELETE FROM public.event_teilnehmer WHERE event_id IN (SELECT id FROM public.events WHERE schule_id = p_schule_id);
  DELETE FROM public.events WHERE schule_id = p_schule_id;

  -- Nachrichten
  DELETE FROM public.nachricht_gelesen   WHERE nachricht_id IN (SELECT id FROM public.nachrichten WHERE schule_id = p_schule_id);
  DELETE FROM public.nachricht_geloescht WHERE nachricht_id IN (SELECT id FROM public.nachrichten WHERE schule_id = p_schule_id);
  DELETE FROM public.nachrichten WHERE schule_id = p_schule_id;

  -- Repertoire
  DELETE FROM public.stueck_dateien WHERE stueck_id IN (SELECT id FROM public.stuecke WHERE schule_id = p_schule_id);
  DELETE FROM public.event_stuecke  WHERE stueck_id IN (SELECT id FROM public.stuecke WHERE schule_id = p_schule_id);
  DELETE FROM public.stuecke WHERE schule_id = p_schule_id;

  -- Vorstand, Inventar
  DELETE FROM public.vorstand_aufgaben   WHERE schule_id = p_schule_id;
  DELETE FROM public.vorstand_protokolle WHERE schule_id = p_schule_id;
  DELETE FROM public.vorstand_ziele      WHERE schule_id = p_schule_id;
  DELETE FROM public.inventar            WHERE schule_id = p_schule_id;
  DELETE FROM public.inventar_kategorien WHERE schule_id = p_schule_id;

  -- Interessenten vor Räumen und Instrumenten (probe_raum_id, instrument_id)
  DELETE FROM public.interessenten WHERE schule_id = p_schule_id;
  DELETE FROM public.lehrer_instrumente WHERE instrument_id IN (SELECT id FROM public.instrumente WHERE schule_id = p_schule_id);
  DELETE FROM public.raeume      WHERE schule_id = p_schule_id;
  DELETE FROM public.instrumente WHERE schule_id = p_schule_id;
  DELETE FROM public.rechnungen  WHERE schule_id = p_schule_id;
  DELETE FROM public.dateien     WHERE schule_id = p_schule_id;

  -- Konten, die AUSSCHLIESSLICH in dieser Schule sind und keine Superadmins: endgültig löschen
  -- (Profil per CASCADE, Dateien über konto_geloescht_vormerken)
  DELETE FROM auth.users u
   WHERE u.id IN (SELECT sm.user_id FROM public.schul_mitgliedschaften sm WHERE sm.schule_id = p_schule_id)
     AND NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = u.id AND p.rolle = 'superadmin')
     AND NOT EXISTS (SELECT 1 FROM public.schul_mitgliedschaften sm2
                      WHERE sm2.user_id = u.id AND sm2.schule_id <> p_schule_id AND sm2.aktiv);

  -- Übrige Konten (weitere Schule oder Superadmin) auf eine andere Schule umhängen
  UPDATE public.profiles p
     SET schule_id = COALESCE((SELECT m.schule_id FROM public.schul_mitgliedschaften m
                                WHERE m.user_id = p.id AND m.schule_id <> p_schule_id AND m.aktiv
                                ORDER BY m.beigetreten_am LIMIT 1), '00000000-0000-0000-0000-000000000001')
   WHERE p.schule_id = p_schule_id;
  UPDATE public.profiles SET letzte_schule_id = schule_id WHERE letzte_schule_id = p_schule_id;
  DELETE FROM public.eltern_schueler es
   WHERE NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = es.eltern_id)
      OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = es.schueler_id);
  DELETE FROM public.schul_mitgliedschaften WHERE schule_id = p_schule_id;

  DELETE FROM public.schulen WHERE id = p_schule_id;
END;
$$;
