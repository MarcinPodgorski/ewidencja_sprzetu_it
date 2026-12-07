import express, { type Express } from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import morgan from 'morgan';
import path from 'path';
import fs from 'fs';
import { env } from './config/env';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { authRouter } from './modules/auth/auth.routes';
import { departmentsRouter } from './modules/departments/departments.routes';
import { employeesRouter } from './modules/employees/employees.routes';
import { appUsersRouter } from './modules/appUsers/appUsers.routes';
import { computersRouter } from './modules/computers/computers.routes';
import { monitorsRouter } from './modules/monitors/monitors.routes';
import { miceRouter } from './modules/mice/mice.routes';
import { keyboardsRouter } from './modules/keyboards/keyboards.routes';
import { phonesRouter } from './modules/phones/phones.routes';
import { simCardsRouter } from './modules/simCards/simCards.routes';
import { printersRouter } from './modules/printers/printers.routes';
import { tonersRouter } from './modules/toners/toners.routes';
import { equipmentSearchRouter } from './modules/equipment/equipment.search.routes';
import { equipmentListsRouter } from './modules/equipmentLists/equipmentLists.routes';
import { protocolsRouter } from './modules/protocols/protocols.routes';
import { dashboardRouter } from './modules/dashboard/dashboard.routes';
import { fakturyRouter } from './modules/faktury/faktury.routes';
import { oprogramowanieRouter } from './modules/onboarding/oprogramowanie.routes';
import { profileOprogramowaniaRouter } from './modules/onboarding/profile.routes';
import { onboardingRouter } from './modules/onboarding/onboarding.routes';
import { onboardingStartRouter } from './modules/onboarding/start.routes';
import { odczytyRouter } from './modules/odczyty/odczyty.routes';
import { odczytPublicznyRouter } from './modules/odczyty/odczyt.public.routes';
import { etykietyRouter } from './modules/etykiety/etykiety.routes';
import { inwentaryzacjeRouter } from './modules/inwentaryzacje/inwentaryzacje.routes';
import { kopieRouter } from './modules/kopie/kopie.routes';
import { historiaZmianRouter } from './modules/historiaZmian/historiaZmian.routes';
import { stanFlotyRouter } from './modules/stanFloty/stanFloty.routes';
import { szukajRouter } from './modules/szukaj/szukaj.routes';
import { importRouter } from './modules/import/import.routes';

export function createApp(): Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY);

  // CSP wyłączone: to prosty wewnętrzny SPA serwowany z tej samej domeny co API
  // (bez zewnętrznych skryptów/CDN) — helmet i tak daje pozostałe nagłówki bezpieczeństwa.
  // HSTS wyłączone: aplikacja ma działać także po zwykłym HTTP w sieci firmowej, a ten nagłówek
  // na pół roku zablokowałby przeglądarce powrót z HTTPS na HTTP.
  app.use(helmet({ contentSecurityPolicy: false, strictTransportSecurity: false }));
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());

  if (env.NODE_ENV !== 'test') {
    app.use(
      morgan(env.NODE_ENV === 'development' ? 'dev' : 'combined', {
        // Healthcheck Dockera (co 30 s, nagłówek X-Healthcheck — patrz Dockerfile) zasypałby log.
        skip: (req) => req.headers['x-healthcheck'] !== undefined,
      }),
    );
  }

  const apiRouter = express.Router();
  apiRouter.use('/auth', authRouter);
  apiRouter.use('/departments', departmentsRouter);
  apiRouter.use('/employees', employeesRouter);
  apiRouter.use('/app-users', appUsersRouter);
  apiRouter.use('/computers', computersRouter);
  apiRouter.use('/monitors', monitorsRouter);
  apiRouter.use('/mice', miceRouter);
  apiRouter.use('/keyboards', keyboardsRouter);
  apiRouter.use('/phones', phonesRouter);
  apiRouter.use('/sim-cards', simCardsRouter);
  apiRouter.use('/printers', printersRouter);
  apiRouter.use('/toners', tonersRouter);
  apiRouter.use('/equipment', equipmentSearchRouter);
  apiRouter.use('/equipment-lists', equipmentListsRouter);
  apiRouter.use('/protocols', protocolsRouter);
  apiRouter.use('/dashboard', dashboardRouter);
  apiRouter.use('/faktury', fakturyRouter);
  apiRouter.use('/oprogramowanie', oprogramowanieRouter);
  apiRouter.use('/profile-oprogramowania', profileOprogramowaniaRouter);
  apiRouter.use('/onboarding', onboardingRouter);
  apiRouter.use('/odczyty', odczytyRouter);
  apiRouter.use('/etykiety', etykietyRouter);
  apiRouter.use('/inwentaryzacje', inwentaryzacjeRouter);
  apiRouter.use('/kopie', kopieRouter);
  apiRouter.use('/historia-zmian', historiaZmianRouter);
  apiRouter.use('/stan-floty', stanFlotyRouter);
  apiRouter.use('/szukaj', szukajRouter);
  apiRouter.use('/import', importRouter);
  // Publiczne (bez logowania) — jednolinijkowce na komputerach: `irm …/start/<kod> | iex`
  // (onboarding nowego laptopa) i `irm …/odczyt/<kod> | iex` (odczyt danych sprzętu).
  apiRouter.use('/start', onboardingStartRouter);
  apiRouter.use('/odczyt', odczytPublicznyRouter);

  // Każda ścieżka pod /api nieobsłużona powyżej kończy się jawnym 404 JSON —
  // rejestrowane jako ostatnie w apiRouter, więc nigdy nie "przecieka" do SPA fallbacku.
  apiRouter.use(notFoundHandler);

  app.use(`${env.APP_BASE_PATH}/api`, apiRouter);

  // Statyczny build klienta (React SPA) — pojawia się po `npm run build:client`. W dev bez
  // builda ta gałąź jest pomijana (frontend serwowany osobno przez Vite dev server).
  const baza = env.APP_BASE_PATH;
  const clientDist = path.resolve(__dirname, '../../client/dist');
  if (fs.existsSync(path.join(clientDist, 'index.html'))) {
    // Build ma w index.html znacznik zamiast prefiksu (client/vite.config.ts) — tu wstawiamy
    // APP_BASE_PATH, więc zmiana adresu aplikacji nie wymaga przebudowy frontendu.
    const indexHtml = fs
      .readFileSync(path.join(clientDist, 'index.html'), 'utf8')
      .replaceAll('/__SPRZET_BAZA__/', `${baza}/`)
      .replace('<head>', `<head><script>window.__SPRZET_BAZA__=${JSON.stringify(baza)}</script>`);
    const wyslijIndex = (_req: express.Request, res: express.Response) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.type('html').send(indexHtml);
    };
    // Express nie rozróżnia końcowego „/”, więc sprawdzamy dosłowny adres — inaczej pętla przekierowań.
    if (baza) {
      app.get(baza, (req, res, next) => {
        if (req.originalUrl.split('?')[0] !== baza) return next();
        res.redirect(`${baza}/`);
      });
    }
    app.use(baza || '/', express.static(clientDist, { index: false }));
    app.get(`${baza}/*`, wyslijIndex);
  }

  // Żądanie spoza prefiksu: najczęściej reverse proxy obcina ścieżkę (proxy_pass z „/” na końcu).
  if (baza) {
    app.use((req, res, next) => {
      if (req.path === baza || req.path.startsWith(`${baza}/`)) return next();
      res
        .status(404)
        .type('text/plain; charset=utf-8')
        .send(
          `Ewidencja sprzętu działa pod adresem ${baza}/ (APP_BASE_PATH), a to żądanie przyszło na ${req.path}.\n` +
            `Za nginx: location ${baza}/ { proxy_pass http://127.0.0.1:${env.PORT}; } — bez ukośnika na końcu proxy_pass,\n` +
            `inaczej nginx obcina ${baza} z adresu. Inny prefiks? Ustaw APP_BASE_PATH i zrestartuj aplikację.\n`,
        );
    });
  }

  app.use(errorHandler);

  return app;
}
