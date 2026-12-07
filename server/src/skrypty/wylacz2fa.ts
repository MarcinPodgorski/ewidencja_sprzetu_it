/**
 * Awaryjne wyłączenie 2FA, gdy nikt nie może się zalogować (zgubiony telefon i kody zapasowe,
 * zmieniony JWT_SECRET). Działa tylko z dostępem do serwera:
 *   Docker: docker compose exec sprzet-it node server/dist/skrypty/wylacz2fa.js <login>
 *   PM2:    DATABASE_URL=… JWT_SECRET=… node server/dist/skrypty/wylacz2fa.js <login>
 */
import '../config/env';
import { prisma } from '../db/prisma';
import { resetuj2fa } from '../modules/auth/auth.service';

async function main() {
  const login = process.argv[2];
  if (!login) {
    console.error('Użycie: wylacz2fa <login>');
    process.exitCode = 1;
    return;
  }
  const konto = await prisma.appUser.findUnique({ where: { login } });
  if (!konto) {
    console.error(`Nie ma konta „${login}”.`);
    process.exitCode = 1;
    return;
  }
  await resetuj2fa(konto.id);
  console.log(`Wyłączono logowanie dwuskładnikowe dla konta „${login}”.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
