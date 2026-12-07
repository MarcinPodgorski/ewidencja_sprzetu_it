#!/bin/sh
# Włącza HTTPS, gdy ustawiono HTTPS_ADRES (docker-compose.https.yml). Bez tej zmiennej nic nie
# robi i nginx działa wyłącznie po HTTP.
set -eu
[ -n "${HTTPS_ADRES:-}" ] || exit 0

/usr/local/bin/certyfikat.sh /etc/nginx/certy "$HTTPS_ADRES"

cat > /etc/nginx/conf.d/https.conf <<'KONF'
server {
    listen 443 ssl;
    http2 on;
    server_name _;
    server_tokens off;

    ssl_certificate /etc/nginx/certy/serwer.crt;
    ssl_certificate_key /etc/nginx/certy/serwer.key;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_session_cache shared:SSL:5m;

    include /etc/nginx/sprzet-wspolne.conf;
}
KONF

# Certyfikat główny do zainstalowania na komputerach (tylko publiczna część).
cat > /etc/nginx/sprzet.d/ca.conf <<'KONF'
location = /sprzet-ca.crt {
    alias /etc/nginx/certy/ca.crt;
    default_type application/x-x509-ca-cert;
    add_header Content-Disposition 'attachment; filename="sprzet-ca.crt"';
}
KONF
