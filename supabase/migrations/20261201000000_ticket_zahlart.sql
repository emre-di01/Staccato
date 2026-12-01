-- Reservierungen und Abendkasse: außer bar auch mit Karte (EC-Terminal) oder online/Überweisung annehmen.
-- 'karte' und 'ueberweisung' laufen an Staccato vorbei (wie bar): keine externe_id, Erstattungen werden nur erfasst.
-- 'stripe'/'sumup' bleiben die Zahlungen aus dem Ticketshop.
-- Die Funktionen bekommen p_methode DEFAULT 'bar', damit ältere App-Versionen weiter funktionieren.
-- Sonst unverändert (Stand 20261124000010 bzw. 20261124000007 bzw. 20261125000000).

ALTER TABLE public.ticket_zahlungen DROP CONSTRAINT IF EXISTS ticket_zahlungen_methode_check;
ALTER TABLE public.ticket_zahlungen ADD CONSTRAINT ticket_zahlungen_methode_check
  CHECK (methode IN ('bar', 'karte', 'ueberweisung', 'stripe', 'sumup'));
ALTER TABLE public.ticket_zahlungen DROP CONSTRAINT IF EXISTS ticket_zahlung_extern;
ALTER TABLE public.ticket_zahlungen ADD CONSTRAINT ticket_zahlung_extern
  CHECK (methode IN ('bar', 'karte', 'ueberweisung') OR externe_id IS NOT NULL);

-- Nur Zahlungen über einen Anbieter werden über den Anbieter erstattet
CREATE OR REPLACE FUNCTION public.ticket_erstattung_pruefen()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.externe_id IS NULL AND EXISTS (SELECT 1 FROM public.ticket_zahlungen z WHERE z.id = NEW.zahlung_id AND z.methode IN ('stripe', 'sumup')) THEN
    RAISE EXCEPTION 'ticket_erstattung_online' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$function$;

-- Alte Signaturen entfernen, sonst wären Aufrufe mit zwei Argumenten mehrdeutig
DROP FUNCTION IF EXISTS public.ticket_zahlung_bestaetigen(uuid, numeric);
DROP FUNCTION IF EXISTS public.abendkasse_kassieren(uuid, numeric);
DROP FUNCTION IF EXISTS public.abendkasse_verkaufen(uuid, integer, numeric, uuid);

-- grund: nicht_offen | verfallen | betrag | methode
CREATE OR REPLACE FUNCTION public.ticket_zahlung_bestaetigen(p_bestellung_id uuid, p_betrag numeric, p_methode text DEFAULT 'bar')
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $function$
DECLARE
  v_event uuid;
  v_b record;
  v_summe numeric(10,2);
BEGIN
  SELECT event_id INTO v_event FROM public.ticket_bestellungen WHERE id = p_bestellung_id;
  IF auth.uid() IS NULL OR v_event IS NULL OR NOT public.darf_kassieren(v_event) THEN
    RAISE EXCEPTION 'Keine Berechtigung' USING ERRCODE = '42501';
  END IF;
  IF p_methode IS NULL OR p_methode NOT IN ('bar', 'karte', 'ueberweisung') THEN
    RETURN jsonb_build_object('ok', false, 'grund', 'methode');
  END IF;
  PERFORM 1 FROM public.ticket_einstellungen WHERE event_id = v_event FOR UPDATE;
  SELECT * INTO v_b FROM public.ticket_bestellungen WHERE id = p_bestellung_id FOR UPDATE;

  IF v_b.herkunft = 'shop' THEN
    RETURN jsonb_build_object('ok', false, 'grund', 'nicht_offen');
  ELSIF v_b.status = 'verfallen' OR (v_b.status = 'reserviert' AND v_b.frist <= clock_timestamp()) THEN
    RETURN jsonb_build_object('ok', false, 'grund', 'verfallen');
  ELSIF v_b.status <> 'reserviert' THEN
    RETURN jsonb_build_object('ok', false, 'grund', 'nicht_offen');
  END IF;
  SELECT coalesce(sum(preis), 0) INTO v_summe FROM public.tickets WHERE bestellung_id = p_bestellung_id AND status = 'reserviert';
  IF p_betrag IS DISTINCT FROM v_summe THEN
    RETURN jsonb_build_object('ok', false, 'grund', 'betrag');
  END IF;

  INSERT INTO public.ticket_zahlungen (bestellung_id, methode, betrag, angenommen_von)
  VALUES (p_bestellung_id, p_methode, v_summe, auth.uid());
  UPDATE public.tickets SET status = 'gueltig', code = replace(gen_random_uuid()::text, '-', '')
  WHERE bestellung_id = p_bestellung_id AND status = 'reserviert';
  UPDATE public.ticket_bestellungen SET status = 'bezahlt', frist = NULL WHERE id = p_bestellung_id;
  RETURN jsonb_build_object('ok', true);
END;
$function$;

-- Neu verkaufen. grund: geschlossen | anzahl | zu_wenig_frei | betrag | methode
CREATE OR REPLACE FUNCTION public.abendkasse_verkaufen(p_event_id uuid, p_anzahl integer, p_betrag numeric, p_vorgang uuid, p_methode text DEFAULT 'bar')
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $function$
DECLARE
  v_te record;
  v_b record;
  v_belegt integer;
  v_preis numeric(8,2);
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
    IF v_b.event_id <> p_event_id OR v_b.herkunft <> 'abendkasse' OR v_b.erstellt_von IS DISTINCT FROM auth.uid() OR v_b.anzahl IS DISTINCT FROM p_anzahl THEN
      RAISE EXCEPTION 'Vorgang schon vergeben' USING ERRCODE = '22023';
    END IF;
    RETURN jsonb_build_object('ok', true, 'anzahl', v_b.anzahl);
  END IF;

  IF NOT public.abendkasse_offen(p_event_id) THEN RETURN jsonb_build_object('ok', false, 'grund', 'geschlossen'); END IF;
  IF p_anzahl IS NULL OR p_anzahl < 1 OR p_anzahl > 50 THEN RETURN jsonb_build_object('ok', false, 'grund', 'anzahl'); END IF;
  SELECT count(*) INTO v_belegt
  FROM public.tickets t JOIN public.ticket_bestellungen b ON b.id = t.bestellung_id
  WHERE t.event_id = p_event_id AND (t.status IN ('gueltig', 'eingeloest') OR (t.status = 'reserviert' AND b.frist > clock_timestamp()));
  IF v_te.kapazitaet - v_belegt < p_anzahl THEN RETURN jsonb_build_object('ok', false, 'grund', 'zu_wenig_frei'); END IF;
  v_preis := coalesce(v_te.preis_abendkasse, v_te.preis_normal);
  IF p_betrag IS DISTINCT FROM v_preis * p_anzahl THEN RETURN jsonb_build_object('ok', false, 'grund', 'betrag'); END IF;

  INSERT INTO public.ticket_bestellungen (id, schule_id, event_id, herkunft, status, erstellt_von)
  SELECT p_vorgang, e.schule_id, e.id, 'abendkasse', 'bezahlt', auth.uid() FROM public.events e WHERE e.id = p_event_id;
  INSERT INTO public.tickets (bestellung_id, event_id, preis, status, code, eingeloest_am, an_kasse)
  SELECT p_vorgang, p_event_id, v_preis, 'eingeloest', replace(gen_random_uuid()::text, '-', ''), clock_timestamp(), true
  FROM generate_series(1, p_anzahl);
  IF p_betrag > 0 THEN
    INSERT INTO public.ticket_zahlungen (bestellung_id, methode, betrag, angenommen_von) VALUES (p_vorgang, p_methode, p_betrag, auth.uid());
  END IF;
  RETURN jsonb_build_object('ok', true, 'anzahl', p_anzahl);
END;
$function$;

-- Reservierung kassieren; bei offener Abendkasse gleich einlassen.
-- Ergebnis: { ok, anzahl, eingelassen } oder { ok: false, grund: nicht_offen | verfallen | betrag | methode }
CREATE OR REPLACE FUNCTION public.abendkasse_kassieren(p_bestellung_id uuid, p_betrag numeric, p_methode text DEFAULT 'bar')
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $function$
DECLARE
  v_event uuid;
  v_status text;
  v_erg jsonb;
  v_anzahl integer;
BEGIN
  SELECT event_id INTO v_event FROM public.ticket_bestellungen WHERE id = p_bestellung_id;
  IF auth.uid() IS NULL OR v_event IS NULL OR NOT public.darf_kassieren(v_event) THEN
    RAISE EXCEPTION 'Keine Berechtigung' USING ERRCODE = '42501';
  END IF;
  PERFORM 1 FROM public.ticket_einstellungen WHERE event_id = v_event FOR UPDATE;

  -- Gerade eben von mir selbst kassiert (Antwort ging verloren)?
  SELECT status INTO v_status FROM public.ticket_bestellungen WHERE id = p_bestellung_id;
  IF v_status = 'bezahlt' AND EXISTS (SELECT 1 FROM public.ticket_zahlungen z WHERE z.bestellung_id = p_bestellung_id
       AND z.angenommen_von = auth.uid() AND z.betrag = p_betrag AND z.zeitpunkt > clock_timestamp() - interval '2 minutes') THEN
    RETURN jsonb_build_object('ok', true,
      'anzahl', (SELECT count(*) FROM public.tickets WHERE bestellung_id = p_bestellung_id AND status IN ('gueltig', 'eingeloest')),
      'eingelassen', (SELECT coalesce(bool_and(an_kasse), false) FROM public.tickets WHERE bestellung_id = p_bestellung_id AND status IN ('gueltig', 'eingeloest')));
  END IF;

  v_erg := public.ticket_zahlung_bestaetigen(p_bestellung_id, p_betrag, p_methode);
  IF NOT (v_erg->>'ok')::boolean THEN RETURN v_erg; END IF;
  SELECT count(*) INTO v_anzahl FROM public.tickets WHERE bestellung_id = p_bestellung_id AND status = 'gueltig';
  IF public.abendkasse_offen(v_event) THEN
    UPDATE public.tickets SET status = 'eingeloest', eingeloest_am = clock_timestamp(), an_kasse = true
    WHERE bestellung_id = p_bestellung_id AND status = 'gueltig';
    RETURN jsonb_build_object('ok', true, 'anzahl', v_anzahl, 'eingelassen', true);
  END IF;
  RETURN jsonb_build_object('ok', true, 'anzahl', v_anzahl, 'eingelassen', false);
END;
$function$;

-- Kasse: zusätzlich 'kassiert_bar' (was in der Kasse liegen muss)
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
      'kassiert_bar', k.bar
    ) ORDER BY e.beginn), '[]'::jsonb)
    FROM public.events e
    JOIN public.ticket_einstellungen te ON te.event_id = e.id
    JOIN public.schulen s ON s.id = e.schule_id
    LEFT JOIN public.ticket_freigaben f ON f.event_id = e.id AND f.profil_id = auth.uid() AND f.kasse
    CROSS JOIN LATERAL (SELECT coalesce(sum(z.betrag), 0) AS gesamt, coalesce(sum(z.betrag) FILTER (WHERE z.methode = 'bar'), 0) AS bar
      FROM public.ticket_zahlungen z JOIN public.ticket_bestellungen b ON b.id = z.bestellung_id
      WHERE b.event_id = e.id AND z.angenommen_von = auth.uid()) k
    WHERE e.geloescht_am IS NULL AND now() <= coalesce(e.ende, e.beginn + interval '6 hours')
      AND (te.aktiv OR EXISTS (SELECT 1 FROM public.ticket_bestellungen b WHERE b.event_id = e.id))
      AND ((e.schule_id = public.meine_schule_id() AND public.ist_admin_von_schule(e.schule_id))
           OR (f.profil_id IS NOT NULL AND public.darf_kassieren(e.id))));
END;
$function$;
