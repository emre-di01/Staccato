-- Papiertickets löschen (nur unverkaufte: frei oder gesperrt). Gelöscht heißt: aus Übersicht und Zählung raus,
-- Nummer und Code bleiben aber belegt. Nummern werden nie neu vergeben, ein alter Ausdruck wird an Kasse
-- (papier_finden → geloescht) und Einlass (gesperrt) abgewiesen. Verkaufte Tickets: weiter über Storno.

ALTER TABLE public.ticket_papier DROP CONSTRAINT IF EXISTS ticket_papier_status_check;
ALTER TABLE public.ticket_papier ADD CONSTRAINT ticket_papier_status_check CHECK (status IN ('frei', 'verkauft', 'gesperrt', 'geloescht'));
ALTER TABLE public.ticket_papier ADD COLUMN IF NOT EXISTS geloescht_am timestamptz;
ALTER TABLE public.ticket_papier ADD COLUMN IF NOT EXISTS geloescht_von uuid REFERENCES public.profiles(id) ON DELETE SET NULL;

-- Ergebnis { ok, anzahl } (Anzahl tatsächlich gelöschter; verkaufte und fremde werden übergangen)
CREATE OR REPLACE FUNCTION public.papiertickets_loeschen(p_event_id uuid, p_ids uuid[])
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $function$
DECLARE
  v_n integer;
BEGIN
  IF auth.uid() IS NULL OR NOT public.ist_admin_von_event(p_event_id) THEN
    RAISE EXCEPTION 'Keine Berechtigung' USING ERRCODE = '42501';
  END IF;
  PERFORM 1 FROM public.ticket_einstellungen WHERE event_id = p_event_id FOR UPDATE;   -- wie beim Verkauf: zuerst diese Sperre
  UPDATE public.ticket_papier SET status = 'geloescht', geloescht_am = now(), geloescht_von = auth.uid()
  WHERE event_id = p_event_id AND id = ANY (coalesce(p_ids, '{}')) AND status IN ('frei', 'gesperrt');
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN jsonb_build_object('ok', true, 'anzahl', v_n);
END;
$function$;

-- Sperren/Freigeben: gelöschte bleiben gelöscht
CREATE OR REPLACE FUNCTION public.papierticket_sperren(p_id uuid, p_gesperrt boolean)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $function$
DECLARE
  v_p record;
BEGIN
  SELECT * INTO v_p FROM public.ticket_papier WHERE id = p_id FOR UPDATE;
  IF auth.uid() IS NULL OR NOT FOUND OR NOT public.ist_admin_von_event(v_p.event_id) THEN
    RAISE EXCEPTION 'Keine Berechtigung' USING ERRCODE = '42501';
  END IF;
  IF v_p.status IN ('verkauft', 'geloescht') THEN RETURN jsonb_build_object('ok', false, 'grund', v_p.status); END IF;
  UPDATE public.ticket_papier
  SET status = CASE WHEN p_gesperrt THEN 'gesperrt' ELSE 'frei' END,
      gesperrt_am = CASE WHEN p_gesperrt THEN now() END,
      gesperrt_von = CASE WHEN p_gesperrt THEN auth.uid() END
  WHERE id = p_id;
  RETURN jsonb_build_object('ok', true);
END;
$function$;

-- Einlass und Prüfmodus: gelöschte wie gesperrte abweisen. Sonst unverändert (Stand 20261204000001).
CREATE OR REPLACE FUNCTION public.ticket_scannen(p_event_id uuid, p_code text, p_scan_id uuid)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $function$
DECLARE
  v_event record;
  v_scan record;
  v_t record;
  v_p record;
  v_ergebnis text;
  v_titel text;
  v_zeit timestamptz;
BEGIN
  IF auth.uid() IS NULL OR NOT public.darf_scannen(p_event_id) THEN
    RAISE EXCEPTION 'Keine Berechtigung' USING ERRCODE = '42501';
  END IF;
  IF p_scan_id IS NULL THEN
    RAISE EXCEPTION 'scan_id fehlt' USING ERRCODE = '22023';
  END IF;
  SELECT id, schule_id, beginn, coalesce(ende, beginn + interval '6 hours') AS ende INTO v_event FROM public.events WHERE id = p_event_id;
  IF clock_timestamp() < v_event.beginn - interval '12 hours' THEN
    RETURN jsonb_build_object('ergebnis', 'zu_frueh', 'ab', v_event.beginn - interval '12 hours');
  ELSIF clock_timestamp() > v_event.ende + interval '6 hours' THEN
    RETURN jsonb_build_object('ergebnis', 'vorbei');
  END IF;

  PERFORM 1 FROM public.ticket_einstellungen WHERE event_id = p_event_id FOR SHARE;
  SELECT t.id, t.event_id, t.status, t.eingeloest_am, t.verguenstigt, e.titel, e.schule_id, tp.nummer INTO v_t
  FROM public.tickets t JOIN public.events e ON e.id = t.event_id
  LEFT JOIN public.ticket_papier tp ON tp.ticket_id = t.id
  WHERE t.code = p_code FOR UPDATE OF t;
  -- Vielleicht ein noch nicht verkauftes Papierticket (immer abfragen: v_p muss belegt sein)
  SELECT tp.event_id, tp.status, tp.nummer, e.titel, e.schule_id INTO v_p
  FROM public.ticket_papier tp JOIN public.events e ON e.id = tp.event_id WHERE tp.code = p_code AND v_t.id IS NULL;

  SELECT * INTO v_scan FROM public.ticket_scans WHERE id = p_scan_id;
  IF FOUND THEN
    IF v_scan.gescannt_von IS DISTINCT FROM auth.uid() OR v_scan.event_id <> p_event_id
       OR v_scan.ticket_id IS DISTINCT FROM (CASE WHEN v_t.schule_id = v_event.schule_id THEN v_t.id END) THEN
      RAISE EXCEPTION 'scan_id schon vergeben' USING ERRCODE = '22023';
    END IF;
    v_ergebnis := v_scan.ergebnis;
    v_zeit := v_t.eingeloest_am;
  ELSE
    IF v_t.id IS NULL AND v_p.schule_id = v_event.schule_id THEN
      v_ergebnis := CASE WHEN v_p.event_id <> p_event_id THEN 'falsche_veranstaltung'
                         WHEN v_p.status IN ('gesperrt', 'geloescht') THEN 'gesperrt' ELSE 'nicht_verkauft' END;
    ELSIF v_t.id IS NULL OR v_t.schule_id <> v_event.schule_id THEN
      v_ergebnis := 'unbekannt';   -- Tickets anderer Schulen werden nicht verraten
    ELSIF v_t.event_id <> p_event_id THEN
      v_ergebnis := 'falsche_veranstaltung';
    ELSIF v_t.status = 'gueltig' THEN
      v_ergebnis := 'ok';
      v_zeit := clock_timestamp();
      UPDATE public.tickets SET status = 'eingeloest', eingeloest_am = v_zeit WHERE id = v_t.id;
    ELSIF v_t.status = 'eingeloest' THEN
      v_ergebnis := 'schon_eingeloest';
      v_zeit := v_t.eingeloest_am;
    ELSIF v_t.status = 'demo' THEN
      v_ergebnis := 'demo';   -- im Testmodus gekauft: nie einlassen
    ELSE
      v_ergebnis := 'storniert';
    END IF;
    INSERT INTO public.ticket_scans (id, event_id, ticket_id, gescannt_von, ergebnis)
    VALUES (p_scan_id, p_event_id, CASE WHEN v_t.schule_id = v_event.schule_id THEN v_t.id END, auth.uid(), v_ergebnis);
  END IF;
  IF v_ergebnis = 'falsche_veranstaltung' THEN v_titel := coalesce(v_t.titel, v_p.titel); END IF;

  RETURN jsonb_build_object('ergebnis', v_ergebnis,
    'eingeloest_am', CASE WHEN v_ergebnis IN ('ok', 'schon_eingeloest') THEN v_zeit END,
    'event_titel', v_titel,
    'papier_nr', CASE WHEN v_t.schule_id = v_event.schule_id THEN v_t.nummer WHEN v_p.schule_id = v_event.schule_id THEN v_p.nummer END,
    'verguenstigt', CASE WHEN v_ergebnis IN ('ok', 'schon_eingeloest') THEN v_t.verguenstigt END,
    'eingelassen', (SELECT count(*) FROM public.tickets WHERE event_id = p_event_id AND status = 'eingeloest'),
    'gesamt', (SELECT count(*) FROM public.tickets WHERE event_id = p_event_id AND status IN ('gueltig', 'eingeloest')));
END;
$function$;

CREATE OR REPLACE FUNCTION public.ticket_pruefen(p_event_id uuid, p_code text)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $function$
DECLARE
  v_schule uuid;
  v_t record;
  v_p record;
  v_ergebnis text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.darf_scannen(p_event_id) THEN
    RAISE EXCEPTION 'Keine Berechtigung' USING ERRCODE = '42501';
  END IF;
  SELECT schule_id INTO v_schule FROM public.events WHERE id = p_event_id AND geloescht_am IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Keine Berechtigung' USING ERRCODE = '42501';
  END IF;

  SELECT t.event_id, t.status, t.eingeloest_am, t.verguenstigt, e.titel, e.schule_id, tp.nummer INTO v_t
  FROM public.tickets t JOIN public.events e ON e.id = t.event_id
  LEFT JOIN public.ticket_papier tp ON tp.ticket_id = t.id
  WHERE t.code = p_code;
  SELECT tp.event_id, tp.status, tp.nummer, e.titel, e.schule_id INTO v_p
  FROM public.ticket_papier tp JOIN public.events e ON e.id = tp.event_id WHERE tp.code = p_code AND v_t.event_id IS NULL;

  IF v_t.event_id IS NULL AND v_p.schule_id = v_schule THEN
    v_ergebnis := CASE WHEN v_p.event_id <> p_event_id THEN 'falsche_veranstaltung'
                       WHEN v_p.status IN ('gesperrt', 'geloescht') THEN 'gesperrt' ELSE 'nicht_verkauft' END;
  ELSIF v_t.event_id IS NULL OR v_t.schule_id <> v_schule THEN
    v_ergebnis := 'unbekannt';   -- Tickets anderer Schulen werden nicht verraten
  ELSIF v_t.event_id <> p_event_id THEN
    v_ergebnis := 'falsche_veranstaltung';
  ELSIF v_t.status = 'gueltig' THEN
    v_ergebnis := 'gueltig';
  ELSIF v_t.status = 'eingeloest' THEN
    v_ergebnis := 'schon_eingeloest';
  ELSIF v_t.status = 'demo' THEN
    v_ergebnis := 'demo';
  ELSE
    v_ergebnis := 'storniert';
  END IF;

  RETURN jsonb_build_object('ergebnis', v_ergebnis,
    'eingeloest_am', CASE WHEN v_ergebnis = 'schon_eingeloest' THEN v_t.eingeloest_am END,
    'event_titel', CASE WHEN v_ergebnis = 'falsche_veranstaltung' THEN coalesce(v_t.titel, v_p.titel) END,
    'papier_nr', CASE WHEN v_t.schule_id = v_schule THEN v_t.nummer WHEN v_p.schule_id = v_schule THEN v_p.nummer END,
    'verguenstigt', CASE WHEN v_ergebnis IN ('gueltig', 'schon_eingeloest') THEN v_t.verguenstigt END);
END;
$function$;
