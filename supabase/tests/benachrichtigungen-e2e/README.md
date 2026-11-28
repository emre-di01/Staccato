# Gesamttest Benachrichtigungen

`send-email`, `send-push` und `stunden-erinnerung` in der echten Edge-Laufzeit gegen die Wegwerf-Umgebung aus `shop-e2e`
(Mailfänger, nachgebauter Push-Dienst mit Wegwerf-Zertifikat). Keine Verbindung zu Prod, dev oder einem echten Mail-/Push-Dienst.

Die Functions im Arbeitsordner sind Prod. Änderungen in einer Kopie testen: `FN=/pfad/zur/kopie`.

    Z=$(mktemp -d); supabase/tests/benachrichtigungen-e2e/zert.sh $Z
    EDGE_ENV="$(python3 -I supabase/tests/benachrichtigungen-e2e/vapid.py) -v $Z/ca.pem:/etc/ssl/certs/ca-certificates.crt:ro -e DENO_TLS_CA_STORE=system" \
      FN=$PWD/supabase/functions supabase/tests/shop-e2e/up.sh
    docker run -d --name t-push --network ticket-e2e -p 127.0.0.1:18090:8080 -v $Z:/z:ro -v $PWD/supabase/tests/benachrichtigungen-e2e/push.py:/p.py:ro python:3-alpine python -u /p.py
    python3 -I supabase/tests/benachrichtigungen-e2e/test.py
    docker rm -f t-edge t-gw t-rest t-mail t-push staccato_ticket_test; docker network rm ticket-e2e; rm -rf $Z

`web-push` ruft Push-Adressen immer über HTTPS auf, darum braucht der nachgebaute Dienst ein Zertifikat; `DENO_CERT` wirkt
in der Edge-Laufzeit nicht, die Test-CA wird stattdessen als System-Zertifikatsliste eingehängt.
