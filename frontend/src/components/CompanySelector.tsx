import { WatchlistItem } from '../types/signaldesk';

const FALLBACK_CODES = ['A17', 'A04', 'A31', 'A12', 'A23', 'A08'];

export function CompanySelector({
  activeCode,
  watchlist,
  onSelect,
}: {
  activeCode: string;
  watchlist?: WatchlistItem[] | null;
  onSelect: (code: string) => void;
}) {
  const items =
    watchlist && watchlist.length > 0
      ? watchlist
      : FALLBACK_CODES.map((code) => ({ companyCode: code, sector: '' }));

  // When the real 50-company NSE dataset is loaded, show a clean dropdown alongside quick pills.
  if (items.length > 8) {
    return (
      <select
        aria-label="Select Company"
        value={activeCode}
        onChange={(e) => onSelect(e.target.value)}
        className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs font-semibold text-slate-100 focus:border-emerald-500 focus:outline-none"
      >
        {items.map((c) => (
          <option key={c.companyCode} value={c.companyCode}>
            {c.companyCode}
            {c.sector ? ` · ${c.sector}` : ''}
          </option>
        ))}
      </select>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 p-1">
      {items.map((c) => (
        <button
          key={c.companyCode}
          type="button"
          onClick={() => onSelect(c.companyCode)}
          className={`rounded-md px-2.5 py-1 font-mono text-xs font-semibold transition ${
            c.companyCode === activeCode
              ? 'bg-emerald-500 text-slate-950'
              : 'text-slate-300 hover:bg-slate-800'
          }`}
        >
          {c.companyCode}
        </button>
      ))}
    </div>
  );
}
