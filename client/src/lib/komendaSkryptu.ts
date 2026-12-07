import { apiUrl } from './api';

/**
 * Jednolinijkowiec pobierający i uruchamiający skrypt z serwera. Przez `powershell -c "…"`
 * działa i w cmd, i w PowerShellu/Terminalu (samo `irm` cmd nie rozpoznaje), a skrypt zawsze
 * trafia do Windows PowerShell 5.1, pod który jest pisany. Celowo bez `-ExecutionPolicy Bypass`:
 * nie jest tu potrzebne, a antywirusy traktują je jako typowy znak złośliwego polecenia.
 * Adres serwera z paska przeglądarki — komputer w tej samej sieci widzi aplikację pod tym samym.
 * Przy HTTPS włącza TLS 1.2 (3072), którego PowerShell 5.1 na starszym Windows 10 sam nie użyje.
 */
export function komendaSkryptu(sciezkaApi: string): string {
  const tls = window.location.protocol === 'https:' ? '[Net.ServicePointManager]::SecurityProtocol=3072;' : '';
  return `powershell -c "${tls}irm ${window.location.origin}${apiUrl(sciezkaApi)} | iex"`;
}
