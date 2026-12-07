declare global {
  interface Window {
    /** Prefiks ścieżki aplikacji wstawiany przez serwer do index.html (APP_BASE_PATH). */
    __SPRZET_BAZA__?: string;
  }
}

/**
 * Prefiks, pod którym działa aplikacja, np. "/sprzet" albo "/sprzet-it" (pusty = katalog główny).
 * W produkcji podaje go serwer (APP_BASE_PATH), więc zmiana adresu nie wymaga przebudowy
 * frontendu; w dev — ustawienie z vite.config.ts.
 */
export const BAZA = (window.__SPRZET_BAZA__ ?? import.meta.env.BASE_URL).replace(/\/+$/, '');
