/**
 * Limit nieudanych prób (hasło, kod 2FA). W pamięci procesu: aplikacja działa w jednej
 * instancji, a restart serwera co najwyżej skraca blokadę. Liczniki są na parę login+IP,
 * nie na sam login — inaczej ktokolwiek w sieci mógłby celowo zablokować konto admina.
 */
const OKNO_MS = 15 * 60 * 1000;
const MAKS_WPISOW = 10_000;

export const MAKS_PROB_KONTA = 5;
export const MAKS_PROB_IP = 30;

export interface Limit {
  klucz: string;
  maks: number;
}

const wpisy = new Map<string, { proby: number; wygasa: number }>();

function aktualny(klucz: string, teraz: number) {
  const wpis = wpisy.get(klucz);
  if (wpis && wpis.wygasa <= teraz) {
    wpisy.delete(klucz);
    return undefined;
  }
  return wpis;
}

/** Ile sekund trzeba jeszcze poczekać (null = można próbować). */
export function sekundyBlokady(limity: Limit[], teraz = Date.now()): number | null {
  let wynik: number | null = null;
  for (const { klucz, maks } of limity) {
    const wpis = aktualny(klucz, teraz);
    if (wpis && wpis.proby >= maks) {
      wynik = Math.max(wynik ?? 0, Math.ceil((wpis.wygasa - teraz) / 1000));
    }
  }
  return wynik;
}

export function zapiszPorazke(limity: Limit[], teraz = Date.now()): void {
  for (const { klucz } of limity) {
    const wpis = aktualny(klucz, teraz);
    if (wpis) wpis.proby += 1;
    else wpisy.set(klucz, { proby: 1, wygasa: teraz + OKNO_MS });
  }
  if (wpisy.size > MAKS_WPISOW) {
    for (const [klucz, wpis] of wpisy) if (wpis.wygasa <= teraz) wpisy.delete(klucz);
    // Map zachowuje kolejność dodawania — przy zalewie odpadają najstarsze wpisy.
    for (const klucz of wpisy.keys()) {
      if (wpisy.size <= MAKS_WPISOW) break;
      wpisy.delete(klucz);
    }
  }
}

export function wyczyscLimit(klucz: string): void {
  wpisy.delete(klucz);
}
