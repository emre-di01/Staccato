-- ticket_bestellung_melden: send-push verlangt vor dem Aufruf ein JWT (verify_jwt), der Trigger hat keins → auf Prod
-- kam nichts an. Die Meldung läuft jetzt über stunden-erinnerung (verify_jwt = false, prüft x-internal-secret selbst)
-- als interner Auftrag 'ticket_admin'.
CREATE OR REPLACE FUNCTION public.ticket_bestellung_melden()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ereignis text;
BEGIN
  IF TG_OP = 'INSERT' AND NEW.herkunft = 'mitglied' AND NEW.status IN ('reserviert', 'bezahlt') THEN
    v_ereignis := NEW.status;
  ELSIF TG_OP = 'UPDATE' AND NEW.herkunft = 'shop' AND NEW.status = 'bezahlt' AND OLD.status IS DISTINCT FROM 'bezahlt' THEN
    v_ereignis := 'online';
  END IF;
  IF v_ereignis IS NULL THEN
    RETURN NULL;
  END IF;

  BEGIN
    PERFORM net.http_post(
      url     := b.decrypted_secret || '/functions/v1/stunden-erinnerung',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-internal-secret', s.decrypted_secret),
      body    := jsonb_build_object('aufgabe', 'ticket_admin', 'bestellung_id', NEW.id, 'ereignis', v_ereignis),
      timeout_milliseconds := 10000
    )
    FROM vault.decrypted_secrets b, vault.decrypted_secrets s
    WHERE b.name = 'functions_basis' AND s.name = 'internal_secret';
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'ticket_bestellung_melden: %', SQLERRM;
  END;
  RETURN NULL;
END;
$$;
