import { useEffect, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Keyboard, Loader2, Terminal, type LucideIcon } from 'lucide-react';
import { KomendaDoSkopiowania } from '../../components/KomendaDoSkopiowania';
import { ApiError } from '../../lib/api';
import { computerConfig } from '../equipment/computers.config';
import { EquipmentFormPage } from '../equipment/EquipmentFormPage';
import { formatujDate } from '../onboarding/utils';
import { useOdczytKody, useOdczyty, useUtworzKodOdczytu } from './odczyty.hooks';
import { komendaOdczytu } from './utils';

const CO_ILE_MS = 3000;

function Zakladka({
  aktywna,
  ikona: Ikona,
  etykieta,
  onClick,
}: {
  aktywna: boolean;
  ikona: LucideIcon;
  etykieta: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={aktywna}
      onClick={onClick}
      className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition duration-200 ${
        aktywna
          ? 'bg-white text-indigo-700 shadow-sm dark:bg-white/10 dark:text-indigo-200'
          : 'text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100'
      }`}
    >
      <Ikona className="h-4 w-4" />
      {etykieta}
    </button>
  );
}

/** Polecenie do uruchomienia na dodawanym komputerze + czekanie na jego odczyt. */
function DodajZeSkryptu() {
  const navigate = useNavigate();
  const { data: kody, isSuccess: kodyWczytane } = useOdczytKody();
  const utworzKod = useUtworzKodOdczytu();
  const kod = kody?.[0];

  // Wejście na tę zakładkę to prośba o polecenie — kod powstaje tylko, gdy nie ma aktywnego.
  const zamowiono = useRef(false);
  useEffect(() => {
    if (!kodyWczytane || kod || zamowiono.current) return;
    zamowiono.current = true;
    utworzKod.mutate(undefined);
  }, [kodyWczytane, kod, utworzKod]);

  const { data: zKodu, isFetchedAfterMount } = useOdczyty(
    { kodId: kod?.id },
    { wlaczone: Boolean(kod), odswiezanieMs: CO_ILE_MS },
  );
  const { data: doPrzejrzenia } = useOdczyty({ status: 'NOWY' }, { odswiezanieMs: CO_ILE_MS });

  // „Nowy” = przyszedł po wejściu na ekran. Punkt odniesienia po id, bo zegary komputerów się różnią;
  // dopiero ze świeżych danych — z pamięci podręcznej stary odczyt wyglądałby na nowy.
  const ostatniPrzedWejsciem = useRef<number | null>(null);
  if (ostatniPrzedWejsciem.current === null && zKodu && isFetchedAfterMount) {
    ostatniPrzedWejsciem.current = zKodu[0]?.id ?? 0;
  }
  const granica = ostatniPrzedWejsciem.current;
  const najnowszy = granica !== null ? zKodu?.find((o) => o.id > granica) : undefined;
  const doDodania = najnowszy && !najnowszy.computer && najnowszy.status === 'NOWY' ? najnowszy.id : null;

  useEffect(() => {
    if (doDodania) navigate(`/odczyty/${doDodania}`);
  }, [doDodania, navigate]);

  const wczesniejsze = doPrzejrzenia?.filter((o) => !o.computer) ?? [];
  const tylkoTenKomputer = ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);

  return (
    <div className="space-y-4">
      <div className="card">
        <ol className="mb-4 list-decimal space-y-1 pl-5 text-sm text-gray-700 dark:text-gray-300">
          <li>Na komputerze z Windowsem, który chcesz dodać, otwórz cmd lub PowerShell (wystarczą zwykłe uprawnienia).</li>
          <li>Wklej poniższe polecenie i naciśnij Enter. Skrypt tylko odczytuje dane, niczego nie zmienia.</li>
          <li>Gdy dane dotrą, otworzy się tutaj formularz z wypełnionymi polami — nadaj numer ewidencyjny i zapisz.</li>
        </ol>

        {kod ? (
          <>
            <KomendaDoSkopiowania komenda={komendaOdczytu(kod.kod)} />
            {tylkoTenKomputer && (
              <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
                Aplikacja jest otwarta przez <strong>{window.location.hostname}</strong>, więc to polecenie zadziała tylko na tym
                komputerze. Dla innego komputera otwórz aplikację przez adres IP w sieci i skopiuj polecenie stamtąd.
              </p>
            )}
            <p className="mt-3 flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300" role="status">
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-indigo-500" />
              Czekam na dane z komputera…
            </p>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              Polecenie ważne do {formatujDate(kod.wygasaAt)}. Komputer bez połączenia z serwerem zapisze plik na pulpicie —
              wgrasz go w{' '}
              <Link to="/odczyty" className="font-medium text-indigo-600 dark:text-indigo-400">
                Odczycie sprzętu
              </Link>
              .
            </p>
          </>
        ) : utworzKod.isError ? (
          <p className="field-error">
            {utworzKod.error instanceof ApiError ? utworzKod.error.message : 'Nie udało się przygotować polecenia'}
          </p>
        ) : (
          <p className="text-sm text-gray-500 dark:text-gray-400">Przygotowuję polecenie…</p>
        )}
      </div>

      {najnowszy?.computer && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-sky-50 px-4 py-3 text-sm text-sky-800 dark:bg-sky-500/10 dark:text-sky-200">
          <span>
            Ten komputer już jest w ewidencji jako <strong>{najnowszy.computer.numerEwidencyjny}</strong>
            {najnowszy.status === 'BEZ_ZMIAN' ? ' i dane się zgadzają.' : ' — odczyt zawiera zmiany do przejrzenia.'}
          </span>
          <Link
            to={najnowszy.status === 'NOWY' ? `/odczyty/${najnowszy.id}` : `/computers/${najnowszy.computer.id}`}
            className="font-medium underline"
          >
            {najnowszy.status === 'NOWY' ? 'Przejrzyj zmiany' : 'Otwórz kartę'}
          </Link>
        </div>
      )}

      {wczesniejsze.length > 0 && (
        <div className="card p-0">
          <h2 className="border-b border-gray-100 px-5 py-3 text-sm font-semibold text-gray-900 dark:border-gray-700/60 dark:text-gray-100">
            Odebrane wcześniej, jeszcze niedodane
          </h2>
          <ul className="divide-y divide-gray-100 dark:divide-gray-700/60">
            {wczesniejsze.map((o) => (
              <li key={o.id} className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm">
                <span className="min-w-0">
                  <span className="block truncate font-medium text-gray-900 dark:text-gray-100">{o.hostname ?? '—'}</span>
                  <span className="block truncate text-xs text-gray-500 dark:text-gray-400">
                    {[o.markaModel, formatujDate(o.otrzymanoAt)].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <Link to={`/odczyty/${o.id}`} className="btn-secondary shrink-0 px-3 py-1 text-xs">
                  Dodaj
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Dodawanie komputera: ręcznie albo z odczytu skryptem (tryb w adresie — przetrwa odświeżenie). */
export function NowyKomputerPage() {
  const [parametry, setParametry] = useSearchParams();
  const zeSkryptu = parametry.get('tryb') === 'skrypt';
  const ustawTryb = (skrypt: boolean) => setParametry(skrypt ? { tryb: 'skrypt' } : {}, { replace: true });

  return (
    <EquipmentFormPage
      config={computerConfig}
      ukryjFormularz={zeSkryptu}
      przedFormularzem={
        <>
          <div role="tablist" aria-label="Sposób dodania" className="mb-4 flex gap-1 rounded-xl bg-gray-900/[0.05] p-1 dark:bg-white/5">
            <Zakladka aktywna={!zeSkryptu} ikona={Keyboard} etykieta="Wpisz ręcznie" onClick={() => ustawTryb(false)} />
            <Zakladka aktywna={zeSkryptu} ikona={Terminal} etykieta="Ze skryptu" onClick={() => ustawTryb(true)} />
          </div>
          {zeSkryptu && <DodajZeSkryptu />}
        </>
      }
    />
  );
}
