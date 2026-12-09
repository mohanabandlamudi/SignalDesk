import { WatchlistItem } from '../types/signaldesk';

const FALLBACK_SYMBOLS = ['RELIANCE', 'HDFCBANK', 'SUNPHARMA', 'TCS', 'INFY', 'TATAMOTORS'];

export function CompanySelector({
  activeSymbol,
  watchlist,
  onSelect,
}: {
  activeSymbol: string;
  watchlist?: WatchlistItem[] | null;
  onSelect: (symbol: string) => void;
}) {
  const baseItems =
    watchlist && watchlist.length > 0
      ? watchlist
      : FALLBACK_SYMBOLS.map((symbol) => ({ symbol, sector: '' }));

  const items = baseItems.some((c) => c.symbol === activeSymbol)
    ? baseItems
    : [{ symbol: activeSymbol, sector: '' }, ...baseItems];

  if (items.length > 8) {
    return (
      <select
        aria-label="Select NSE Company"
        value={activeSymbol}
        onChange={(e) => onSelect(e.target.value)}
        className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs font-semibold text-slate-100 focus:border-emerald-500 focus:outline-none"
      >
        {items.map((c) => (
          <option key={c.symbol} value={c.symbol}>
            {c.symbol}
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
          key={c.symbol}
          type="button"
          onClick={() => onSelect(c.symbol)}
          className={`rounded-md px-2.5 py-1 font-mono text-xs font-semibold transition ${
            c.symbol === activeSymbol
              ? 'bg-emerald-500 text-slate-950'
              : 'text-slate-300 hover:bg-slate-800'
          }`}
        >
          {c.symbol}
        </button>
      ))}
    </div>
  );
}
