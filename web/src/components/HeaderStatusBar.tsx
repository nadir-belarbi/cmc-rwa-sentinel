import { Cpu, RefreshCw, ShieldCheck, Terminal } from 'lucide-react';
import type { DataMode, RwaDashboardResponse } from '../types';

interface HeaderStatusBarProps {
  activeMode: DataMode;
  data: RwaDashboardResponse | null;
  loading: boolean;
  onSelectMode: (mode: DataMode) => void;
  onOpenProofs: () => void;
  onOpenMcp: () => void;
  onRefresh: () => void;
}

export function HeaderStatusBar({
  activeMode,
  data,
  loading,
  onSelectMode,
  onOpenProofs,
  onOpenMcp,
  onRefresh
}: HeaderStatusBarProps) {
  const isProdDemo = data?.environment === 'production' && data.mode === 'demo';

  return (
    <>
      {isProdDemo && (
        <div
          role="alert"
          className="w-full border-b border-rose-500/50 bg-rose-600/90 px-4 py-2 text-center text-xs font-bold tracking-wide text-white"
        >
          DEMO DATA — NOT LIVE (CMC_API_KEY is not configured on this production server)
        </div>
      )}

      <header className="border-b border-slate-800 bg-slate-900/70 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight">CMC RWA Sentinel</h1>
              <p className="text-xs text-slate-400">Real World Assets Risk, Liquidity &amp; Provenance Terminal</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center rounded-lg border border-slate-800 bg-slate-950 p-1 text-xs">
              <button
                type="button"
                onClick={() => onSelectMode('demo')}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  activeMode === 'demo' ? 'bg-amber-500/20 text-amber-300' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Zero-Key Demo
              </button>
              <button
                type="button"
                onClick={() => onSelectMode('live')}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  activeMode === 'live' ? 'bg-emerald-500/20 text-emerald-300' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Live CMC API
              </button>
            </div>

            <button
              type="button"
              onClick={onOpenMcp}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-1.5 text-xs font-medium text-sky-300 hover:bg-sky-500/20"
            >
              <Cpu className="h-4 w-4" />
              MCP Inspector
            </button>

            <button
              type="button"
              onClick={onOpenProofs}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
            >
              <Terminal className="h-4 w-4" />
              Live API Proof ({data?.proofs.length ?? 0})
            </button>

            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>
      </header>
    </>
  );
}
