#!/bin/sh
# Certyfikat HTTPS dla sieci firmowej, działający na sam adres IP (bez DNS-a).
#   certyfikat.sh <katalog> <adres[,adres…]>     np. /etc/nginx/certy 192.168.1.50
#
# Tworzy własny certyfikat główny (ca.crt — do zainstalowania na komputerach) i wystawia nim
# certyfikat serwera. Klucz prywatny certyfikatu głównego jest od razu kasowany: nawet po
# włamaniu na serwer nikt nie wystawi nim certyfikatu dla obcej strony, a komputery ufają
# wyłącznie temu jednemu certyfikatowi. Ceną jest ponowna instalacja ca.crt przy zmianie
# adresu albo odnowieniu (co ok. 2 lata).
set -eu

KATALOG=${1:?Podaj katalog}
ADRESY=$(printf '%s' "${2:?Podaj adres IP}" | tr -d ' ')
DNI=825

SAN=""
for ADRES in $(printf '%s' "$ADRESY" | tr ',' ' '); do
  if printf '%s' "$ADRES" | grep -Eq '^[0-9]{1,3}(\.[0-9]{1,3}){3}$'; then
    SAN="${SAN:+$SAN,}IP:$ADRES"
  elif printf '%s' "$ADRES" | grep -Eq '^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$'; then
    SAN="${SAN:+$SAN,}DNS:$ADRES"
  else
    echo "[https] Nieprawidłowy adres: $ADRES" >&2
    exit 1
  fi
done

umask 077
mkdir -p "$KATALOG"

pokaz() {
  echo "[https] Certyfikat dla: $ADRESY, ważny do: $(openssl x509 -noout -enddate -in "$KATALOG/serwer.crt" | cut -d= -f2)"
  echo "[https] Odcisk ca.crt: $(openssl x509 -noout -fingerprint -sha256 -in "$KATALOG/ca.crt" | cut -d= -f2)"
}

if [ -f "$KATALOG/serwer.crt" ] && [ -f "$KATALOG/serwer.key" ] && [ -f "$KATALOG/ca.crt" ] \
  && [ "$(cat "$KATALOG/adresy" 2>/dev/null)" = "$ADRESY" ] \
  && openssl x509 -checkend $((30 * 86400)) -noout -in "$KATALOG/serwer.crt" >/dev/null; then
  pokaz
  exit 0
fi

echo "[https] Tworzę nowy certyfikat — ca.crt trzeba (ponownie) zainstalować na komputerach."
ROBOCZY=$(mktemp -d)
trap 'rm -rf "$ROBOCZY"' EXIT

openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -sha256 -days $((DNI + 1)) \
  -keyout "$ROBOCZY/ca.key" -out "$ROBOCZY/ca.crt" \
  -subj "/O=Ewidencja sprzetu/CN=Ewidencja sprzetu - certyfikat lokalny" \
  -addext "basicConstraints=critical,CA:TRUE,pathlen:0" \
  -addext "keyUsage=critical,keyCertSign,cRLSign" 2>/dev/null

openssl req -new -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes \
  -keyout "$ROBOCZY/serwer.key" -out "$ROBOCZY/serwer.csr" -subj "/O=Ewidencja sprzetu" 2>/dev/null

cat > "$ROBOCZY/rozszerzenia" <<ROZ
basicConstraints=critical,CA:FALSE
keyUsage=critical,digitalSignature
extendedKeyUsage=serverAuth
subjectAltName=$SAN
ROZ

openssl x509 -req -sha256 -days "$DNI" -in "$ROBOCZY/serwer.csr" \
  -CA "$ROBOCZY/ca.crt" -CAkey "$ROBOCZY/ca.key" -CAcreateserial \
  -extfile "$ROBOCZY/rozszerzenia" -out "$ROBOCZY/serwer.crt" 2>/dev/null

install -m 600 "$ROBOCZY/serwer.key" "$KATALOG/serwer.key"
install -m 644 "$ROBOCZY/serwer.crt" "$KATALOG/serwer.crt"
install -m 644 "$ROBOCZY/ca.crt" "$KATALOG/ca.crt"
printf '%s' "$ADRESY" > "$KATALOG/adresy"
chmod 755 "$KATALOG"
pokaz
