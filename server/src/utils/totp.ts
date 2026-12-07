import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'crypto';
import qrcode from 'qrcode-generator';
import { kluczPochodny } from './jwt';

/** TOTP (RFC 6238, SHA-1, 6 cyfr, 30 s) — format obsługiwany przez Microsoft/Google Authenticator. */
const OKRES_S = 30;
const WYDAWCA = 'Ewidencja sprzetu';
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
/** Kody zapasowe przepisuje się ręcznie — bez znaków łatwych do pomylenia (0/o, 1/l/i). */
const ZNAKI_ZAPASOWE = 'abcdefghjkmnpqrstuvwxyz23456789';

function doBase32(bajty: Buffer): string {
  let bity = 0;
  let bufor = 0;
  let wynik = '';
  for (const bajt of bajty) {
    bufor = (bufor << 8) | bajt;
    bity += 8;
    while (bity >= 5) {
      wynik += BASE32[(bufor >>> (bity - 5)) & 31];
      bity -= 5;
    }
    bufor &= (1 << bity) - 1;
  }
  return bity > 0 ? wynik + BASE32[(bufor << (5 - bity)) & 31] : wynik;
}

function zBase32(tekst: string): Buffer {
  let bity = 0;
  let bufor = 0;
  const wynik: number[] = [];
  for (const znak of tekst) {
    bufor = (bufor << 5) | BASE32.indexOf(znak);
    bity += 5;
    if (bity >= 8) {
      wynik.push((bufor >>> (bity - 8)) & 255);
      bity -= 8;
      bufor &= (1 << bity) - 1;
    }
  }
  return Buffer.from(wynik);
}

export function nowySekret(): string {
  return doBase32(randomBytes(20));
}

export function kodDlaKroku(sekret: string, krok: number, cyfry = 6): string {
  const licznik = Buffer.alloc(8);
  licznik.writeBigUInt64BE(BigInt(krok));
  const hmac = createHmac('sha1', zBase32(sekret)).update(licznik).digest();
  const przesuniecie = hmac[hmac.length - 1] & 15;
  const liczba = hmac.readUInt32BE(przesuniecie) & 0x7fffffff;
  return String(liczba % 10 ** cyfry).padStart(cyfry, '0');
}

export function aktualnyKrok(teraz = Date.now()): number {
  return Math.floor(teraz / 1000 / OKRES_S);
}

/** Krok pasujący do kodu (± 30 s na rozjechane zegary) albo null. */
export function znajdzKrok(sekret: string, kod: string, teraz = Date.now()): number | null {
  const wpisany = Buffer.from(kod);
  const krok = aktualnyKrok(teraz);
  let znaleziony: number | null = null;
  for (const k of [krok - 1, krok, krok + 1]) {
    const wzorzec = Buffer.from(kodDlaKroku(sekret, k));
    if (wzorzec.length === wpisany.length && timingSafeEqual(wzorzec, wpisany)) znaleziony = k;
  }
  return znaleziony;
}

export function adresOtpauth(sekret: string, login: string): string {
  const etykieta = encodeURIComponent(`${WYDAWCA}:${login}`);
  return `otpauth://totp/${etykieta}?secret=${sekret}&issuer=${encodeURIComponent(WYDAWCA)}&algorithm=SHA1&digits=6&period=${OKRES_S}`;
}

export function kodQrSvg(tresc: string): string {
  const kod = qrcode(0, 'M');
  kod.addData(tresc);
  kod.make();
  return kod.createSvgTag({ cellSize: 4, margin: 16, scalable: true });
}

/** Sekret w bazie (i kopiach zapasowych) jest zaszyfrowany kluczem z JWT_SECRET. */
export function zaszyfrujSekret(sekret: string): string {
  const iv = randomBytes(12);
  const szyfr = createCipheriv('aes-256-gcm', kluczPochodny('totp'), iv);
  const dane = Buffer.concat([szyfr.update(sekret, 'utf8'), szyfr.final()]);
  return ['v1', iv.toString('base64url'), szyfr.getAuthTag().toString('base64url'), dane.toString('base64url')].join('.');
}

/** Null, gdy nie da się odszyfrować (np. zmieniono JWT_SECRET). */
export function odszyfrujSekret(zapisany: string): string | null {
  const [wersja, iv, tag, dane] = zapisany.split('.');
  if (wersja !== 'v1' || !iv || !tag || !dane) return null;
  try {
    const szyfr = createDecipheriv('aes-256-gcm', kluczPochodny('totp'), Buffer.from(iv, 'base64url'));
    szyfr.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([szyfr.update(Buffer.from(dane, 'base64url')), szyfr.final()]).toString('utf8');
  } catch {
    return null;
  }
}

export function noweKodyZapasowe(ile = 8): string[] {
  const fragment = () => Array.from({ length: 5 }, () => ZNAKI_ZAPASOWE[randomInt(ZNAKI_ZAPASOWE.length)]).join('');
  return Array.from({ length: ile }, () => `${fragment()}-${fragment()}`);
}

export function skrotKoduZapasowego(kod: string): string {
  return createHash('sha256').update(kod.toLowerCase().replace(/[^a-z0-9]/g, '')).digest('hex');
}
