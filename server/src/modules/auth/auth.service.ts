import type { AppUser } from '@prisma/client';
import type { AppUserRole } from 'shared';
import { prisma } from '../../db/prisma';
import { AppError } from '../../middleware/errorHandler';
import { podpiszTokenLogowania, signToken } from '../../utils/jwt';
import { hashPassword, verifyPassword } from '../../utils/password';
import {
  adresOtpauth,
  kodQrSvg,
  noweKodyZapasowe,
  nowySekret,
  odszyfrujSekret,
  skrotKoduZapasowego,
  zaszyfrujSekret,
  znajdzKrok,
} from '../../utils/totp';

export interface AuthenticatedUserDto {
  id: number;
  imie: string;
  nazwisko: string;
  login: string;
  rola: AppUserRole;
  /** Czy konto ma włączone logowanie dwuskładnikowe. */
  ma2fa: boolean;
}

function toDto(user: AppUser): AuthenticatedUserDto {
  return {
    id: user.id,
    imie: user.imie,
    nazwisko: user.nazwisko,
    login: user.login,
    rola: user.rola as AppUserRole,
    ma2fa: user.totpWlaczonoAt !== null,
  };
}

function sesja(user: AppUser) {
  const token = signToken({ sub: user.id, login: user.login, rola: user.rola as AppUserRole });
  return { token, user: toDto(user) };
}

// Porównanie z atrapą przy nieistniejącym koncie: czas odpowiedzi nie zdradza, czy login istnieje.
let atrapaHasla: Promise<string> | null = null;

export type WynikLogowania =
  | { wymaga2fa: false; token: string; user: AuthenticatedUserDto }
  | { wymaga2fa: true; tokenLogowania: string };

export async function login(loginValue: string, haslo: string): Promise<WynikLogowania> {
  const user = await prisma.appUser.findUnique({ where: { login: loginValue } });
  atrapaHasla ??= hashPassword('atrapa-do-porownania');
  const passwordOk = await verifyPassword(haslo, user?.hasloHash ?? (await atrapaHasla));

  // Celowo ten sam komunikat dla "brak konta" i "złe hasło" — nie ujawniamy,
  // czy dany login istnieje w systemie.
  if (!user || !user.aktywny || !passwordOk) {
    throw new AppError(401, 'Nieprawidłowy login lub hasło');
  }

  if (user.totpWlaczonoAt) {
    return { wymaga2fa: true, tokenLogowania: podpiszTokenLogowania(user.id) };
  }
  return { wymaga2fa: false, ...sesja(user) };
}

/**
 * Sprawdza kod z aplikacji albo kod zapasowy i od razu go zużywa. Zapis warunkowy
 * (updateMany), żeby dwa równoległe żądania nie wykorzystały tego samego kodu.
 */
async function zuzyjKod(user: AppUser, kod: string): Promise<boolean> {
  const sekret = user.totpSekret ? odszyfrujSekret(user.totpSekret) : null;
  if (!sekret) {
    throw new AppError(
      500,
      'Nie można odczytać sekretu 2FA (czy zmieniono JWT_SECRET?). Użyj skryptu wylacz2fa — patrz README.',
    );
  }
  const wpisany = kod.trim();
  if (/^\d{6}$/.test(wpisany)) {
    const krok = znajdzKrok(sekret, wpisany);
    if (krok === null) return false;
    const { count } = await prisma.appUser.updateMany({
      where: { id: user.id, OR: [{ totpOstatniKrok: null }, { totpOstatniKrok: { lt: krok } }] },
      data: { totpOstatniKrok: krok },
    });
    return count === 1;
  }

  const skroty: string[] = JSON.parse(user.totpKodyZapasowe ?? '[]');
  const skrot = skrotKoduZapasowego(wpisany);
  if (!skroty.includes(skrot)) return false;
  const { count } = await prisma.appUser.updateMany({
    where: { id: user.id, totpKodyZapasowe: user.totpKodyZapasowe },
    data: { totpKodyZapasowe: JSON.stringify(skroty.filter((s) => s !== skrot)) },
  });
  return count === 1;
}

export async function login2fa(userId: number, kod: string) {
  const user = await prisma.appUser.findUnique({ where: { id: userId } });
  if (!user || !user.aktywny || !user.totpWlaczonoAt) {
    throw new AppError(401, 'Logowanie wygasło — wpisz hasło ponownie');
  }
  if (!(await zuzyjKod(user, kod))) {
    throw new AppError(401, 'Nieprawidłowy kod');
  }
  return sesja(user);
}

export async function getById(id: number): Promise<AuthenticatedUserDto> {
  const user = await prisma.appUser.findUnique({ where: { id } });
  if (!user || !user.aktywny) {
    throw new AppError(401, 'Sesja nieważna — zaloguj się ponownie');
  }
  return toDto(user);
}

async function kontoZHaslem(userId: number, haslo: string, komunikat: string): Promise<AppUser> {
  const user = await prisma.appUser.findUnique({ where: { id: userId } });
  if (!user) {
    throw new AppError(404, 'Nie znaleziono konta');
  }
  if (!(await verifyPassword(haslo, user.hasloHash))) {
    throw new AppError(400, komunikat);
  }
  return user;
}

export async function changeOwnPassword(userId: number, obecneHaslo: string, noweHaslo: string): Promise<void> {
  await kontoZHaslem(userId, obecneHaslo, 'Obecne hasło jest nieprawidłowe');
  const hasloHash = await hashPassword(noweHaslo);
  await prisma.appUser.update({ where: { id: userId }, data: { hasloHash } });
}

export async function stan2fa(userId: number) {
  const user = await prisma.appUser.findUnique({ where: { id: userId } });
  if (!user) throw new AppError(404, 'Nie znaleziono konta');
  const kody: string[] = JSON.parse(user.totpKodyZapasowe ?? '[]');
  return { wlaczone: user.totpWlaczonoAt !== null, wlaczonoAt: user.totpWlaczonoAt, kodyZapasowe: kody.length };
}

/** Wymaga hasła: przejęta sesja nie może podpiąć 2FA napastnika i odciąć właściciela od konta. */
export async function rozpocznij2fa(userId: number, haslo: string) {
  const user = await kontoZHaslem(userId, haslo, 'Nieprawidłowe hasło');
  if (user.totpWlaczonoAt) throw new AppError(409, 'Logowanie dwuskładnikowe jest już włączone');
  const sekret = nowySekret();
  await prisma.appUser.update({
    where: { id: userId },
    data: { totpSekret: zaszyfrujSekret(sekret), totpOstatniKrok: null, totpKodyZapasowe: null },
  });
  return { sekret, qrSvg: kodQrSvg(adresOtpauth(sekret, user.login)) };
}

/** Włącza 2FA po pierwszym poprawnym kodzie. Kody zapasowe są pokazywane tylko ten jeden raz. */
export async function potwierdz2fa(userId: number, kod: string) {
  const user = await prisma.appUser.findUnique({ where: { id: userId } });
  if (!user || !user.totpSekret) throw new AppError(400, 'Najpierw rozpocznij konfigurację');
  if (user.totpWlaczonoAt) throw new AppError(409, 'Logowanie dwuskładnikowe jest już włączone');
  if (!(await zuzyjKod(user, kod))) throw new AppError(400, 'Nieprawidłowy kod — sprawdź go w aplikacji');
  const kodyZapasowe = noweKodyZapasowe();
  await prisma.appUser.update({
    where: { id: userId },
    data: { totpWlaczonoAt: new Date(), totpKodyZapasowe: JSON.stringify(kodyZapasowe.map(skrotKoduZapasowego)) },
  });
  return { kodyZapasowe };
}

const BEZ_2FA = { totpSekret: null, totpWlaczonoAt: null, totpOstatniKrok: null, totpKodyZapasowe: null };

export async function wylacz2fa(userId: number, haslo: string, kod: string): Promise<void> {
  const user = await kontoZHaslem(userId, haslo, 'Nieprawidłowe hasło');
  if (!user.totpWlaczonoAt) throw new AppError(409, 'Logowanie dwuskładnikowe nie jest włączone');
  if (!(await zuzyjKod(user, kod))) throw new AppError(400, 'Nieprawidłowy kod');
  await prisma.appUser.update({ where: { id: userId }, data: BEZ_2FA });
}

/** Reset przez innego admina albo skrypt awaryjny (zgubiony telefon i kody zapasowe). */
export async function resetuj2fa(userId: number): Promise<void> {
  await prisma.appUser.update({ where: { id: userId }, data: BEZ_2FA });
}
