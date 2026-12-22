import { useMemo, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';

/** Wartość, po której sortuje się kolumnę. Pusta (null/undefined/'') zawsze trafia na koniec. */
export type WartoscSortowania = string | number | boolean | Date | null | undefined;

export interface Column<T> {
  key: string;
  header: string;
  render: (item: T) => ReactNode;
  className?: string;
  /**
   * Po czym sortować. Bez tego kolumna sortuje się po tym, co wyświetla — o ile `render` zwraca
   * tekst albo liczbę. Kolumny z odznakami/linkami (JSX), kwotami i datami potrzebują tego pola;
   * `false` wyłącza sortowanie.
   */
  sortValue?: ((item: T) => WartoscSortowania) | false;
}

export type KierunekSortowania = 'asc' | 'desc';
export interface Sortowanie {
  kolumna: string;
  kierunek: KierunekSortowania;
}

// „KOMP-2” przed „KOMP-10”, bez rozróżniania wielkości liter, z polskim alfabetem.
const collator = new Intl.Collator('pl', { numeric: true, sensitivity: 'base' });

function normalizuj(v: WartoscSortowania): string | number | null {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.getTime();
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'number') return Number.isNaN(v) ? null : v;
  const t = v.trim();
  return t === '' || t === '—' ? null : t;
}

function porownaj(a: WartoscSortowania, b: WartoscSortowania, kierunek: KierunekSortowania): number {
  const x = normalizuj(a);
  const y = normalizuj(b);
  if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1; // puste na końcu w obu kierunkach
  const wynik = typeof x === 'number' && typeof y === 'number' ? x - y : collator.compare(String(x), String(y));
  return kierunek === 'asc' ? wynik : -wynik;
}

/** Funkcja wartości do sortowania dla kolumny albo null, gdy kolumny nie da się sortować. */
function pobieraczWartosci<T>(col: Column<T>): ((item: T) => WartoscSortowania) | null {
  if (col.sortValue === false || col.header === '') return null;
  if (col.sortValue) return col.sortValue;
  return (item) => {
    const v = col.render(item);
    return typeof v === 'string' || typeof v === 'number' ? v : null;
  };
}

/** Sortuje kopię listy (stabilnie — przy równych wartościach zostaje kolejność z serwera). */
export function posortuj<T>(items: T[], columns: Column<T>[], sortowanie: Sortowanie | null): T[] {
  if (!sortowanie) return items;
  const col = columns.find((c) => c.key === sortowanie.kolumna);
  const wartosc = col && pobieraczWartosci(col);
  if (!wartosc) return items;
  return items
    .map((item) => ({ item, v: wartosc(item) }))
    .sort((a, b) => porownaj(a.v, b.v, sortowanie.kierunek))
    .map((e) => e.item);
}

function odczytajZapisane(klucz: string): Sortowanie | null {
  try {
    const s = JSON.parse(localStorage.getItem(klucz) ?? 'null');
    return s && typeof s.kolumna === 'string' && (s.kierunek === 'asc' || s.kierunek === 'desc') ? s : null;
  } catch {
    return null;
  }
}

/**
 * Stan sortowania tabeli zapamiętywany w przeglądarce — po wejściu w szczegóły i powrocie
 * (albo następnego dnia) lista jest posortowana tak samo. Klucz: strona + zestaw kolumn
 * (identyfikatory w adresie zamienione na „:id”, żeby nie mnożyć wpisów).
 */
export function useSortowanie(kluczKolumn: string) {
  const { pathname } = useLocation();
  const klucz = `sortowanie:${pathname.replace(/\/\d+(?=\/|$)/g, '/:id')}|${kluczKolumn}`;
  const [stan, setStan] = useState<{ klucz: string; sortowanie: Sortowanie | null }>(() => ({
    klucz,
    sortowanie: odczytajZapisane(klucz),
  }));
  // Ten sam komponent na innej stronie (np. lista monitorów po liście komputerów) — wczytaj jej ustawienie.
  const sortowanie = stan.klucz === klucz ? stan.sortowanie : odczytajZapisane(klucz);

  /** Kolejne kliknięcia: rosnąco → malejąco → bez sortowania (kolejność z serwera). */
  function przelacz(kolumna: string) {
    const nowe: Sortowanie | null =
      sortowanie?.kolumna !== kolumna
        ? { kolumna, kierunek: 'asc' }
        : sortowanie.kierunek === 'asc'
          ? { kolumna, kierunek: 'desc' }
          : null;
    setStan({ klucz, sortowanie: nowe });
    try {
      if (nowe) localStorage.setItem(klucz, JSON.stringify(nowe));
      else localStorage.removeItem(klucz);
    } catch {
      // brak dostępu do localStorage (tryb prywatny) — sortowanie działa do odświeżenia strony
    }
  }

  return { sortowanie, przelacz };
}

/** Nagłówek kolumny: przycisk sortowania ze strzałką albo zwykły tekst. */
export function NaglowekSortowany({
  header,
  className,
  sortowalny,
  kierunek,
  onClick,
}: {
  header: string;
  className?: string;
  sortowalny: boolean;
  kierunek: KierunekSortowania | null;
  onClick: () => void;
}) {
  if (!sortowalny) return <th className={className}>{header}</th>;
  return (
    <th className={className} aria-sort={kierunek === 'asc' ? 'ascending' : kierunek === 'desc' ? 'descending' : 'none'}>
      <button
        type="button"
        onClick={onClick}
        title={kierunek === 'asc' ? 'Sortuj malejąco' : kierunek === 'desc' ? 'Wyłącz sortowanie' : 'Sortuj rosnąco'}
        className={`group/sort -mx-1 inline-flex items-center gap-1 rounded px-1 uppercase tracking-wide hover:text-gray-900 dark:hover:text-gray-100 ${
          kierunek ? 'text-indigo-600 dark:text-indigo-400' : ''
        }`}
      >
        {header}
        <span aria-hidden className={kierunek ? '' : 'opacity-0 transition-opacity group-hover/sort:opacity-60'}>
          {kierunek === 'desc' ? '▼' : '▲'}
        </span>
      </button>
    </th>
  );
}

interface DataTableProps<T> {
  columns: Column<T>[];
  items: T[] | undefined;
  isLoading?: boolean;
  getRowKey: (item: T) => string | number;
  onRowClick?: (item: T) => void;
  emptyLabel?: string;
}

export function DataTable<T>({ columns, items, isLoading, getRowKey, onRowClick, emptyLabel }: DataTableProps<T>) {
  const { sortowanie, przelacz } = useSortowanie(columns.map((c) => c.key).join(','));
  const posortowane = useMemo(() => (items ? posortuj(items, columns, sortowanie) : items), [items, columns, sortowanie]);

  if (isLoading) {
    return <div className="card text-center text-sm text-gray-500 dark:text-gray-400">Ładowanie…</div>;
  }

  if (!posortowane || posortowane.length === 0) {
    return <div className="card text-center text-sm text-gray-500 dark:text-gray-400">{emptyLabel ?? 'Brak pozycji do wyświetlenia'}</div>;
  }

  return (
    <div className="card overflow-x-auto p-0">
      <table className="table-base">
        <thead>
          <tr>
            {columns.map((col) => (
              <NaglowekSortowany
                key={col.key}
                header={col.header}
                className={col.className}
                sortowalny={pobieraczWartosci(col) !== null}
                kierunek={sortowanie?.kolumna === col.key ? sortowanie.kierunek : null}
                onClick={() => przelacz(col.key)}
              />
            ))}
          </tr>
        </thead>
        <tbody>
          {posortowane.map((item) => (
            <tr
              key={getRowKey(item)}
              onClick={onRowClick ? () => onRowClick(item) : undefined}
              // `group` pozwala komórkom reagować na najechanie na cały wiersz (np. ikonka systemu).
              className={onRowClick ? 'group cursor-pointer' : 'group'}
            >
              {columns.map((col) => (
                <td key={col.key} className={col.className}>
                  {col.render(item)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Sortowanie po osobie: nazwisko, potem imię (nieprzypisane na końcu). */
export function poOsobie(u: { imie: string; nazwisko: string } | null | undefined): string | null {
  return u ? `${u.nazwisko} ${u.imie}` : null;
}
