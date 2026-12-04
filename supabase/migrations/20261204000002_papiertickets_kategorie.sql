-- Papiertickets: Kategorie (normal oder ermäßigt) wird beim Drucken gewählt, auf dem Ticket steht nur ihr Preis.
-- An der Kasse gibt es deshalb keine Preiswahl mehr: jedes Papierticket bringt Kategorie und Preis mit.
-- Ersetzt preis_normal/preis_verguenstigt durch preis + verguenstigt (Tabelle ist neu, vorhandene Zeilen: Normalpreis).

ALTER TABLE public.ticket_papier ADD COLUMN IF NOT EXISTS verguenstigt boolean NOT NULL DEFAULT false;
ALTER TABLE public.ticket_papier ADD COLUMN IF NOT EXISTS preis numeric(8,2) CHECK (preis >= 0);
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'ticket_papier' AND column_name = 'preis_normal') THEN
    -- Verkaufte übernehmen Kategorie und Preis ihres Tickets, unverkaufte den Normalpreis
    UPDATE public.ticket_papier p SET preis = coalesce(t.preis, p.preis_normal), verguenstigt = coalesce(t.verguenstigt, false)
    FROM public.ticket_papier x LEFT JOIN public.tickets t ON t.id = x.ticket_id
    WHERE x.id = p.id AND p.preis IS NULL;
  END IF;
END $$;
ALTER TABLE public.ticket_papier ALTER COLUMN preis SET NOT NULL;
ALTER TABLE public.ticket_papier DROP COLUMN IF EXISTS preis_normal;
ALTER TABLE public.ticket_papier DROP COLUMN IF EXISTS preis_verguenstigt;

-- Neu: p_verguenstigt. grund: nicht_eingerichtet | anzahl | vorbei | kein_ermaessigt
DROP FUNCTION IF EXISTS public.papiertickets_anlegen(uuid, integer);
CREATE OR REPLACE FUNCTION public.papiertickets_anlegen(p_event_id uuid, p_anzahl integer, p_verguenstigt boolean DEFAULT false)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $function$
DECLARE
  v_te record;
  v_von integer;
BEGIN
  IF auth.uid() IS NULL OR NOT public.ist_admin_von_event(p_event_id) THEN
    RAISE EXCEPTION 'Keine Berechtigung' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v_te FROM public.ticket_einstellungen WHERE event_id = p_event_id FOR UPDATE;   -- auch: Nummern nacheinander
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'grund', 'nicht_eingerichtet'); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.events e WHERE e.id = p_event_id AND e.geloescht_am IS NULL
                 AND now() <= coalesce(e.ende, e.beginn + interval '6 hours')) THEN
    RETURN jsonb_build_object('ok', false, 'grund', 'vorbei');
  END IF;
  IF p_anzahl IS NULL OR p_anzahl < 1 OR p_anzahl > 200 THEN RETURN jsonb_build_object('ok', false, 'grund', 'anzahl'); END IF;
  IF coalesce(p_verguenstigt, false) AND v_te.preis_verguenstigt IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'grund', 'kein_ermaessigt');
  END IF;

  SELECT coalesce(max(nummer), 0) + 1 INTO v_von FROM public.ticket_papier WHERE event_id = p_event_id;
  INSERT INTO public.ticket_papier (event_id, nummer, preis, verguenstigt, erstellt_von)
  SELECT p_event_id, n, CASE WHEN p_verguenstigt THEN v_te.preis_verguenstigt ELSE v_te.preis_normal END, coalesce(p_verguenstigt, false), auth.uid()
  FROM generate_series(v_von, v_von + p_anzahl - 1) n;
  RETURN jsonb_build_object('ok', true, 'von', v_von, 'bis', v_von + p_anzahl - 1);
END;
$function$;

-- Ergebnis { ok, id, nummer, preis, verguenstigt } oder wie bisher { ok: false, grund, … }
CREATE OR REPLACE FUNCTION public.papier_finden(p_event_id uuid, p_eingabe text)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $function$
DECLARE
  v_schule uuid;
  v_p record;
  v_ein text := lower(btrim(coalesce(p_eingabe, '')));
BEGIN
  IF auth.uid() IS NULL OR NOT public.darf_kassieren(p_event_id) THEN
    RAISE EXCEPTION 'Keine Berechtigung' USING ERRCODE = '42501';
  END IF;
  SELECT schule_id INTO v_schule FROM public.events WHERE id = p_event_id;
  SELECT p.*, e.titel, e.schule_id INTO v_p FROM public.ticket_papier p JOIN public.events e ON e.id = p.event_id WHERE false;
  IF v_ein ~ '^[0-9]{1,6}$' THEN
    SELECT p.*, e.titel, e.schule_id INTO v_p FROM public.ticket_papier p JOIN public.events e ON e.id = p.event_id
    WHERE p.event_id = p_event_id AND p.nummer = v_ein::integer;
  ELSIF v_ein ~ '^[0-9a-f]{32}$' THEN
    SELECT p.*, e.titel, e.schule_id INTO v_p FROM public.ticket_papier p JOIN public.events e ON e.id = p.event_id
    WHERE p.code = v_ein;
  END IF;
  IF v_p.id IS NULL OR v_p.schule_id <> v_schule THEN   -- andere Schulen werden nicht verraten
    RETURN jsonb_build_object('ok', false, 'grund', 'unbekannt');
  ELSIF v_p.event_id <> p_event_id THEN
    RETURN jsonb_build_object('ok', false, 'grund', 'falsche_veranstaltung', 'event_titel', v_p.titel, 'nummer', v_p.nummer);
  ELSIF v_p.status <> 'frei' THEN
    RETURN jsonb_build_object('ok', false, 'grund', v_p.status, 'nummer', v_p.nummer);
  END IF;
  RETURN jsonb_build_object('ok', true, 'id', v_p.id, 'nummer', v_p.nummer, 'preis', v_p.preis, 'verguenstigt', v_p.verguenstigt);
END;
$function$;

-- p_posten: [{ "id": uuid }] – Kategorie und Preis kommen vom Papierticket.
-- grund: geschlossen | anzahl | nicht_frei (nummer) | zu_wenig_frei | betrag | methode
CREATE OR REPLACE FUNCTION public.papier_verkaufen(p_event_id uuid, p_posten jsonb, p_betrag numeric, p_vorgang uuid,
  p_methode text DEFAULT 'bar', p_name text DEFAULT NULL)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $function$
DECLARE
  v_te record;
  v_b record;
  v_p record;
  v_n integer;
  v_belegt integer;
  v_summe numeric(10,2) := 0;
  v_ticket uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT public.darf_kassieren(p_event_id) THEN
    RAISE EXCEPTION 'Keine Berechtigung' USING ERRCODE = '42501';
  END IF;
  IF p_vorgang IS NULL THEN
    RAISE EXCEPTION 'Vorgang fehlt' USING ERRCODE = '22023';
  END IF;
  IF p_methode IS NULL OR p_methode NOT IN ('bar', 'karte', 'ueberweisung') THEN
    RETURN jsonb_build_object('ok', false, 'grund', 'methode');
  END IF;
  SELECT * INTO v_te FROM public.ticket_einstellungen WHERE event_id = p_event_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'grund', 'geschlossen'); END IF;

  -- Schon verbucht (Antwort ging verloren)?
  SELECT b.*, (SELECT count(*) FROM public.tickets t WHERE t.bestellung_id = b.id) AS anzahl INTO v_b
  FROM public.ticket_bestellungen b WHERE b.id = p_vorgang;
  IF FOUND THEN
    IF v_b.event_id <> p_event_id OR v_b.herkunft <> 'papier' OR v_b.erstellt_von IS DISTINCT FROM auth.uid() THEN
      RAISE EXCEPTION 'Vorgang schon vergeben' USING ERRCODE = '22023';
    END IF;
    RETURN jsonb_build_object('ok', true, 'anzahl', v_b.anzahl);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.events e WHERE e.id = p_event_id AND e.geloescht_am IS NULL
                 AND now() <= coalesce(e.ende, e.beginn + interval '6 hours')) THEN
    RETURN jsonb_build_object('ok', false, 'grund', 'geschlossen');
  END IF;
  IF p_posten IS NULL OR jsonb_typeof(p_posten) <> 'array' THEN RETURN jsonb_build_object('ok', false, 'grund', 'anzahl'); END IF;
  v_n := jsonb_array_length(p_posten);
  IF v_n < 1 OR v_n > 50
     OR (SELECT count(DISTINCT x->>'id') FROM jsonb_array_elements(p_posten) x) <> v_n THEN
    RETURN jsonb_build_object('ok', false, 'grund', 'anzahl');
  END IF;

  -- Alle Posten prüfen und sperren
  IF (SELECT count(*) FROM jsonb_array_elements(p_posten) x
      JOIN public.ticket_papier p ON p.id::text = x->>'id' AND p.event_id = p_event_id) <> v_n THEN
    RETURN jsonb_build_object('ok', false, 'grund', 'nicht_frei');
  END IF;
  FOR v_p IN
    SELECT p.* FROM jsonb_array_elements(p_posten) x
    JOIN public.ticket_papier p ON p.id::text = x->>'id' AND p.event_id = p_event_id
    ORDER BY p.nummer
    FOR UPDATE OF p
  LOOP
    IF v_p.status <> 'frei' THEN
      RETURN jsonb_build_object('ok', false, 'grund', 'nicht_frei', 'nummer', v_p.nummer);
    END IF;
    v_summe := v_summe + v_p.preis;
  END LOOP;

  SELECT count(*) INTO v_belegt
  FROM public.tickets t JOIN public.ticket_bestellungen b ON b.id = t.bestellung_id
  WHERE t.event_id = p_event_id AND (t.status IN ('gueltig', 'eingeloest') OR (t.status = 'reserviert' AND b.frist > clock_timestamp()));
  IF v_te.kapazitaet - v_belegt < v_n THEN RETURN jsonb_build_object('ok', false, 'grund', 'zu_wenig_frei'); END IF;
  IF p_betrag IS DISTINCT FROM v_summe THEN RETURN jsonb_build_object('ok', false, 'grund', 'betrag'); END IF;

  INSERT INTO public.ticket_bestellungen (id, schule_id, event_id, herkunft, kaeufer_name, status, erstellt_von)
  SELECT p_vorgang, e.schule_id, e.id, 'papier', nullif(left(btrim(coalesce(p_name, '')), 100), ''), 'bezahlt', auth.uid()
  FROM public.events e WHERE e.id = p_event_id;
  FOR v_p IN
    SELECT p.* FROM jsonb_array_elements(p_posten) x
    JOIN public.ticket_papier p ON p.id::text = x->>'id' AND p.event_id = p_event_id
    ORDER BY p.nummer
  LOOP
    INSERT INTO public.tickets (bestellung_id, event_id, preis, verguenstigt, status, code)
    VALUES (p_vorgang, p_event_id, v_p.preis, v_p.verguenstigt, 'gueltig', v_p.code)
    RETURNING id INTO v_ticket;
    UPDATE public.ticket_papier SET status = 'verkauft', ticket_id = v_ticket WHERE id = v_p.id;
  END LOOP;
  IF v_summe > 0 THEN
    INSERT INTO public.ticket_zahlungen (bestellung_id, methode, betrag, angenommen_von) VALUES (p_vorgang, p_methode, v_summe, auth.uid());
  END IF;
  RETURN jsonb_build_object('ok', true, 'anzahl', v_n);
END;
$function$;
