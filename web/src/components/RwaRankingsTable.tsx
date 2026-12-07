import { Activity, Download, Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { VALID_RWA_ASSET_TYPES, type RankedRwaAsset, type RiskTier, type RwaAssetType } from '../types';
import { buildRwaCsv, formatAssetType, formatPct, formatUsd, triggerFileDownload } from '../utils/format';

interface RwaRankingsTableProps {
  assets: RankedRwaAsset[];
  assetTypeFilter: RwaAssetType | 'all';
  riskFilter: RiskTier | 'ALL';
  searchQuery: string;
  extraSymbols: string[];
  onAssetTypeChange: (assetType: RwaAssetType | 'all') => void;
  onRiskChange: (risk: RiskTier | 'ALL') => void;
  onSearchChange: (q: string) => void;
  onApplyExtraSymbols: (symbols: string) => void;
  onSelectAsset: (asset: RankedRwaAsset) => void;
}

const ASSET_TYPE_OPTIONS: ReadonlyArray<RwaAssetType | 'all'> = ['all', ...VALID_RWA_ASSET_TYPES];
const RISK_TIERS: ReadonlyArray<RiskTier | 'ALL'> = ['ALL', 'LOW', 'MEDIUM', 'HIGH'];

export function RwaRankingsTable({
  assets,
  assetTypeFilter,
  riskFilter,
  searchQuery,
  extraSymbols,
  onAssetTypeChange,
  onRiskChange,
  onSearchChange,
  onApplyExtraSymbols,
  onSelectAsset
}: RwaRankingsTableProps) {
  const [customInput, setCustomInput] = useState(extraSymbols.join(','));

  const handleExportCsv = () => {
    const csv = buildRwaCsv(assets);
    triggerFileDownload(`cmc-rwa-sentinel-v5-${new Date().toISOString().slice(0, 10)}.csv`, csv, 'text/csv;charset=utf-8');
  };

  const handleExportJson = () => {
    const json = JSON.stringify(assets, null, 2);
    triggerFileDownload(`cmc-rwa-sentinel-v5-${new Date().toISOString().slice(0, 10)}.json`, json, 'application/json');
  };

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/60">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-3.5">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-semibold">CMC v5 Real World Assets Screener</h2>
          <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[11px] text-slate-400">{assets.length} shown</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Filter ticker or name..."
              aria-label="Filter ticker or name"
              className="w-40 rounded-md border border-slate-700 bg-slate-950 py-1 pl-8 pr-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <form
            className="flex items-center gap-1"
            onSubmit={(e) => {
              e.preventDefault();
              onApplyExtraSymbols(customInput);
            }}
          >
            <input
              type="text"
              value={customInput}
              onChange={(e) => setCustomInput(e.target.value)}
              placeholder="+Map ticker (e.g. NVDA,SPY)"
              aria-label="Resolve up to 3 tickers via /v5/real-world-assets/map"
              className="w-44 rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-1 text-xs font-medium text-sky-300 hover:bg-sky-500/20"
            >
              <Plus className="h-3 w-3" />
              Map
            </button>
          </form>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-700"
          >
            <Download className="h-3 w-3" />
            CSV
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-700"
          >
            <Download className="h-3 w-3" />
            JSON
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-slate-950/40 px-5 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-slate-500">Asset Type:</span>
          {ASSET_TYPE_OPTIONS.map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => onAssetTypeChange(type)}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                assetTypeFilter === type ? 'bg-slate-700 text-white' : 'bg-slate-950 text-slate-400 hover:text-slate-200'
              }`}
            >
              {formatAssetType(type)}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-slate-500">Risk Tier:</span>
          {RISK_TIERS.map((tier) => (
            <button
              key={tier}
              type="button"
              onClick={() => onRiskChange(tier)}
              className={`rounded-md px-2 py-1 font-medium transition ${
                riskFilter === tier ? 'bg-slate-700 text-white' : 'bg-slate-950 text-slate-400 hover:text-slate-200'
              }`}
            >
              {tier}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs sm:text-sm">
          <thead className="border-b border-slate-800 text-[11px] uppercase text-slate-400">
            <tr>
              <th className="px-3 py-2.5">#</th>
              <th className="px-3 py-2.5">RWA Asset</th>
              <th className="px-3 py-2.5">Type</th>
              <th className="px-3 py-2.5 text-right">Price</th>
              <th className="px-3 py-2.5 text-center">Peg / Disp</th>
              <th className="px-2.5 py-2.5 text-center">Tok</th>
              <th className="px-3 py-2.5 text-right">24h Vol</th>
              <th className="px-3 py-2.5 text-right">MCap</th>
              <th className="px-3 py-2.5 text-right">Share</th>
              <th className="px-3 py-2.5 text-right">Liq</th>
              <th className="px-3 py-2.5 text-center">Risk</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {assets.length === 0 ? (
              <tr>
                <td colSpan={11} className="px-4 py-8 text-center text-xs text-slate-400">
                  No tokenized RWA assets matched this filter on CoinMarketCap v5.
                </td>
              </tr>
            ) : (
              assets.map((asset) => (
                <tr
                  key={asset.rwaId}
                  onClick={() => onSelectAsset(asset)}
                  className="cursor-pointer transition hover:bg-slate-800/50"
                >
                  <td className="px-3 py-3 font-mono text-xs text-slate-400">{asset.rank}</td>
                  <td className="max-w-[170px] px-3 py-3">
                    <div className="truncate font-semibold text-slate-100">{asset.symbol}</div>
                    <div className="truncate text-[11px] text-slate-400">{asset.name}</div>
                  </td>
                  <td className="px-3 py-3 text-xs">
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] text-slate-200">
                      {formatAssetType(asset.assetType)}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-right font-mono text-xs">
                    {formatUsd(asset.averageTokenizedPriceUsd)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-center text-xs">
                    {asset.pegStatus !== 'N/A' ? (
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 font-mono text-[11px] font-medium ${
                          asset.pegStatus === 'TIGHT_PEG'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : asset.pegStatus === 'MILD_SPREAD'
                              ? 'bg-amber-500/15 text-amber-300'
                              : 'bg-rose-500/15 text-rose-300'
                        }`}
                      >
                        {formatPct(asset.pegSpreadPct)}
                      </span>
                    ) : asset.maxTokenDispersionPct !== null ? (
                      <span className="inline-block rounded-full bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-300">
                        ±{asset.maxTokenDispersionPct.toFixed(2)}%
                      </span>
                    ) : (
                      <span className="font-mono text-slate-500">N/A</span>
                    )}
                  </td>
                  <td className="px-2.5 py-3 text-center font-mono text-xs text-slate-300">{asset.tokens.length}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-right font-mono text-xs">
                    {formatUsd(asset.tokenizedVolume24hUsd)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-right font-mono text-xs">
                    {formatUsd(asset.tokenizedMarketCapUsd)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-right font-mono text-xs">
                    {asset.marketSharePct.toFixed(1)}%
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-right font-mono text-xs font-semibold text-sky-300">
                    {asset.liquidityScore.toFixed(1)}
                  </td>
                  <td className="px-3 py-3 text-center">
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        asset.riskTier === 'LOW'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : asset.riskTier === 'MEDIUM'
                            ? 'bg-amber-500/15 text-amber-300'
                            : 'bg-rose-500/15 text-rose-300'
                      }`}
                    >
                      {asset.riskTier}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
