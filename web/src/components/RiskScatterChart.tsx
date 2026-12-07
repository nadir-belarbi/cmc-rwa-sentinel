import { useMemo, useState } from 'react';
import type { RankedRwaAsset } from '../types';
import { formatPct, formatUsd } from '../utils/format';

interface RiskScatterChartProps {
  assets: RankedRwaAsset[];
  onSelectAsset: (asset: RankedRwaAsset) => void;
}

export function RiskScatterChart({ assets, onSelectAsset }: RiskScatterChartProps) {
  const [hovered, setHovered] = useState<RankedRwaAsset | null>(null);

  const width = 760;
  const height = 250;
  const padLeft = 48;
  const padRight = 24;
  const padTop = 26;
  const padBottom = 36;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const yMetric = (a: RankedRwaAsset) =>
    a.pegSpreadPct !== null ? Math.abs(a.pegSpreadPct) : a.maxTokenDispersionPct ?? 0;

  const maxY = Math.max(4, ...assets.map(yMetric));

  const xFor = (score: number) => padLeft + (Math.min(100, Math.max(0, score)) / 100) * plotW;
  const yFor = (val: number) => padTop + plotH - (Math.min(maxY, Math.max(0, val)) / maxY) * plotH;

  const colorFor = (tier: RankedRwaAsset['riskTier']) =>
    tier === 'LOW' ? '#34d399' : tier === 'MEDIUM' ? '#fbbf24' : '#fb7185';

  // Greedy collision-free label placement so high-density clusters never overlap
  const nodes = useMemo(() => {
    const placedLabels: Array<{ x: number; y: number }> = [];
    return assets.map((asset) => {
      const cx = xFor(asset.liquidityScore);
      const cy = yFor(yMetric(asset));
      const r = Math.min(10, Math.max(4.5, Math.log10(Math.max(1, asset.tokenizedMarketCapUsd / 1_000_000)) * 2.2));
      const ly = cy - r - 4;
      const collides = placedLabels.some((p) => Math.abs(p.x - cx) < 38 && Math.abs(p.y - ly) < 13);
      const showLabel = !collides && ly > padTop + 10;
      if (showLabel) placedLabels.push({ x: cx, y: ly });
      return { asset, cx, cy, r, ly, showLabel };
    });
  }, [assets, maxY]);

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">Peg Spread &amp; Dispersion vs. Liquidity Quadrant</h2>
          <p className="text-xs text-slate-400">
            X-axis: Liquidity Score (turnover + market-cap scale) · Y-axis: |TradFi Peg Spread %| or Intra-Token Dispersion % · Hover any node for details
          </p>
        </div>
        {hovered && (
          <div className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1 text-xs text-slate-200">
            <span className="font-semibold">{hovered.symbol}</span> · Liq {hovered.liquidityScore.toFixed(1)} · Disp/Spread{' '}
            {hovered.pegSpreadPct !== null
              ? formatPct(hovered.pegSpreadPct)
              : hovered.maxTokenDispersionPct !== null
                ? `${hovered.maxTokenDispersionPct.toFixed(2)}%`
                : 'N/A'}{' '}
            · MCap {formatUsd(hovered.tokenizedMarketCapUsd)}
          </div>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-60 w-full select-none"
        role="img"
        aria-label="RWA Risk vs Liquidity Quadrant Chart"
      >
        <line x1={xFor(55)} y1={padTop} x2={xFor(55)} y2={padTop + plotH} stroke="#334155" strokeDasharray="4 4" />
        <line x1={padLeft} y1={yFor(0.5)} x2={padLeft + plotW} y2={yFor(0.5)} stroke="#334155" strokeDasharray="4 4" />
        <line x1={padLeft} y1={padTop + plotH} x2={padLeft + plotW} y2={padTop + plotH} stroke="#475569" />
        <line x1={padLeft} y1={padTop} x2={padLeft} y2={padTop + plotH} stroke="#475569" />

        <text x={padLeft + plotW - 4} y={padTop - 8} textAnchor="end" fill="#64748b" fontSize="10">
          High Liquidity / Tight Peg →
        </text>
        <text x={padLeft + 4} y={padTop - 8} fill="#64748b" fontSize="10">
          ← Low Liquidity / Watchlist
        </text>
        <text x={padLeft + plotW / 2} y={height - 8} textAnchor="middle" fill="#94a3b8" fontSize="10">
          Liquidity Score (0 – 100)
        </text>
        <text
          x={14}
          y={padTop + plotH / 2}
          textAnchor="middle"
          fill="#94a3b8"
          fontSize="10"
          transform={`rotate(-90 14 ${padTop + plotH / 2})`}
        >
          |Spread / Disp %|
        </text>

        {nodes.map(({ asset, cx, cy, r, ly, showLabel }) => (
          <g
            key={asset.rwaId}
            className="cursor-pointer"
            onClick={() => onSelectAsset(asset)}
            onMouseEnter={() => setHovered(asset)}
            onMouseLeave={() => setHovered(null)}
          >
            <circle cx={cx} cy={cy} r={r} fill={colorFor(asset.riskTier)} fillOpacity={0.82} stroke="#0f172a" strokeWidth={1.5} />
            {(showLabel || hovered?.rwaId === asset.rwaId) && (
              <text x={cx} y={ly} textAnchor="middle" fill="#e2e8f0" fontSize="9.5" fontWeight="600">
                {asset.symbol}
              </text>
            )}
          </g>
        ))}
      </svg>
    </section>
  );
}
