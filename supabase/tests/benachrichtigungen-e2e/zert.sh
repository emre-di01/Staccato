#!/bin/bash
# Wegwerf-CA + Zertifikat für den nachgebauten Push-Dienst (t-push); nur für den Test
D=${1:?Zielordner}; mkdir -p "$D"; cd "$D"
openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -keyout ca.key -out ca.pem -days 2 -subj /CN=test-ca -addext basicConstraints=critical,CA:TRUE -addext keyUsage=critical,keyCertSign 2>/dev/null
openssl req -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -keyout push.key -out push.csr -subj /CN=t-push 2>/dev/null
printf 'subjectAltName=DNS:t-push\nbasicConstraints=CA:FALSE\nextendedKeyUsage=serverAuth\n' > ext.cnf
openssl x509 -req -in push.csr -CA ca.pem -CAkey ca.key -CAcreateserial -out push.pem -days 2 -extfile ext.cnf 2>/dev/null
chmod 644 *.pem *.key
