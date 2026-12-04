-- Namen (und Foto) von Personen, mit denen man zu tun hat, ohne den Rest des Profils freizugeben.
-- "profiles: lesen" lässt Schüler/Eltern nur das eigene Profil lesen. Darum fehlten bisher
-- Absender von Nachrichten („–“) und Lehrkräfte der eigenen Kurse.
-- Geliefert wird nur id, voller_name, avatar_url, und nur für:
--   - sich selbst
--   - Absender von Nachrichten, die man lesen darf (gleiche Regeln wie "nach: lesen")
--   - Empfänger eigener Nachrichten
--   - Lehrkräfte von Kursen der aktiven Schule, in denen man selbst oder das eigene Kind Schüler ist
CREATE OR REPLACE FUNCTION public.personen_namen(p_ids uuid[])
 RETURNS TABLE(id uuid, voller_name text, avatar_url text)
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path = public
AS $function$
  SELECT p.id, p.voller_name, p.avatar_url
  FROM public.profiles p
  WHERE auth.uid() IS NOT NULL
    AND p.id = ANY (p_ids)
    AND (
      p.id = auth.uid()
      OR EXISTS (
        SELECT 1 FROM public.nachrichten n
        WHERE n.gesendet_von = p.id
          AND (
            n.empfaenger_id = auth.uid()
            OR (n.typ = 'broadcast'::public.nachricht_typ AND n.schule_id = public.meine_schule())
            OR (n.typ = 'kurs'::public.nachricht_typ AND n.kurs_id IN (
              SELECT us.unterricht_id
              FROM public.unterricht_schueler us
              JOIN public.unterricht u ON u.id = us.unterricht_id
              WHERE us.schueler_id = auth.uid() AND u.schule_id = public.meine_schule_id()
              UNION
              SELECT ul.unterricht_id
              FROM public.unterricht_lehrer ul
              JOIN public.unterricht u ON u.id = ul.unterricht_id
              WHERE ul.lehrer_id = auth.uid() AND u.schule_id = public.meine_schule_id()
            ))
          )
      )
      OR EXISTS (
        SELECT 1 FROM public.nachrichten n
        WHERE n.gesendet_von = auth.uid() AND n.empfaenger_id = p.id
      )
      OR EXISTS (
        SELECT 1
        FROM public.unterricht_lehrer ul
        JOIN public.unterricht u ON u.id = ul.unterricht_id
        JOIN public.unterricht_schueler us ON us.unterricht_id = u.id
        WHERE ul.lehrer_id = p.id
          AND u.schule_id = public.meine_schule_id()
          AND (
            us.schueler_id = auth.uid()
            OR us.schueler_id IN (SELECT es.schueler_id FROM public.eltern_schueler es WHERE es.eltern_id = auth.uid())
          )
      )
    );
$function$;
