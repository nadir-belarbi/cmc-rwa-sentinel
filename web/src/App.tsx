import { useCallback, useEffect, useMemo, useState } from 'react';
import { ApiProofDrawer } from './components/ApiProofDrawer';
import { AssetDetailDrawer } from './components/AssetDetailDrawer';
import { CategoryBreakdownBar } from './components/CategoryBreakdownBar';
import { HeaderStatusBar } from './components/HeaderStatusBar';
import { IssuersDirectoryPanel } from './components/IssuersDirectoryPanel';
import { McpLiveInspector } from './components/McpLiveInspector';
import { RiskScatterChart } from './components/RiskScatterChart';
import { RwaRankingsTable } from './components/RwaRankingsTable';
import { SentinelAlertsPanel } from './components/SentinelAlertsPanel';
import type {
  ApiProofRecord,
  DataMode,
  RankedRwaAsset,
  RiskTier,
  RwaAssetType,
  RwaDashboardResponse,
  RwaIssuerDetail
} from './types';
import { formatUsd } from './utils/format';

export default function App() {
  const [data, setData] = useState<RwaDashboardResponse | null>(null);
  const [preferredMode, setPreferredMode] = useState<DataMode | null>(null);
  const [assetTypeFilter, setAssetTypeFilter] = useState<RwaAssetType | 'all'>('all');
  const [extraSymbolsQuery, setExtraSymbolsQuery] = useState('');
  const [riskFilter, setRiskFilter] = useState<RiskTier | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedAsset, setSelectedAsset] = useState<RankedRwaAsset | null>(null);
  const [selectedIssuer, setSelectedIssuer] = useState<RwaIssuerDetail | null>(null);
  const [loadingIssuerId, setLoadingIssuerId] = useState<string | null>(null);
  const [offlineIssuerNames, setOfflineIssuerNames] = useState<string[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mcpOpen, setMcpOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [serverWaking, setServerWaking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeMode: DataMode = preferredMode ?? data?.mode ?? 'demo';

  const loadDashboard = useCallback(
    async (targetMode: DataMode | null, targetAssetType: RwaAssetType | 'all', extraSymbols: string) => {
      setLoading(true);
      setError(null);
      setServerWaking(false);
      try {
        const params = new URLSearchParams();
        if (targetMode) params.set('mode', targetMode);
        if (targetAssetType !== 'all') params.set('asset_type', targetAssetType);
        if (extraSymbols.trim()) params.set('extraSymbols', extraSymbols.trim());
        const query = params.toString();
        const url = query ? `/api/rwa/dashboard?${query}` : '/api/rwa/dashboard';
        const res = await fetch(url);
        const json = (await res.json()) as RwaDashboardResponse & { error?: string };
        if (!res.ok) {
          throw new Error(json.error ?? `HTTP ${res.status}`);
        }
        setData(json);
      } catch (err) {
        if (err instanceof TypeError) {
          setServerWaking(true);
          setError('Server waking up or unreachable. Free-tier cold starts can take up to 30 seconds — click Retry.');
        } else {
          setError(err instanceof Error ? err.message : 'Failed to load RWA data');
        }
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void loadDashboard(preferredMode, assetTypeFilter, extraSymbolsQuery);
  }, [loadDashboard, preferredMode, assetTypeFilter, extraSymbolsQuery]);

  const handleProofsUpdated = useCallback((proofs: ApiProofRecord[]) => {
    setData((prev) => (prev ? { ...prev, proofs } : prev));
  }, []);

  const handleSelectIssuer = useCallback(
    async (issuerId: string) => {
      setLoadingIssuerId(issuerId);
      setError(null);
      try {
        const modeParam = preferredMode ? `?mode=${preferredMode}` : '';
        const res = await fetch(`/api/rwa/issuers/${encodeURIComponent(issuerId)}${modeParam}`);
        const json = (await res.json()) as { issuer?: RwaIssuerDetail; proofs?: ApiProofRecord[]; error?: string };
        if (!res.ok || !json.issuer) {
          throw new Error(json.error ?? `HTTP ${res.status}`);
        }
        setSelectedIssuer(json.issuer);
        if (json.proofs) {
          handleProofsUpdated(json.proofs);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load issuer dossier');
      } finally {
        setLoadingIssuerId(null);
      }
    },
    [preferredMode, handleProofsUpdated]
  );

  const handleToggleOfflineIssuer = useCallback((issuerName: string) => {
    setOfflineIssuerNames((prev) =>
      prev.includes(issuerName) ? prev.filter((n) => n !== issuerName) : [...prev, issuerName]
    );
  }, []);

  const filteredAssets = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.assets.filter((a) => {
      if (riskFilter !== 'ALL' && a.riskTier !== riskFilter) return false;
      if (q && !a.symbol.toLowerCase().includes(q) && !a.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [data, riskFilter, searchQuery]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <HeaderStatusBar
        activeMode={activeMode}
        data={data}
        loading={loading}
        onSelectMode={(m) => setPreferredMode(m)}
        onOpenProofs={() => setDrawerOpen(true)}
        onOpenMcp={() => setMcpOpen(true)}
        onRefresh={() => void loadDashboard(preferredMode, assetTypeFilter, extraSymbolsQuery)}
      />

      <main className="mx-auto max-w-7xl space-y-6 px-6 py-6">
        {data && (
          <div
            className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs ${
              data.mode === 'live'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-200'
            }`}
          >
            <span className="font-medium">
              {data.mode === 'live'
                ? data.stale
                  ? 'Live Mode (Stale Cache) — Serving last cached CoinMarketCap v5 RWA snapshot while credit budget recovers'
                  : `Live Mode — Connected to CoinMarketCap v5 Real World Assets API (${data.totalUniverseSize.toLocaleString()} indexed RWAs)`
                : 'Demo Mode — Serving deterministic Zero-Key v5 RWA fixture data (configure CMC_API_KEY for Live Mode)'}
            </span>
            <span className="font-mono opacity-80">
              source: {data.source} · portfolio HHI: {data.portfolioIssuerHhi.toLocaleString()} · budget: {data.budget.telemetrySource}
            </span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
          >
            <span>{serverWaking ? `Server waking up: ${error}` : error}</span>
            <button
              type="button"
              onClick={() => void loadDashboard(preferredMode, assetTypeFilter, extraSymbolsQuery)}
              className="rounded-lg border border-rose-400/40 bg-rose-500/20 px-3 py-1 text-xs font-semibold text-rose-100 hover:bg-rose-500/30"
            >
              Retry
            </button>
          </div>
        )}

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {loading && !data ? (
            Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-24 animate-pulse rounded-xl border border-slate-800 bg-slate-900/60 p-4" />
            ))
          ) : (
            <>
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                <p className="text-xs text-slate-400">Tokenized RWA Market Cap</p>
                <p className="mt-1 text-2xl font-bold">{data ? formatUsd(data.totalRwaMarketCapUsd) : '—'}</p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {data ? `${data.rwaShareOfCryptoPct.toFixed(3)}% of global crypto cap` : ''}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                <p className="text-xs text-slate-400">24h Tokenized Volume</p>
                <p className="mt-1 text-2xl font-bold">{data ? formatUsd(data.totalRwaVolume24hUsd) : '—'}</p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {data ? `${data.totalUniverseSize.toLocaleString()} RWAs · ${data.totalIssuersCount} issuers` : ''}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                <p className="text-xs text-slate-400">Global Market Cap / BTC Dom</p>
                <p className="mt-1 text-2xl font-bold">
                  {data
                    ? `${formatUsd(data.globalMetrics.totalMarketCapUsd)} · ${data.globalMetrics.btcDominancePct.toFixed(1)}%`
                    : '—'}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {data ? `Portfolio Issuer HHI: ${data.portfolioIssuerHhi.toLocaleString()}` : ''}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                <p className="text-xs text-slate-400">CMC API Credit Budget</p>
                <p className="mt-1 text-2xl font-bold">
                  {data ? `${data.budget.remaining.toLocaleString()} / ${data.budget.monthlyLimit.toLocaleString()}` : '—'}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {data ? `Source: ${data.budget.telemetrySource}` : ''}
                </p>
              </div>
            </>
          )}
        </section>

        {data && <SentinelAlertsPanel alerts={data.alerts} activeMode={activeMode} />}
        {data && <CategoryBreakdownBar assets={data.assets} />}
        {data && <RiskScatterChart assets={filteredAssets} onSelectAsset={(a) => setSelectedAsset(a)} />}

        <RwaRankingsTable
          assets={filteredAssets}
          assetTypeFilter={assetTypeFilter}
          riskFilter={riskFilter}
          searchQuery={searchQuery}
          extraSymbols={data?.extraSymbols ?? []}
          onAssetTypeChange={(t) => setAssetTypeFilter(t)}
          onRiskChange={setRiskFilter}
          onSearchChange={setSearchQuery}
          onApplyExtraSymbols={(s) => setExtraSymbolsQuery(s)}
          onSelectAsset={(a) => setSelectedAsset(a)}
        />

        {data && (
          <IssuersDirectoryPanel
            issuers={data.issuers}
            assets={data.assets}
            totalIssuersCount={data.totalIssuersCount}
            selectedIssuer={selectedIssuer}
            loadingIssuerId={loadingIssuerId}
            offlineIssuerNames={offlineIssuerNames}
            onToggleOfflineIssuer={handleToggleOfflineIssuer}
            onResetOutage={() => setOfflineIssuerNames([])}
            onSelectIssuer={(id) => void handleSelectIssuer(id)}
          />
        )}
      </main>

      <AssetDetailDrawer
        asset={selectedAsset}
        activeMode={activeMode}
        onProofsUpdated={handleProofsUpdated}
        onClose={() => setSelectedAsset(null)}
      />
      <McpLiveInspector open={mcpOpen} activeMode={activeMode} onClose={() => setMcpOpen(false)} />
      <ApiProofDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} proofs={data?.proofs ?? []} />
    </div>
  );
}
