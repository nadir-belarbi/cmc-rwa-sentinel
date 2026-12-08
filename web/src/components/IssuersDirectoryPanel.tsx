import { AlertOctagon, Building2, ExternalLink, Loader2, Power } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { RankedRwaAsset, RwaIssuerDetail, RwaIssuerSummary } from '../types';
import { formatUsd } from '../utils/format';

interface IssuersDirectoryPanelProps {
  issuers: RwaIssuerSummary[];
  assets: RankedRwaAsset[];
  totalIssuersCount: number;
  selectedIssuer: RwaIssuerDetail | null;
  loadingIssuerId: string | null;
  offlineIssuerNames: string[];
  onToggleOfflineIssuer: (issuerName: string) => void;
  onResetOutage: () => void;
  onSelectIssuer: (issuerId: string) => void;
}

export function IssuersDirectoryPanel({
  issuers,
  assets,
  totalIssuersCount,
  selectedIssuer,
  loadingIssuerId,
  offlineIssuerNames,
  onToggleOfflineIssuer,
  onResetOutage,
  onSelectIssuer
}: IssuersDirectoryPanelProps) {
  const [showAll, setShowAll] = useState(false);
  const visibleIssuers = showAll ? issuers : issuers.slice(0, 9);

  const outageImpact = useMemo(() => {
    if (offlineIssuerNames.length === 0) return null;
    const offlineSet = new Set(offlineIssuerNames.map((n) => n.toLowerCase()));
    let frozenCapUsd = 0;
    let affectedAssets = 0;
    let totalFreezeAssets = 0;
    let survivingRouteAssets = 0;

    for (const asset of assets) {
      let assetAffected = false;
      let survivingTokens = 0;
      for (const tok of asset.tokens) {
        if (offlineSet.has(tok.issuerName.toLowerCase())) {
          assetAffected = true;
          frozenCapUsd += tok.marketCapUsd ?? 0;
        } else {
          survivingTokens++;
        }
      }
      if (assetAffected) {
        affectedAssets++;
        if (survivingTokens > 0) survivingRouteAssets++;
        else totalFreezeAssets++;
      }
    }

    return { frozenCapUsd, affectedAssets, totalFreezeAssets, survivingRouteAssets };
  }, [assets, offlineIssuerNames]);

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Building2 className="h-4 w-4 text-sky-400" />
          <h2 className="text-sm font-semibold text-slate-100">
            RWA Issuer Concentration &amp; Outage Fire-Drill Directory
          </h2>
          <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[11px] text-slate-400">
            {totalIssuersCount} CMC v5 issuers
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
          <span>
            Click issuer for <code className="text-sky-300">/v5/real-world-assets/issuers</code> or toggle Outage Fire-Drill
          </span>
          {offlineIssuerNames.length > 0 && (
            <button
              type="button"
              onClick={onResetOutage}
              className="rounded-md border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 font-semibold text-rose-200 hover:bg-rose-500/25"
            >
              Reset Fire-Drill ({offlineIssuerNames.length})
            </button>
          )}
          {issuers.length > 9 && (
            <button
              type="button"
              onClick={() => setShowAll((s) => !s)}
              className="rounded-md border border-slate-700 bg-slate-800 px-2 py-0.5 font-medium text-slate-200 hover:bg-slate-700"
            >
              {showAll ? 'Show Top 9' : `Show All ${issuers.length}`}
            </button>
          )}
        </div>
      </div>

      {outageImpact && (
        <div
          role="status"
          className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs text-rose-100"
        >
          <div className="mb-2 flex items-center gap-2 font-semibold text-rose-200">
            <AlertOctagon className="h-4 w-4 text-rose-400" />
            Issuer Outage Fire-Drill Active: {offlineIssuerNames.join(', ')} marked OFFLINE
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-lg bg-slate-950/70 p-2.5">
              <div className="text-[10px] text-slate-400">Frozen Cap at Risk</div>
              <div className="mt-0.5 font-mono text-sm font-bold text-rose-300">{formatUsd(outageImpact.frozenCapUsd)}</div>
            </div>
            <div className="rounded-lg bg-slate-950/70 p-2.5">
              <div className="text-[10px] text-slate-400">Affected RWAs</div>
              <div className="mt-0.5 font-mono text-sm font-bold text-amber-300">{outageImpact.affectedAssets}</div>
            </div>
            <div className="rounded-lg bg-slate-950/70 p-2.5">
              <div className="text-[10px] text-slate-400">With Surviving Alt Issuer</div>
              <div className="mt-0.5 font-mono text-sm font-bold text-emerald-300">
                {outageImpact.survivingRouteAssets}
              </div>
            </div>
            <div className="rounded-lg bg-slate-950/70 p-2.5">
              <div className="text-[10px] text-slate-400">Total Freeze (0 Exits)</div>
              <div className="mt-0.5 font-mono text-sm font-bold text-rose-400">{outageImpact.totalFreezeAssets}</div>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {visibleIssuers.map((issuer) => {
          const isSelected = selectedIssuer?.issuerId === issuer.issuerId;
          const isLoading = loadingIssuerId === issuer.issuerId;
          const isOffline = offlineIssuerNames.includes(issuer.name);
          return (
            <div
              key={issuer.issuerId}
              className={`flex items-center justify-between rounded-lg border px-3 py-2 transition ${
                isOffline
                  ? 'border-rose-500/50 bg-rose-950/30 text-rose-100'
                  : isSelected
                    ? 'border-sky-500/50 bg-sky-500/10 text-sky-100'
                    : 'border-slate-800 bg-slate-950/70 text-slate-200 hover:border-slate-700'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectIssuer(issuer.issuerId)}
                className="min-w-0 flex-1 text-left"
              >
                <div className="truncate text-xs font-semibold">{issuer.name}</div>
                <div className="truncate font-mono text-[10px] text-slate-500">
                  {issuer.numTokens} {issuer.numTokens === 1 ? 'token' : 'tokens'} · {issuer.issuerId.slice(0, 10)}…
                </div>
              </button>
              <div className="ml-2 flex shrink-0 items-center gap-1.5">
                {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />}
                <button
                  type="button"
                  onClick={() => onToggleOfflineIssuer(issuer.name)}
                  title={isOffline ? 'Restore issuer online' : 'Simulate issuer outage fire-drill'}
                  aria-label={`Simulate outage for ${issuer.name}`}
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-semibold transition ${
                    isOffline
                      ? 'border-rose-400/50 bg-rose-500/25 text-rose-200'
                      : 'border-slate-700 bg-slate-900 text-slate-400 hover:border-rose-500/40 hover:text-rose-300'
                  }`}
                >
                  <Power className="h-3 w-3" />
                  {isOffline ? 'OFFLINE' : 'Drill'}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {selectedIssuer && (
        <div className="mt-4 rounded-xl border border-sky-500/30 bg-slate-950/80 p-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-sky-200">{selectedIssuer.name} — Issued Token Dossier</h3>
              <p className="text-[11px] text-slate-400">
                {selectedIssuer.tokens.length} issued tokens · source: {selectedIssuer.source}
              </p>
            </div>
            {selectedIssuer.website && (
              <a
                href={selectedIssuer.website}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs text-emerald-400 hover:underline"
              >
                Issuer Website <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>

          {selectedIssuer.tokens.length === 0 ? (
            <p className="text-xs text-slate-500">No linked tokens returned for this issuer.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {selectedIssuer.tokens.slice(0, 18).map((tok) => (
                <span
                  key={`${tok.cryptoId}-${tok.symbol}`}
                  className="rounded-md border border-slate-800 bg-slate-900 px-2 py-1 text-[11px] text-slate-200"
                >
                  <span className="font-mono font-semibold text-sky-300">{tok.symbol}</span>{' '}
                  <span className="text-slate-400">({tok.name})</span>
                </span>
              ))}
              {selectedIssuer.tokens.length > 18 && (
                <span className="rounded-md bg-slate-800 px-2 py-1 text-[11px] text-slate-400">
                  +{selectedIssuer.tokens.length - 18} more
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
