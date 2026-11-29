-- Geteilte Testkonten (z. B. Schülerkonto der fiktiven Demo-Schule für den geschlossenen Test bei Google Play):
-- Viele fremde Personen melden sich mit denselben Zugangsdaten an. Damit niemand die anderen aussperrt oder
-- persönliche Daten für alle sichtbar hinterlegt, sind für diese Konten gesperrt:
--   Passwort/E-Mail ändern, Konto löschen, Name/Kontaktdaten/Foto ändern, Bankdaten eintragen.
-- Einstellungen (Sprache, Design, Benachrichtigungen, Schulwechsel) bleiben möglich.
-- Tabelle ohne Policies: nur über SQL (Demo-Skript) pflegbar.

CREATE TABLE IF NOT EXISTS public.geteilte_konten (
  user_id   uuid PRIMARY KEY,
  notiz     text,
  angelegt  timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.geteilte_konten ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.ist_geteiltes_konto(p_user uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.geteilte_konten WHERE user_id = p_user) $$;

-- auth.users: Passwort, E-Mail und Löschen sperren. Anmelden (last_sign_in_at usw.) bleibt unberührt.
CREATE OR REPLACE FUNCTION public.geteiltes_konto_auth_schutz()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.ist_geteiltes_konto(OLD.id) THEN
    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  END IF;
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Geteiltes Testkonto kann nicht gelöscht werden' USING ERRCODE = '42501';
  END IF;
  IF NEW.encrypted_password IS DISTINCT FROM OLD.encrypted_password
     OR NEW.email IS DISTINCT FROM OLD.email
     OR COALESCE(NEW.email_change, '') <> COALESCE(OLD.email_change, '') THEN
    RAISE EXCEPTION 'Geteiltes Testkonto: Passwort und E-Mail sind gesperrt' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS geteiltes_konto_auth_schutz ON auth.users;
CREATE TRIGGER geteiltes_konto_auth_schutz BEFORE UPDATE OR DELETE ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.geteiltes_konto_auth_schutz();

-- profiles: persönliche Angaben sperren (nur wenn das Konto selbst ändert; Admins/Skripte dürfen)
CREATE OR REPLACE FUNCTION public.geteiltes_konto_profil_schutz()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS DISTINCT FROM OLD.id OR NOT public.ist_geteiltes_konto(OLD.id) THEN
    RETURN NEW;
  END IF;
  IF NEW.voller_name IS DISTINCT FROM OLD.voller_name
     OR NEW.telefon IS DISTINCT FROM OLD.telefon
     OR NEW.adresse IS DISTINCT FROM OLD.adresse
     OR NEW.geburtsdatum IS DISTINCT FROM OLD.geburtsdatum
     OR NEW.avatar_url IS DISTINCT FROM OLD.avatar_url
     OR NEW.erziehungsberechtigter_name IS DISTINCT FROM OLD.erziehungsberechtigter_name
     OR NEW.erziehungsberechtigter_telefon IS DISTINCT FROM OLD.erziehungsberechtigter_telefon
     OR NEW.erziehungsberechtigter_email IS DISTINCT FROM OLD.erziehungsberechtigter_email THEN
    RAISE EXCEPTION 'Geteiltes Testkonto: persönliche Angaben sind gesperrt' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS geteiltes_konto_profil_schutz ON public.profiles;
CREATE TRIGGER geteiltes_konto_profil_schutz BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.geteiltes_konto_profil_schutz();

-- Bankdaten: geteilte Konten tragen nichts ein (wäre für alle Tester sichtbar)
CREATE OR REPLACE FUNCTION public.geteiltes_konto_bank_schutz()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF public.ist_geteiltes_konto(NEW.profil_id) AND auth.uid() = NEW.profil_id THEN
    RAISE EXCEPTION 'Geteiltes Testkonto: keine Bankdaten' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS geteiltes_konto_bank_schutz ON public.profil_bankdaten;
CREATE TRIGGER geteiltes_konto_bank_schutz BEFORE INSERT OR UPDATE ON public.profil_bankdaten
  FOR EACH ROW EXECUTE FUNCTION public.geteiltes_konto_bank_schutz();
