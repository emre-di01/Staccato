-- Zahlart einer selbst angenommenen Zahlung nachträglich korrigieren (z. B. vor 2.9.27 als bar erfasst, aber mit Karte bezahlt).
-- Nur Admins der Schule, nur zwischen bar/karte/ueberweisung; Stripe/SumUp bleiben unverändert.
-- Betrag und Zeitpunkt bleiben, die ursprüngliche Zahlart sowie wer wann geändert hat werden festgehalten.

ALTER TABLE public.ticket_zahlungen ADD COLUMN IF NOT EXISTS methode_urspruenglich text;
ALTER TABLE public.ticket_zahlungen ADD COLUMN IF NOT EXISTS methode_geaendert_am timestamptz;
ALTER TABLE public.ticket_zahlungen ADD COLUMN IF NOT EXISTS methode_geaendert_von uuid REFERENCES public.profiles(id) ON DELETE SET NULL;

-- grund: methode | keine_zahlung
CREATE OR REPLACE FUNCTION public.ticket_zahlart_aendern(p_bestellung_id uuid, p_methode text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $function$
DECLARE
  v_event uuid;
  v_z record;
BEGIN
  SELECT event_id INTO v_event FROM public.ticket_bestellungen WHERE id = p_bestellung_id;
  IF auth.uid() IS NULL OR v_event IS NULL OR NOT public.ist_admin_von_bestellung(p_bestellung_id) THEN
    RAISE EXCEPTION 'Keine Berechtigung' USING ERRCODE = '42501';
  END IF;
  IF p_methode IS NULL OR p_methode NOT IN ('bar', 'karte', 'ueberweisung') THEN
    RETURN jsonb_build_object('ok', false, 'grund', 'methode');
  END IF;
  -- Sperrreihenfolge wie überall: zuerst ticket_einstellungen
  PERFORM 1 FROM public.ticket_einstellungen WHERE event_id = v_event FOR UPDATE;
  SELECT * INTO v_z FROM public.ticket_zahlungen WHERE bestellung_id = p_bestellung_id ORDER BY zeitpunkt LIMIT 1 FOR UPDATE;
  IF v_z.id IS NULL OR v_z.methode NOT IN ('bar', 'karte', 'ueberweisung') THEN
    RETURN jsonb_build_object('ok', false, 'grund', 'keine_zahlung');
  END IF;
  IF v_z.methode = p_methode THEN
    RETURN jsonb_build_object('ok', true, 'methode', p_methode);
  END IF;
  UPDATE public.ticket_zahlungen
     SET methode = p_methode,
         methode_urspruenglich = coalesce(methode_urspruenglich, methode),
         methode_geaendert_am = now(),
         methode_geaendert_von = auth.uid()
   WHERE id = v_z.id;
  RETURN jsonb_build_object('ok', true, 'methode', p_methode);
END;
$function$;
