import { ExternalLink, Shield, X } from 'lucide-react';
import { useEffect } from 'react';
import type { RankedRwaAsset } from '../types';
import { formatAssetType, formatPct, formatUsd } from '../utils/format';

function cleanMarkdownText(raw: string): string {
  return raw.replace(/^#{1,6}\s+/gm, '').replace(/\n{3,}/g, '\n\n').trim();
}

interface AssetDetailDrawerProps {
  asset: RankedRwaAsset | null;
  onClose: () => void;
}

export function AssetDetailDrawer({ asset, onClose }: AssetDetailDrawerProps) {
  useEffect(() => {
    if (!asset) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [asset, onClose]);

  if (!asset) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm"
      role="dialog"
      aria-label="Asset Intelligence Drawer"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-2xl flex-col border-l border-slate-800 bg-slate-950 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
              <Shield className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-100">
                {asset.name} ({asset.symbol})
              </h2>
              <p className="text-xs text-slate-400">
                CMC RWA ID #{asset.rwaId} · {formatAssetType(asset.assetType)} · Rank #{asset.rwaRank}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Asset Detail Drawer"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-6 text-sm">
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
              TradFi vs. Tokenized Peg &amp; Liquidity Breakdown
            </h3>
            <div className="grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
              <div className="rounded-lg bg-slate-950 p-3">
                <p className="text-[11px] text-slate-400">Turnover (0–60)</p>
                <p className="mt-1 font-mono text-base font-bold text-sky-300">{asset.turnoverComponent.toFixed(1)}</p>
              </div>
              <div className="rounded-lg bg-slate-950 p-3">
                <p className="text-[11px] text-slate-400">MCap Scale (0–40)</p>
                <p className="mt-1 font-mono text-base font-bold text-emerald-300">
                  {asset.marketCapScaleComponent.toFixed(1)}
                </p>
              </div>
              <div className="rounded-lg bg-slate-950 p-3">
                <p className="text-[11px] text-slate-400">TradFi Peg Spread</p>
                <p className="mt-1 font-mono text-base font-bold text-amber-300">
                  {asset.pegStatus === 'N/A' ? 'N/A' : formatPct(asset.pegSpreadPct)}
                </p>
              </div>
              <div className="rounded-lg bg-slate-950 p-3">
                <p className="text-[11px] text-slate-400">Token Dispersion</p>
                <p className="mt-1 font-mono text-base font-bold text-slate-200">
                  {asset.maxTokenDispersionPct !== null ? `${asset.maxTokenDispersionPct.toFixed(2)}%` : 'N/A'}
                </p>
              </div>
            </div>
            <p className="mt-2.5 text-[11px] text-slate-500">
              Derived from CMC v5 aggregate tokenized quotes (turnover + log10 market-cap scale; not L2 order-book depth).
              Peg Status: <span className="font-mono text-slate-300">{asset.pegStatus}</span>
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
              Underlying Tokenized Instances (<code className="normal-case text-sky-300">tokens[]</code>)
            </h3>
            {asset.tokens.length === 0 ? (
              <p className="text-xs text-slate-500">No underlying token instances returned.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-800 text-[11px] text-slate-500">
                    <tr>
                      <th className="py-2 pr-3">Token</th>
                      <th className="py-2 pr-3">Issuer</th>
                      <th className="py-2 pr-3 text-right">Price</th>
                      <th className="py-2 text-right">Market Cap</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {asset.tokens.map((tok) => (
                      <tr key={`${tok.cryptoId}-${tok.symbol}`}>
                        <td className="py-2 pr-3">
                          <span className="font-mono font-semibold text-sky-300">{tok.symbol}</span>
                          <span className="ml-1.5 text-slate-400">{tok.name}</span>
                        </td>
                        <td className="py-2 pr-3 text-slate-300">{tok.issuerName}</td>
                        <td className="py-2 pr-3 text-right font-mono text-slate-200">{formatUsd(tok.priceUsd)}</td>
                        <td className="py-2 text-right font-mono text-slate-300">{formatUsd(tok.marketCapUsd)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                CMC v5 Asset Provenance (<code className="normal-case text-sky-300">/v5/real-world-assets/info</code>)
              </h3>
              <span className="rounded-full bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-300">
                {asset.info.metadataSource}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div>
                <span className="text-slate-500">Primary Exchange:</span>
                <p className="font-medium text-slate-200">{asset.info.primaryExchange ?? 'N/A'}</p>
              </div>
              <div>
                <span className="text-slate-500">Industry:</span>
                <p className="font-medium text-slate-200">{asset.info.industry ?? 'N/A'}</p>
              </div>
              <div>
                <span className="text-slate-500">Founded / Employees:</span>
                <p className="font-mono text-slate-200">
                  {asset.info.founded ?? 'N/A'} · {asset.info.employees ? asset.info.employees.toLocaleString() : 'N/A'}
                </p>
              </div>
              <div>
                <span className="text-slate-500">SEC CIK:</span>
                <p className="font-mono text-slate-200">{asset.info.cik ?? 'N/A'}</p>
              </div>
            </div>

            {asset.info.aboutDescription && (
              <p className="whitespace-pre-line text-xs leading-relaxed text-slate-300">
                {cleanMarkdownText(asset.info.aboutDescription)}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {asset.info.website && (
                <a
                  href={asset.info.website}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400 hover:underline"
                >
                  Official Website <ExternalLink className="h-3 w-3" />
                </a>
              )}
              {asset.tradfiMarkets.map((m, idx) =>
                m.marketUrl ? (
                  <a
                    key={idx}
                    href={m.marketUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-sky-400 hover:underline"
                  >
                    {m.exchangeName} ({m.ticker}) <ExternalLink className="h-3 w-3" />
                  </a>
                ) : null
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
