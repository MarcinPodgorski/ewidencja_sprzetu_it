import { hkdfSync } from 'crypto';
import jwt from 'jsonwebtoken';
import type { AppUserRole } from 'shared';
import { env } from '../config/env';

export interface SessionPayload {
  sub: number;
  login: string;
  rola: AppUserRole;
}

const EXPIRES_IN = '12h';
export const SESSION_MAX_AGE_MS = 12 * 60 * 60 * 1000;

export function signToken(payload: SessionPayload): string {
  return jwt.sign(payload, env.JWT_SECRET, { algorithm: 'HS256', expiresIn: EXPIRES_IN });
}

export function verifyToken(token: string): SessionPayload {
  return jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] }) as unknown as SessionPayload;
}

/** Klucz pochodny z JWT_SECRET do osobnego zastosowania — token jednego rodzaju nie przejdzie jako inny. */
export function kluczPochodny(zastosowanie: string): Buffer {
  return Buffer.from(hkdfSync('sha256', env.JWT_SECRET, '', `sprzet-it/${zastosowanie}`, 32));
}

/** Przepustka między hasłem a kodem 2FA: podpisana innym kluczem, więc nie działa jako sesja. */
export function podpiszTokenLogowania(userId: number): string {
  return jwt.sign({ sub: String(userId) }, kluczPochodny('logowanie-2fa'), { algorithm: 'HS256', expiresIn: '5m' });
}

export function sprawdzTokenLogowania(token: string): number | null {
  try {
    const { sub } = jwt.verify(token, kluczPochodny('logowanie-2fa'), { algorithms: ['HS256'] }) as { sub: string };
    const id = Number(sub);
    return Number.isInteger(id) && id > 0 ? id : null;
  } catch {
    return null;
  }
}
