# nginx z konfiguracją reverse proxy dla aplikacji (docker-compose.yml, usługa „nginx”).
# Konfiguracja jest wbudowana w obraz, a nie montowana z dysku: po `git pull` zmieniony plik
# przebuduje obraz i `docker compose up -d --build` od razu go wczyta (zamontowanego pliku
# compose nie przeładowuje).
FROM nginx:stable-alpine
# openssl: certyfikat dla opcjonalnego HTTPS (docker-compose.https.yml).
RUN apk add --no-cache openssl && mkdir -p /etc/nginx/sprzet.d
COPY sprzet-it.conf /etc/nginx/conf.d/default.conf
COPY sprzet-wspolne.conf /etc/nginx/sprzet-wspolne.conf
COPY --chmod=755 certyfikat.sh /usr/local/bin/certyfikat.sh
# Skrypty z /docker-entrypoint.d obraz nginx uruchamia przed startem serwera.
COPY --chmod=755 40-https.sh /docker-entrypoint.d/40-https.sh
