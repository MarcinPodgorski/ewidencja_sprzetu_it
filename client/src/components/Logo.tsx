import { BAZA } from '../lib/baza';

/** Znak aplikacji — ten sam plik co favicon (client/public/favicon.svg), żeby zawsze wyglądały tak samo. */
export function Logo({ className = 'h-9 w-9 rounded-[25%] shadow-md' }: { className?: string }) {
  return (
    <img
      src={`${BAZA}/favicon.svg`}
      alt=""
      className={`shrink-0 shadow-indigo-500/30 transition-transform duration-500 hover:-rotate-6 hover:scale-105 ${className}`}
    />
  );
}
