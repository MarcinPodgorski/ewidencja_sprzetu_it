import { useState } from 'react';
import { Link } from 'react-router-dom';
import { rodzinaSystemu, ZRODLO_ODCZYTU_LABELS } from 'shared';
import { KomendaDoSkopiowania } from '../../components/KomendaDoSkopiowania';
import { apiUrl } from '../../lib/api';
import type { Computer } from '../../types/entities';
import { formatujDate } from '../onboarding/utils';
import { useAgenciOdczytu, useOdczytKody, useOdczyty, useUtworzKodOdczytu, useWylaczAgenta } from './odczyty.hooks';
import { StatusOdczytuBadge, komendaOdczytu, komendaOdczytuCyklicznego } from './utils';

type Tryb = 'jednorazowy' | 'cykliczny' | null;

/** Sekcja „Odczyt z komputera” na karcie komputera (część DetailExtra w computers.config). */
export function ComputerOdczytPanel({ item }: { item: Computer }) {
  const { data: odczyty } = useOdczyty({ computerId: item.id });
  const { data: kody } = useOdczytKody(item.id);
  const { data: agenci } = useAgenciOdczytu(item.id);
  const utworzKod = useUtworzKodOdczytu();
  const wylaczAgenta = useWylaczAgenta();
  const [tryb, setTryb] = useState<Tryb>(null);

  // Skrypt jest dla Windowsa — przy innych systemach sekcja zostaje tylko dla historii odczytów.
  const innySystem =
    item.systemOperacyjny !== null && !['WINDOWS', 'INNY'].includes(rodzinaSystemu(item.systemOperacyjny));
  if (innySystem && !odczyty?.length) return null;

  const kod = kody?.[0];
  const nowy = odczyty?.find((o) => o.status === 'NOWY');
  const agent = agenci?.find((a) => a.aktywny);

  async function pokaz(nowyTryb: Tryb) {
    if (!kod) await utworzKod.mutateAsync(item.id);
    setTryb(nowyTryb);
  }

  return (
    <div className="mt-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Odczyt z komputera</h2>
        {!item.wycofany && !innySystem && (
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-secondary" disabled={utworzKod.isPending} onClick={() => pokaz('jednorazowy')}>
              Odczytaj teraz
            </button>
            {!agent && (
              <button type="button" className="btn-secondary" disabled={utworzKod.isPending} onClick={() => pokaz('cykliczny')}>
                Włącz odczyt cykliczny
              </button>
            )}
          </div>
        )}
      </div>

      {agent && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-md bg-green-50 px-4 py-3 text-sm text-green-800 dark:bg-green-500/10 dark:text-green-300">
          <span>
            Odczyt cykliczny włączony (co tydzień) ·{' '}
            {agent.ostatnioAt ? `ostatni odczyt ${formatujDate(agent.ostatnioAt)}` : 'czeka na pierwszy odczyt'}
          </span>
          <button
            type="button"
            className="text-sm font-medium underline"
            disabled={wylaczAgenta.isPending}
            onClick={() => wylaczAgenta.mutate(agent.id)}
          >
            Wyłącz
          </button>
        </div>
      )}

      {nowy && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-md bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
          <span>
            Odczyt z {formatujDate(nowy.otrzymanoAt)} ({ZRODLO_ODCZYTU_LABELS[nowy.zrodlo]}) czeka na przejrzenie.
          </span>
          <Link to={`/odczyty/${nowy.id}`} className="font-medium underline">
            Przejrzyj zmiany
          </Link>
        </div>
      )}

      {tryb && kod && (
        <div className="card mb-3">
          {tryb === 'jednorazowy' ? (
            <>
              <p className="mb-2 text-sm text-gray-700 dark:text-gray-300">
                Na komputerze <strong>{item.numerEwidencyjny}</strong> otwórz cmd, PowerShell lub Terminal i wklej polecenie — odczyt
                trafi prosto do tego komputera, do przejrzenia tutaj.
              </p>
              <KomendaDoSkopiowania komenda={komendaOdczytu(kod.kod)} />
              <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                Ważne do {formatujDate(kod.wygasaAt)} ·{' '}
                <a href={apiUrl(`/odczyty/kody/${kod.id}/skrypt`)} download className="font-medium text-indigo-600 dark:text-indigo-400">
                  pobierz jako plik .ps1
                </a>
              </p>
            </>
          ) : (
            <>
              <p className="mb-2 text-sm text-gray-700 dark:text-gray-300">
                Na komputerze <strong>{item.numerEwidencyjny}</strong> otwórz <strong>cmd albo Terminal jako administrator</strong> i wklej
                polecenie. Założy zadanie w Harmonogramie zadań, które co tydzień wyśle odczyt — zmiany zobaczysz tutaj, a gdy nic
                się nie zmieni, odczyt tylko potwierdzi, że komputer działa.
              </p>
              <KomendaDoSkopiowania komenda={komendaOdczytuCyklicznego(kod.kod)} />
              <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                Polecenie ważne do {formatujDate(kod.wygasaAt)} — zainstalowane zadanie działa bezterminowo (do wyłączenia).
              </p>
            </>
          )}
        </div>
      )}

      {odczyty && odczyty.length > 0 ? (
        <div className="card overflow-x-auto p-0">
          <table className="table-base">
            <thead>
              <tr>
                <th>Otrzymano</th>
                <th>Źródło</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {odczyty.slice(0, 5).map((o) => (
                <tr key={o.id}>
                  <td className="whitespace-nowrap">{formatujDate(o.otrzymanoAt)}</td>
                  <td>{ZRODLO_ODCZYTU_LABELS[o.zrodlo]}</td>
                  <td>
                    <StatusOdczytuBadge odczyt={o} />
                  </td>
                  <td className="text-right">
                    <Link to={`/odczyty/${o.id}`} className="text-xs font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400">
                      {o.status === 'NOWY' ? 'przejrzyj' : 'szczegóły'}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        !tryb && (
          <div className="card text-sm text-gray-500 dark:text-gray-400">
            Skrypt odczyta z komputera model, numer seryjny, procesor, pamięć, dyski, wersję Windowsa i adresy MAC — a Ty
            zdecydujesz, co przepisać do ewidencji. Odczyt cykliczny powtarza to co tydzień.
          </div>
        )
      )}
    </div>
  );
}
