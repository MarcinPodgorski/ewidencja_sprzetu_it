import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// W dev aplikacja działa pod /sprzet (Vite proxy'uje /sprzet/api do Expressa). Build zamiast
// prefiksu ma znacznik, który serwer przy wysyłaniu index.html zamienia na APP_BASE_PATH —
// ten sam build działa pod /sprzet, /sprzet-it czy w katalogu głównym, bez przebudowy.
export const ZNACZNIK_BAZY = '/__SPRZET_BAZA__/';

export default defineConfig(({ command }) => ({
  base: command === 'build' ? ZNACZNIK_BAZY : '/sprzet/',
  experimental: {
    // Pliki ładowane z kodu JS (np. przyszłe dynamiczne importy) — prefiks w chwili działania.
    renderBuiltUrl(nazwa: string, { hostType }: { hostType: 'js' | 'css' | 'html' }) {
      if (hostType === 'js') return { runtime: `window.__SPRZET_BAZA__ + ${JSON.stringify(`/${nazwa}`)}` };
      if (hostType === 'css') return { relative: true };
      return undefined;
    },
  },
  plugins: [react()],
  resolve: {
    alias: {
      // `shared` aliasowane bezpośrednio do źródeł TS (nie do zbudowanego dist/,
      // które jest CommonJS dla wygody `server`). Rollup nie potrafi niezawodnie
      // statycznie przeanalizować nazwanych eksportów w łańcuchach re-eksportów
      // skompilowanych do CJS — aliasując na źródło, esbuild traktuje `shared`
      // jak zwykły kod aplikacji: pełny ESM, bez zgadywania eksportów, plus HMR
      // przy zmianie plików w shared/src bez osobnego kroku builda w dev.
      shared: fileURLToPath(new URL('../shared/src/index.ts', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    // Nasłuch na wszystkich interfejsach (nie tylko localhost) — pozwala otworzyć
    // aplikację z innego urządzenia w tej samej sieci LAN (np. telefonu) pod
    // http://<adres-ip-tego-komputera>:5173/sprzet/. Proxy do API i tak zawsze
    // celuje w localhost:4000, bo działa po stronie procesu Vite, nie klienta.
    host: true,
    proxy: {
      '/sprzet/api': {
        target: 'http://localhost:4000',
      },
    },
  },
}));
