import { Building2, ExternalLink, Loader2 } from 'lucide-react';
import { useState } from 'react';
import type { RwaIssuerDetail, RwaIssuerSummary } from '../types';

interface IssuersDirectoryPanelProps {
  issuers: RwaIssuerSummary[];
  totalIssuersCount: number;
  selectedIssuer: RwaIssuerDetail | null;
  loadingIssuerId: string | null;
  onSelectIssuer: (issuerId: string) => void;
}

export function IssuersDirectoryPanel({
  issuers,
  totalIssuersCount,
  selectedIssuer,
  loadingIssuerId,
  onSelectIssuer
}: IssuersDirectoryPanelProps) {
  const [showAll, setShowAll] = useState(false);
  const visibleIssuers = showAll ? issuers : issuers.slice(0, 9);

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Building2 className="h-4 w-4 text-sky-400" />
          <h2 className="text-sm font-semibold text-slate-100">
            RWA Issuer Concentration &amp; Provenance Directory
          </h2>
          <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[11px] text-slate-400">
            {totalIssuersCount} CMC v5 issuers
          </span>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-slate-500">
          <span>
            Click any issuer to fetch <code className="text-sky-300">/v5/real-world-assets/issuers</code> live
          </span>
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

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {visibleIssuers.map((issuer) => {
          const isSelected = selectedIssuer?.issuerId === issuer.issuerId;
          const isLoading = loadingIssuerId === issuer.issuerId;
          return (
            <button
              key={issuer.issuerId}
              type="button"
              onClick={() => onSelectIssuer(issuer.issuerId)}
              className={`flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-left transition ${
                isSelected
                  ? 'border-sky-500/50 bg-sky-500/10 text-sky-100'
                  : 'border-slate-800 bg-slate-950/70 text-slate-200 hover:border-slate-700'
              }`}
            >
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold">{issuer.name}</div>
                <div className="truncate font-mono text-[10px] text-slate-500">{issuer.issuerId}</div>
              </div>
              <div className="ml-2 flex shrink-0 items-center gap-1.5">
                {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />}
                <span className="rounded-full bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-emerald-300">
                  {issuer.numTokens} {issuer.numTokens === 1 ? 'token' : 'tokens'}
                </span>
              </div>
            </button>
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
