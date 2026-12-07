import { z } from 'zod';

export const loginSchema = z.object({
  login: z.string().trim().min(1, 'Login jest wymagany'),
  haslo: z.string().min(1, 'Hasło jest wymagane'),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const changePasswordSchema = z.object({
  obecneHaslo: z.string().min(1, 'Obecne hasło jest wymagane'),
  noweHaslo: z.string().min(8, 'Nowe hasło musi mieć min. 8 znaków'),
});
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export const resetPasswordSchema = z.object({
  noweHaslo: z.string().min(8, 'Nowe hasło musi mieć min. 8 znaków'),
});
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

/** Kod z aplikacji uwierzytelniającej (6 cyfr) albo kod zapasowy (xxxxx-xxxxx). */
const kod2faSchema = z.string().trim().min(6, 'Podaj kod').max(16, 'Nieprawidłowy kod');

export const login2faSchema = z.object({
  tokenLogowania: z.string().min(1).max(1024),
  kod: kod2faSchema,
});
export type Login2faInput = z.infer<typeof login2faSchema>;

export const rozpocznij2faSchema = z.object({
  haslo: z.string().min(1, 'Hasło jest wymagane'),
});
export type Rozpocznij2faInput = z.infer<typeof rozpocznij2faSchema>;

export const potwierdz2faSchema = z.object({
  kod: z.string().trim().regex(/^\d{6}$/, 'Kod ma 6 cyfr'),
});
export type Potwierdz2faInput = z.infer<typeof potwierdz2faSchema>;

export const wylacz2faSchema = z.object({
  haslo: z.string().min(1, 'Hasło jest wymagane'),
  kod: kod2faSchema,
});
export type Wylacz2faInput = z.infer<typeof wylacz2faSchema>;
