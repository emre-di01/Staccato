-- Push an die Admins der Schule bei neuen Ticketbestellungen: Reservierung oder Gratis-Tickets eines Mitglieds,
-- bezahlter Online-Kauf im Shop. Abendkasse und Zahlung an der Kasse erledigen Admins/Helfer selbst → keine Meldung.
-- Der Trigger stößt send-push intern an (wie die Stunden-Erinnerung: Adresse und Kennwort aus dem Vault,
-- functions_basis/internal_secret). Fehlt einer der Einträge (z.B. dev), passiert nichts. pg_net sendet erst nach
-- dem Commit; ein Fehler hier darf eine Bestellung nie verhindern.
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
      url     := b.decrypted_secret || '/functions/v1/send-push',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-internal-secret', s.decrypted_secret),
      body    := jsonb_build_object('type', 'ticket_admin', 'bestellung_id', NEW.id, 'ereignis', v_ereignis),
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

DROP TRIGGER IF EXISTS ticket_bestellung_melden ON public.ticket_bestellungen;
CREATE TRIGGER ticket_bestellung_melden
  AFTER INSERT OR UPDATE OF status ON public.ticket_bestellungen
  FOR EACH ROW EXECUTE FUNCTION public.ticket_bestellung_melden();
