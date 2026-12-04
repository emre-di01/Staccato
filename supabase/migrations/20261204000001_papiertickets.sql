-- Papiertickets: Admins drucken Blanko-Tickets mit Nummer und QR-Code. Gültig werden sie erst, wenn sie an der
-- Kasse gescannt und bezahlt werden (Admins oder Freigabe „Kasse“, jederzeit bis zum Ende der Veranstaltung).
-- Gedruckt belegt ein Ticket keinen Platz; erst der Verkauf zählt zum Kontingent.
-- Beim Verkauf entsteht eine normale Bestellung (herkunft 'papier', bezahlt) mit gültigen Tickets, deren Code der
-- aufgedruckte ist. Einlass, Storno, Erstattung und Zahlart ändern laufen deshalb wie bei allen Tickets.
-- Preise: die beim Drucken gültigen (stehen auf dem Papier), normal oder vergünstigt, auch am Abend selbst.

ALTER TABLE public.ticket_bestellungen DROP CONSTRAINT IF EXISTS ticket_bestellungen_herkunft_check;
ALTER TABLE public.ticket_bestellungen ADD CONSTRAINT ticket_bestellungen_herkunft_check
  CHECK (herkunft IN ('mitglied', 'abendkasse', 'shop', 'papier'));

ALTER TABLE public.ticket_scans DROP CONSTRAINT IF EXISTS ticket_scans_ergebnis_check;
ALTER TABLE public.ticket_scans ADD CONSTRAINT ticket_scans_ergebnis_check
  CHECK (ergebnis IN ('ok', 'schon_eingeloest', 'storniert', 'falsche_veranstaltung', 'unbekannt', 'demo', 'nicht_verkauft', 'gesperrt'));

CREATE TABLE IF NOT EXISTS public.ticket_papier (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id           uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  nummer             integer NOT NULL CHECK (nummer > 0),
  code               text NOT NULL UNIQUE DEFAULT replace(gen_random_uuid()::text, '-', ''),
  preis_normal       numeric(8,2) NOT NULL CHECK (preis_normal >= 0),
  preis_verguenstigt numeric(8,2) CHECK (preis_verguenstigt >= 0),
  status             text NOT NULL DEFAULT 'frei' CHECK (status IN ('frei', 'verkauft', 'gesperrt')),
  ticket_id          uuid UNIQUE REFERENCES public.tickets(id) ON DELETE SET NULL,
  erstellt_von       uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  erstellt_am        timestamptz NOT NULL DEFAULT now(),
  gesperrt_am        timestamptz,
  gesperrt_von       uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  UNIQUE (event_id, nummer)
);

-- Lesen nur Admins der Schule (Druck und Übersicht); geschrieben wird nur über die Funktionen unten
ALTER TABLE public.ticket_papier ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "ticket_papier: admin lesen" ON public.ticket_papier;
CREATE POLICY "ticket_papier: admin lesen" ON public.ticket_papier FOR SELECT USING (public.ist_admin_von_event(event_id));

-- Neue Papiertickets anlegen. Ergebnis { ok, von, bis } oder { ok: false, grund: nicht_eingerichtet | anzahl | vorbei }
CREATE OR REPLACE FUNCTION public.papiertickets_anlegen(p_event_id uuid, p_anzahl integer)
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

  SELECT coalesce(max(nummer), 0) + 1 INTO v_von FROM public.ticket_papier WHERE event_id = p_event_id;
  INSERT INTO public.ticket_papier (event_id, nummer, preis_normal, preis_verguenstigt, erstellt_von)
  SELECT p_event_id, n, v_te.preis_normal, v_te.preis_verguenstigt, auth.uid()
  FROM generate_series(v_von, v_von + p_anzahl - 1) n;
  RETURN jsonb_build_object('ok', true, 'von', v_von, 'bis', v_von + p_anzahl - 1);
END;
$function$;

-- Unverkauftes Papierticket sperren (verloren) oder wieder freigeben. grund: verkauft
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
  IF v_p.status = 'verkauft' THEN RETURN jsonb_build_object('ok', false, 'grund', 'verkauft'); END IF;
  UPDATE public.ticket_papier
  SET status = CASE WHEN p_gesperrt THEN 'gesperrt' ELSE 'frei' END,
      gesperrt_am = CASE WHEN p_gesperrt THEN now() END,
      gesperrt_von = CASE WHEN p_gesperrt THEN auth.uid() END
  WHERE id = p_id;
  RETURN jsonb_build_object('ok', true);
END;
$function$;

-- Kasse: Papierticket per Code (QR) oder Nummer finden.
-- Ergebnis { ok, id, nummer, preis_normal, preis_verguenstigt } oder
-- { ok: false, grund: unbekannt | falsche_veranstaltung (event_titel) | verkauft | gesperrt, nummer }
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
  RETURN jsonb_build_object('ok', true, 'id', v_p.id, 'nummer', v_p.nummer,
    'preis_normal', v_p.preis_normal, 'preis_verguenstigt', v_p.preis_verguenstigt);
END;
$function$;

-- Papiertickets verkaufen. p_posten: [{ "id": uuid, "verguenstigt": bool }], p_vorgang = Bestell-ID (wiederholbar).
-- Ergebnis { ok, anzahl } oder { ok: false, grund: geschlossen | anzahl | nicht_frei (nummer) | preis | zu_wenig_frei | betrag | methode }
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
    SELECT p.*, coalesce((x->>'verguenstigt')::boolean, false) AS verg
    FROM jsonb_array_elements(p_posten) x
    JOIN public.ticket_papier p ON p.id::text = x->>'id' AND p.event_id = p_event_id
    ORDER BY p.nummer
    FOR UPDATE OF p
  LOOP
    IF v_p.status <> 'frei' THEN
      RETURN jsonb_build_object('ok', false, 'grund', 'nicht_frei', 'nummer', v_p.nummer);
    END IF;
    IF v_p.verg AND v_p.preis_verguenstigt IS NULL THEN
      RETURN jsonb_build_object('ok', false, 'grund', 'preis', 'nummer', v_p.nummer);
    END IF;
    v_summe := v_summe + CASE WHEN v_p.verg THEN v_p.preis_verguenstigt ELSE v_p.preis_normal END;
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
    SELECT p.*, coalesce((x->>'verguenstigt')::boolean, false) AS verg
    FROM jsonb_array_elements(p_posten) x JOIN public.ticket_papier p ON p.id::text = x->>'id' AND p.event_id = p_event_id
    ORDER BY p.nummer
  LOOP
    INSERT INTO public.tickets (bestellung_id, event_id, preis, verguenstigt, status, code)
    VALUES (p_vorgang, p_event_id, CASE WHEN v_p.verg THEN v_p.preis_verguenstigt ELSE v_p.preis_normal END, v_p.verg, 'gueltig', v_p.code)
    RETURNING id INTO v_ticket;
    UPDATE public.ticket_papier SET status = 'verkauft', ticket_id = v_ticket WHERE id = v_p.id;
  END LOOP;
  IF v_summe > 0 THEN
    INSERT INTO public.ticket_zahlungen (bestellung_id, methode, betrag, angenommen_von) VALUES (p_vorgang, p_methode, v_summe, auth.uid());
  END IF;
  RETURN jsonb_build_object('ok', true, 'anzahl', v_n);
END;
$function$;

-- Einlass: unverkaufte und gesperrte Papiertickets erkennen; bei Papiertickets Nummer und „vergünstigt“ melden.
-- Sonst unverändert (Stand 20261124000012).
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
                         WHEN v_p.status = 'gesperrt' THEN 'gesperrt' ELSE 'nicht_verkauft' END;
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

-- Prüfmodus: dieselben Ergänzungen. Sonst unverändert (Stand 20261126000000).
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
                       WHEN v_p.status = 'gesperrt' THEN 'gesperrt' ELSE 'nicht_verkauft' END;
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

-- Kasse: Veranstaltungen mit Papiertickets erscheinen auch ohne eingeschalteten Verkauf; 'papier' = es gibt welche.
-- Sonst unverändert (Stand 20261201000000).
CREATE OR REPLACE FUNCTION public.meine_kassen_events()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Nicht angemeldet' USING ERRCODE = '42501';
  END IF;
  RETURN (
    SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id', e.id, 'titel', e.titel, 'beginn', e.beginn, 'zeitzone', s.zeitzone,
      'ab', e.beginn - interval '3 hours', 'bis', coalesce(e.ende, e.beginn + interval '6 hours'), 'offen', public.abendkasse_offen(e.id),
      'helfer', f.profil_id IS NOT NULL,
      'preis', coalesce(te.preis_abendkasse, te.preis_normal),
      'frei', greatest(te.kapazitaet - (
        SELECT count(*) FROM public.tickets t JOIN public.ticket_bestellungen b ON b.id = t.bestellung_id
        WHERE t.event_id = e.id AND (t.status IN ('gueltig', 'eingeloest') OR (t.status = 'reserviert' AND b.frist > now()))), 0),
      'kassiert', k.gesamt,
      'kassiert_bar', k.bar,
      'papier', EXISTS (SELECT 1 FROM public.ticket_papier tp WHERE tp.event_id = e.id)
    ) ORDER BY e.beginn), '[]'::jsonb)
    FROM public.events e
    JOIN public.ticket_einstellungen te ON te.event_id = e.id
    JOIN public.schulen s ON s.id = e.schule_id
    LEFT JOIN public.ticket_freigaben f ON f.event_id = e.id AND f.profil_id = auth.uid() AND f.kasse
    CROSS JOIN LATERAL (SELECT coalesce(sum(z.betrag), 0) AS gesamt, coalesce(sum(z.betrag) FILTER (WHERE z.methode = 'bar'), 0) AS bar
      FROM public.ticket_zahlungen z JOIN public.ticket_bestellungen b ON b.id = z.bestellung_id
      WHERE b.event_id = e.id AND z.angenommen_von = auth.uid()) k
    WHERE e.geloescht_am IS NULL AND now() <= coalesce(e.ende, e.beginn + interval '6 hours')
      AND (te.aktiv OR EXISTS (SELECT 1 FROM public.ticket_bestellungen b WHERE b.event_id = e.id)
           OR EXISTS (SELECT 1 FROM public.ticket_papier tp WHERE tp.event_id = e.id))
      AND ((e.schule_id = public.meine_schule_id() AND public.ist_admin_von_schule(e.schule_id))
           OR (f.profil_id IS NOT NULL AND public.darf_kassieren(e.id))));
END;
$function$;

-- Kasse „Reserviert“: Papierticket-Käufe ohne Namen nicht als „–“ auflisten (sie haben ihr Ticket in der Hand).
-- Sonst unverändert (Stand 20261124000010).
CREATE OR REPLACE FUNCTION public.abendkasse_reservierungen(p_event_id uuid)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT public.darf_kassieren(p_event_id) THEN
    RAISE EXCEPTION 'Keine Berechtigung' USING ERRCODE = '42501';
  END IF;
  RETURN (
    SELECT coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'status', x.status, 'anzahl', x.anzahl, 'betrag', x.betrag,
      'ticket_ids', CASE WHEN x.status = 'bezahlt' THEN x.ids END) ORDER BY x.name, x.status DESC, x.id), '[]'::jsonb)
    FROM (SELECT b.id, b.status, coalesce(p.voller_name, b.kaeufer_name, '–') AS name, count(*) AS anzahl, sum(t.preis) AS betrag,
                 jsonb_agg(t.id ORDER BY t.preis, t.id) AS ids
          FROM public.ticket_bestellungen b
          JOIN public.tickets t ON t.bestellung_id = b.id
            AND t.status = CASE b.status WHEN 'reserviert' THEN 'reserviert' ELSE 'gueltig' END
          LEFT JOIN public.profiles p ON p.id = b.kaeufer_id
          WHERE b.event_id = p_event_id AND ((b.status = 'reserviert' AND b.frist > now() AND b.herkunft <> 'shop') OR b.status = 'bezahlt')
            AND NOT (b.herkunft = 'papier' AND b.kaeufer_name IS NULL)
          GROUP BY b.id, b.status, p.voller_name, b.kaeufer_name) x);
END;
$function$;
