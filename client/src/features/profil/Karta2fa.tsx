import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import { api, ApiError } from '../../lib/api';
import { formatujDate } from '../onboarding/utils';
import { kopiujDoSchowka } from '../../lib/schowek';

interface Stan2fa {
  wlaczone: boolean;
  wlaczonoAt: string | null;
  kodyZapasowe: number;
}

type Krok =
  | { nazwa: 'start' }
  | { nazwa: 'skanowanie'; sekret: string; qrSvg: string }
  | { nazwa: 'kody'; kody: string[] };

const KLUCZ = ['auth', '2fa'];

/** Logowanie dwuskładnikowe w profilu: włączenie (QR → kod → kody zapasowe) i wyłączenie. */
export function Karta2fa() {
  const queryClient = useQueryClient();
  const { odswiezUzytkownika } = useAuth();
  const { data: stan } = useQuery({ queryKey: KLUCZ, queryFn: () => api.get<Stan2fa>('/auth/me/2fa') });
  const [krok, setKrok] = useState<Krok>({ nazwa: 'start' });
  const [haslo, setHaslo] = useState('');
  const [kod, setKod] = useState('');
  const [blad, setBlad] = useState<string | null>(null);
  const [zajete, setZajete] = useState(false);
  const [skopiowano, setSkopiowano] = useState(false);

  async function wykonaj(dzialanie: () => Promise<void>) {
    setBlad(null);
    setZajete(true);
    try {
      await dzialanie();
    } catch (err) {
      setBlad(err instanceof ApiError ? err.message : 'Nie udało się wykonać operacji');
      setKod('');
    } finally {
      setZajete(false);
    }
  }

  async function odswiez() {
    await Promise.all([queryClient.invalidateQueries({ queryKey: KLUCZ }), odswiezUzytkownika()]);
  }

  const rozpocznij = (e: FormEvent) => {
    e.preventDefault();
    void wykonaj(async () => {
      const wynik = await api.post<{ sekret: string; qrSvg: string }>('/auth/me/2fa/rozpocznij', { haslo });
      setHaslo('');
      setKrok({ nazwa: 'skanowanie', ...wynik });
    });
  };

  const potwierdz = (e: FormEvent) => {
    e.preventDefault();
    void wykonaj(async () => {
      const { kodyZapasowe } = await api.post<{ kodyZapasowe: string[] }>('/auth/me/2fa/potwierdz', { kod });
      setKod('');
      setKrok({ nazwa: 'kody', kody: kodyZapasowe });
      await odswiez();
    });
  };

  const wylacz = (e: FormEvent) => {
    e.preventDefault();
    void wykonaj(async () => {
      await api.post('/auth/me/2fa/wylacz', { haslo, kod });
      setHaslo('');
      setKod('');
      setKrok({ nazwa: 'start' });
      await odswiez();
    });
  };

  async function kopiujKody(kody: string[]) {
    if (await kopiujDoSchowka(kody.join('\n'))) {
      setSkopiowano(true);
      setTimeout(() => setSkopiowano(false), 2000);
    }
  }

  const komunikat = blad && <p className="field-error mt-0">{blad}</p>;

  return (
    <div className="card">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-gray-100">
          <ShieldCheck className="h-4 w-4 text-indigo-500" />
          Logowanie dwuskładnikowe (2FA)
        </h2>
        {stan && (
          <span
            className={`badge ${
              stan.wlaczone
                ? 'bg-green-50 text-green-700 dark:bg-green-500/10 dark:text-green-400'
                : 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300'
            }`}
          >
            {stan.wlaczone ? 'włączone' : 'wyłączone'}
          </span>
        )}
      </div>

      {krok.nazwa === 'kody' ? (
        <div className="space-y-3">
          <p className="text-sm text-gray-700 dark:text-gray-300">
            <strong>Zapisz kody zapasowe</strong> w bezpiecznym miejscu, poza tym komputerem. Każdy działa raz i pozwoli się
            zalogować po utracie telefonu. Więcej ich nie zobaczysz.
          </p>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-1 rounded-md bg-gray-900 px-4 py-3 font-mono text-sm text-green-300 dark:bg-black">
            {krok.kody.map((k) => (
              <li key={k}>{k}</li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-secondary" onClick={() => kopiujKody(krok.kody)}>
              {skopiowano ? 'Skopiowano' : 'Kopiuj kody'}
            </button>
            <button type="button" className="btn-primary" onClick={() => setKrok({ nazwa: 'start' })}>
              Zapisałem kody
            </button>
          </div>
        </div>
      ) : stan?.wlaczone ? (
        <form onSubmit={wylacz} className="space-y-3">
          <p className="text-sm text-gray-600 dark:text-gray-300">
            Włączone {stan.wlaczonoAt ? formatujDate(stan.wlaczonoAt) : ''} · pozostałe kody zapasowe: {stan.kodyZapasowe}
            {stan.kodyZapasowe === 0 && ' — wyłącz i włącz 2FA ponownie, żeby dostać nowe.'}
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="haslo2fa" className="label">
                Hasło
              </label>
              <input
                id="haslo2fa"
                type="password"
                autoComplete="current-password"
                className="input"
                value={haslo}
                onChange={(e) => setHaslo(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="kodWylacz" className="label">
                Kod 2FA
              </label>
              <input
                id="kodWylacz"
                autoComplete="one-time-code"
                className="input font-mono"
                value={kod}
                onChange={(e) => setKod(e.target.value)}
                maxLength={16}
              />
            </div>
          </div>
          {komunikat}
          <button type="submit" className="btn-secondary" disabled={zajete || !haslo || kod.trim().length < 6}>
            {zajete ? 'Wyłączanie…' : 'Wyłącz 2FA'}
          </button>
        </form>
      ) : krok.nazwa === 'skanowanie' ? (
        <form onSubmit={potwierdz} className="space-y-3">
          <p className="text-sm text-gray-700 dark:text-gray-300">
            Zeskanuj kod w aplikacji uwierzytelniającej (np. Microsoft Authenticator) i wpisz 6 cyfr, które pokaże.
          </p>
          <img
            src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(krok.qrSvg)}`}
            alt="Kod QR do aplikacji uwierzytelniającej"
            className="h-48 w-48 rounded-lg bg-white"
          />
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Nie możesz zeskanować? Wpisz klucz ręcznie:{' '}
            <code className="break-all font-mono text-gray-800 dark:text-gray-200">{krok.sekret}</code>
          </p>
          <div>
            <label htmlFor="kodPotwierdz" className="label">
              Kod z aplikacji
            </label>
            <input
              id="kodPotwierdz"
              autoFocus
              inputMode="numeric"
              autoComplete="one-time-code"
              className="input max-w-[10rem] text-center font-mono text-lg tracking-widest"
              value={kod}
              onChange={(e) => setKod(e.target.value.replace(/\D/g, ''))}
              maxLength={6}
            />
          </div>
          {komunikat}
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="btn-primary" disabled={zajete || kod.length !== 6}>
              {zajete ? 'Sprawdzanie…' : 'Włącz 2FA'}
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setKrok({ nazwa: 'start' });
                setKod('');
                setBlad(null);
              }}
            >
              Anuluj
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={rozpocznij} className="space-y-3">
          <p className="text-sm text-gray-600 dark:text-gray-300">
            Przy logowaniu oprócz hasła podasz kod z telefonu. Telefon nie potrzebuje internetu, ważne jest tylko, żeby miał
            poprawną godzinę.
          </p>
          <div>
            <label htmlFor="hasloWlacz" className="label">
              Potwierdź hasłem
            </label>
            <input
              id="hasloWlacz"
              type="password"
              autoComplete="current-password"
              className="input"
              value={haslo}
              onChange={(e) => setHaslo(e.target.value)}
            />
          </div>
          {komunikat}
          <button type="submit" className="btn-primary" disabled={zajete || !haslo}>
            {zajete ? 'Sprawdzanie…' : 'Skonfiguruj 2FA'}
          </button>
        </form>
      )}
    </div>
  );
}
