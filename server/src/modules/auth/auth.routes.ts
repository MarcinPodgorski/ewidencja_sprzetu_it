import { Router, type Request, type Response } from 'express';
import {
  changePasswordSchema,
  login2faSchema,
  loginSchema,
  potwierdz2faSchema,
  rozpocznij2faSchema,
  wylacz2faSchema,
} from 'shared';
import { AppError, asyncHandler } from '../../middleware/errorHandler';
import { requireAuth, COOKIE_NAME } from '../../middleware/auth';
import { env } from '../../config/env';
import { SESSION_MAX_AGE_MS, sprawdzTokenLogowania } from '../../utils/jwt';
import * as authService from './auth.service';
import {
  MAKS_PROB_IP,
  MAKS_PROB_KONTA,
  sekundyBlokady,
  wyczyscLimit,
  zapiszPorazke,
  type Limit,
} from './limitLogowania';

export const authRouter = Router();

function cookieBase(req: Request) {
  return {
    httpOnly: true,
    // `auto`: Secure tylko po HTTPS — po zwykłym HTTP przeglądarka odrzuciłaby takie ciasteczko.
    secure: env.COOKIE_SECURE === 'auto' ? req.secure : env.COOKIE_SECURE,
    sameSite: 'lax' as const,
    path: env.APP_BASE_PATH || '/',
  };
}

function ustawSesje(req: Request, res: Response, token: string) {
  res.cookie(COOKIE_NAME, token, { ...cookieBase(req), maxAge: SESSION_MAX_AGE_MS });
}

const limitIp = (req: Request): Limit => ({ klucz: `ip:${req.ip ?? 'nieznany'}`, maks: MAKS_PROB_IP });

/** Blokuje po zbyt wielu błędach (jeszcze przed kosztownym bcryptem) i liczy kolejne. */
async function zLimitem<T>(res: Response, limity: Limit[], dzialanie: () => Promise<T>): Promise<T> {
  const czekaj = sekundyBlokady(limity);
  if (czekaj !== null) {
    res.set('Retry-After', String(czekaj));
    throw new AppError(429, `Za dużo nieudanych prób. Spróbuj ponownie za ${Math.ceil(czekaj / 60)} min.`);
  }
  try {
    return await dzialanie();
  } catch (err) {
    if (err instanceof AppError && (err.status === 400 || err.status === 401)) zapiszPorazke(limity);
    throw err;
  }
}

authRouter.post(
  '/login',
  asyncHandler(async (req, res) => {
    const { login: loginValue, haslo } = loginSchema.parse(req.body);
    const kluczKonta = `login:${loginValue.toLowerCase()}|${req.ip ?? 'nieznany'}`;
    const wynik = await zLimitem(res, [{ klucz: kluczKonta, maks: MAKS_PROB_KONTA }, limitIp(req)], () =>
      authService.login(loginValue, haslo),
    );
    wyczyscLimit(kluczKonta);
    if (wynik.wymaga2fa) {
      res.json({ wymaga2fa: true, tokenLogowania: wynik.tokenLogowania });
      return;
    }
    ustawSesje(req, res, wynik.token);
    res.json({ user: wynik.user });
  }),
);

authRouter.post(
  '/login/2fa',
  asyncHandler(async (req, res) => {
    const { tokenLogowania, kod } = login2faSchema.parse(req.body);
    const userId = sprawdzTokenLogowania(tokenLogowania);
    if (!userId) throw new AppError(401, 'Logowanie wygasło — wpisz hasło ponownie');
    // Limit na konto, bez IP: kto tu dotarł, zna już hasło.
    const kluczKonta = `2fa:${userId}`;
    const { token, user } = await zLimitem(res, [{ klucz: kluczKonta, maks: MAKS_PROB_KONTA }, limitIp(req)], () =>
      authService.login2fa(userId, kod),
    );
    wyczyscLimit(kluczKonta);
    ustawSesje(req, res, token);
    res.json({ user });
  }),
);

authRouter.post('/logout', (req, res) => {
  res.clearCookie(COOKIE_NAME, cookieBase(req));
  res.status(204).end();
});

authRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await authService.getById(req.user!.id);
    res.json({ user });
  }),
);

const limitKonta = (req: Request): Limit[] => [{ klucz: `konto:${req.user!.id}`, maks: MAKS_PROB_KONTA }];

authRouter.put(
  '/me/password',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { obecneHaslo, noweHaslo } = changePasswordSchema.parse(req.body);
    await zLimitem(res, limitKonta(req), () => authService.changeOwnPassword(req.user!.id, obecneHaslo, noweHaslo));
    wyczyscLimit(`konto:${req.user!.id}`);
    res.status(204).end();
  }),
);

authRouter.get(
  '/me/2fa',
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json(await authService.stan2fa(req.user!.id));
  }),
);

authRouter.post(
  '/me/2fa/rozpocznij',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { haslo } = rozpocznij2faSchema.parse(req.body);
    const wynik = await zLimitem(res, limitKonta(req), () => authService.rozpocznij2fa(req.user!.id, haslo));
    wyczyscLimit(`konto:${req.user!.id}`);
    res.json(wynik);
  }),
);

authRouter.post(
  '/me/2fa/potwierdz',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { kod } = potwierdz2faSchema.parse(req.body);
    const wynik = await zLimitem(res, limitKonta(req), () => authService.potwierdz2fa(req.user!.id, kod));
    wyczyscLimit(`konto:${req.user!.id}`);
    res.json(wynik);
  }),
);

authRouter.post(
  '/me/2fa/wylacz',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { haslo, kod } = wylacz2faSchema.parse(req.body);
    await zLimitem(res, limitKonta(req), () => authService.wylacz2fa(req.user!.id, haslo, kod));
    wyczyscLimit(`konto:${req.user!.id}`);
    res.status(204).end();
  }),
);
