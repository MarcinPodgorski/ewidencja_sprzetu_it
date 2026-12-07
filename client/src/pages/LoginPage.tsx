import { useState, type FormEvent } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Navigate, useLocation } from 'react-router-dom';
import { Boxes } from 'lucide-react';
import { loginSchema, type LoginInput } from 'shared';
import { useAuth } from '../auth/AuthContext';
import { Backdrop } from '../components/Backdrop';
import { ApiError } from '../lib/api';

export function LoginPage() {
  const { user, login, zaloguj2fa } = useAuth();
  const location = useLocation();
  const [serverError, setServerError] = useState<string | null>(null);
  // Drugi krok logowania: po poprawnym haśle serwer daje krótką przepustkę i czeka na kod.
  const [tokenLogowania, setTokenLogowania] = useState<string | null>(null);
  const [kod, setKod] = useState('');
  const [wysylaKod, setWysylaKod] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema) });

  if (user) {
    const from = (location.state as { from?: Location })?.from?.pathname ?? '/';
    return <Navigate to={from} replace />;
  }

  async function onSubmit(values: LoginInput) {
    setServerError(null);
    try {
      const wynik = await login(values.login, values.haslo);
      if (wynik.wymaga2fa) setTokenLogowania(wynik.tokenLogowania);
    } catch (err) {
      setServerError(err instanceof ApiError ? err.message : 'Nie udało się zalogować');
    }
  }

  async function onKod(e: FormEvent) {
    e.preventDefault();
    if (!tokenLogowania) return;
    setServerError(null);
    setWysylaKod(true);
    try {
      await zaloguj2fa(tokenLogowania, kod);
    } catch (err) {
      setServerError(err instanceof ApiError ? err.message : 'Nie udało się zalogować');
      setKod('');
      // Przepustka ważna 5 minut — po jej wygaśnięciu trzeba wrócić do hasła.
      if (err instanceof ApiError && err.message.startsWith('Logowanie wygasło')) setTokenLogowania(null);
    } finally {
      setWysylaKod(false);
    }
  }

  return (
    <div className="relative isolate flex min-h-screen items-center justify-center px-4">
      <Backdrop />
      <div className="w-full max-w-sm animate-page-in">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/30 transition-transform duration-500 hover:-rotate-6 hover:scale-105">
            <Boxes className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-100">Ewidencja sprzętu IT</h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Zaloguj się do systemu</p>
        </div>

        {tokenLogowania ? (
          <form onSubmit={onKod} className="card space-y-4 p-6 shadow-soft-lg backdrop-blur">
            <div>
              <label htmlFor="kod2fa" className="label">
                Kod z aplikacji uwierzytelniającej
              </label>
              <input
                id="kod2fa"
                autoFocus
                inputMode="text"
                autoComplete="one-time-code"
                className="input text-center font-mono text-lg tracking-widest"
                value={kod}
                onChange={(e) => setKod(e.target.value)}
                maxLength={16}
              />
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                6 cyfr z aplikacji albo kod zapasowy (każdy działa raz).
              </p>
            </div>

            {serverError && (
              <div className="animate-fade-in rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-400">{serverError}</div>
            )}

            <button type="submit" disabled={wysylaKod || kod.trim().length < 6} className="btn-primary w-full">
              {wysylaKod ? 'Sprawdzanie…' : 'Potwierdź'}
            </button>
            <button
              type="button"
              className="w-full text-sm text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
              onClick={() => {
                setTokenLogowania(null);
                setKod('');
                setServerError(null);
              }}
            >
              Wróć do logowania
            </button>
          </form>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="card space-y-4 p-6 shadow-soft-lg backdrop-blur">
            <div>
              <label htmlFor="login" className="label">
                Login
              </label>
              <input id="login" type="text" autoComplete="username" className="input" {...register('login')} />
              {errors.login && <p className="field-error">{errors.login.message}</p>}
            </div>

            <div>
              <label htmlFor="haslo" className="label">
                Hasło
              </label>
              <input
                id="haslo"
                type="password"
                autoComplete="current-password"
                className="input"
                {...register('haslo')}
              />
              {errors.haslo && <p className="field-error">{errors.haslo.message}</p>}
            </div>

            {serverError && (
              <div className="animate-fade-in rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-400">{serverError}</div>
            )}

            <button type="submit" disabled={isSubmitting} className="btn-primary w-full">
              {isSubmitting ? 'Logowanie…' : 'Zaloguj się'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
