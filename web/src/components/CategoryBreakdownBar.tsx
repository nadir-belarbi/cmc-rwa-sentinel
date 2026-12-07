import type { RankedRwaAsset, RwaAssetType } from '../types';
import { formatAssetType, formatUsd } from '../utils/format';

interface CategoryBreakdownBarProps {
  assets: RankedRwaAsset[];
}

const ASSET_TYPE_COLORS: Record<RwaAssetType, string> = {
  commodity: 'bg-amber-400',
  stock: 'bg-sky-500',
  etf: 'bg-emerald-500',
  government_security: 'bg-indigo-400',
  currency: 'bg-cyan-400',
  real_estate: 'bg-violet-500'
};

export function CategoryBreakdownBar({ assets }: CategoryBreakdownBarProps) {
  const totalCap = assets.reduce((sum, a) => sum + Math.max(0, a.tokenizedMarketCapUsd), 0);
  if (totalCap <= 0) return null;

  const totals = new Map<RwaAssetType, number>();
  for (const a of assets) {
    totals.set(a.assetType, (totals.get(a.assetType) ?? 0) + Math.max(0, a.tokenizedMarketCapUsd));
  }

  const entries = Array.from(totals.entries())
    .map(([assetType, cap]) => ({ assetType, cap, pct: (cap / totalCap) * 100 }))
    .sort((a, b) => b.cap - a.cap);

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
      <div className="mb-2 flex items-center justify-between text-xs">
        <span className="font-semibold text-slate-200">Tokenized RWA Capitalization by Official CMC Asset Type</span>
        <span className="text-slate-400">{assets.length} RWAs in view</span>
      </div>

      <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-800">
        {entries.map((entry) => (
          <div
            key={entry.assetType}
            className={ASSET_TYPE_COLORS[entry.assetType]}
            style={{ width: `${entry.pct}%` }}
            title={`${formatAssetType(entry.assetType)}: ${entry.pct.toFixed(1)}% (${formatUsd(entry.cap)})`}
          />
        ))}
      </div>

      <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-300">
        {entries.map((entry) => (
          <div key={entry.assetType} className="flex items-center gap-1.5">
            <span className={`inline-block h-2.5 w-2.5 rounded-full ${ASSET_TYPE_COLORS[entry.assetType]}`} />
            <span className="font-medium">{formatAssetType(entry.assetType)}</span>
            <span className="font-mono text-slate-400">
              {entry.pct.toFixed(1)}% ({formatUsd(entry.cap)})
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
