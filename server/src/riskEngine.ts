import type {
  ConcentrationTier,
  PegStatus,
  RankedRwaAsset,
  RawRwaAsset,
  RiskTier,
  RwaHistoricalPoint,
  RwaTokenInstance,
  SentinelAlertItem
} from './types.js';

export interface LiquidityBreakdown {
  turnoverComponent: number;
  marketCapScaleComponent: number;
  liquidityScore: number;
}

export interface PegSpreadResult {
  pegSpreadPct: number | null;
  pegStatus: PegStatus;
}

export interface IssuerHhiResult {
  issuerHhi: number;
  issuerConcentrationTier: ConcentrationTier;
  dominantIssuerName: string | null;
}

export interface HistoricalStats {
  periodReturnPct: number | null;
  annualizedVolPct: number | null;
}

/**
 * Computes a deterministic 0-100 liquidity proxy from CoinMarketCap v5 RWA aggregate quote metrics:
 * - Turnover component (0-60 pts): 24h tokenized volume / tokenized market cap ratio (scaled x600, capped at 60).
 * - Market-cap scale component (0-40 pts): log10-scaled tokenized USD market cap above $1M (not order-book depth).
 */
export function computeLiquidityBreakdown(volume24hUsd: number, marketCapUsd: number): LiquidityBreakdown {
  if (!Number.isFinite(volume24hUsd) || !Number.isFinite(marketCapUsd) || marketCapUsd <= 0 || volume24hUsd <= 0) {
    return { turnoverComponent: 0, marketCapScaleComponent: 0, liquidityScore: 0 };
  }
  const turnoverRatio = volume24hUsd / marketCapUsd;
  const turnoverComponent = Math.round(Math.min(60, turnoverRatio * 600) * 10) / 10;
  const marketCapScaleComponent =
    Math.round(Math.min(40, Math.log10(Math.max(1, marketCapUsd / 1_000_000)) * 12) * 10) / 10;
  const liquidityScore = Math.min(100, Math.round((turnoverComponent + marketCapScaleComponent) * 10) / 10);
  return { turnoverComponent, marketCapScaleComponent, liquidityScore };
}

export function computeLiquidityScore(volume24hUsd: number, marketCapUsd: number): number {
  return computeLiquidityBreakdown(volume24hUsd, marketCapUsd).liquidityScore;
}

/**
 * Compares aggregate tokenized RWA price against TradFi reference price when available.
 */
export function computePegSpread(tokenizedPriceUsd: number, tradfiPriceUsd: number | null): PegSpreadResult {
  if (
    tradfiPriceUsd === null ||
    !Number.isFinite(tradfiPriceUsd) ||
    tradfiPriceUsd <= 0 ||
    !Number.isFinite(tokenizedPriceUsd) ||
    tokenizedPriceUsd <= 0
  ) {
    return { pegSpreadPct: null, pegStatus: 'N/A' };
  }
  const spreadPct = Math.round(((tokenizedPriceUsd - tradfiPriceUsd) / tradfiPriceUsd) * 10_000) / 100;
  const absSpread = Math.abs(spreadPct);
  if (absSpread <= 0.5) return { pegSpreadPct: spreadPct, pegStatus: 'TIGHT_PEG' };
  if (absSpread <= 2.0) return { pegSpreadPct: spreadPct, pegStatus: 'MILD_SPREAD' };
  return { pegSpreadPct: spreadPct, pegStatus: 'PEG_ANOMALY' };
}

/**
 * Computes max percentage dispersion of underlying parity tokens vs. aggregate tokenized price.
 * Filters out fractional-unit tokens (e.g. 1g vs 1oz gold) outside a 0.2x-5x scale band.
 */
export function computeTokenDispersion(
  averageTokenizedPriceUsd: number,
  tokens: readonly RwaTokenInstance[]
): number | null {
  if (!Number.isFinite(averageTokenizedPriceUsd) || averageTokenizedPriceUsd <= 0) return null;
  let maxDispersion: number | null = null;
  for (const token of tokens) {
    if (token.priceUsd === null || !Number.isFinite(token.priceUsd) || token.priceUsd <= 0) continue;
    const ratio = token.priceUsd / averageTokenizedPriceUsd;
    if (ratio < 0.2 || ratio > 5) continue;
    const dispersion = Math.abs((token.priceUsd - averageTokenizedPriceUsd) / averageTokenizedPriceUsd) * 100;
    if (maxDispersion === null || dispersion > maxDispersion) {
      maxDispersion = Math.round(dispersion * 100) / 100;
    }
  }
  return maxDispersion;
}

/**
 * Computes Herfindahl-Hirschman Index (0-10,000) of issuer concentration across underlying tokens.
 * Uses market cap weights when available, falling back to equal-weight token counts.
 */
export function computeIssuerHhi(tokens: readonly RwaTokenInstance[]): IssuerHhiResult {
  if (tokens.length === 0) {
    return { issuerHhi: 10_000, issuerConcentrationTier: 'CONCENTRATED', dominantIssuerName: null };
  }

  const byIssuerCap = new Map<string, number>();
  let totalCap = 0;
  for (const t of tokens) {
    const cap = t.marketCapUsd !== null && Number.isFinite(t.marketCapUsd) && t.marketCapUsd > 0 ? t.marketCapUsd : 0;
    if (cap > 0) {
      byIssuerCap.set(t.issuerName, (byIssuerCap.get(t.issuerName) ?? 0) + cap);
      totalCap += cap;
    }
  }

  const weights = new Map<string, number>();
  if (totalCap > 0) {
    for (const [issuer, cap] of byIssuerCap.entries()) {
      weights.set(issuer, cap / totalCap);
    }
  } else {
    for (const t of tokens) {
      weights.set(t.issuerName, (weights.get(t.issuerName) ?? 0) + 1 / tokens.length);
    }
  }

  let hhi = 0;
  let dominantIssuerName: string | null = null;
  let maxShare = -1;
  for (const [issuer, share] of weights.entries()) {
    hhi += (share * 100) ** 2;
    if (share > maxShare) {
      maxShare = share;
      dominantIssuerName = issuer;
    }
  }

  const roundedHhi = Math.min(10_000, Math.round(hhi));
  const issuerConcentrationTier: ConcentrationTier =
    roundedHhi < 2500 ? 'DIVERSIFIED' : roundedHhi <= 5000 ? 'MODERATE' : 'CONCENTRATED';

  return { issuerHhi: roundedHhi, issuerConcentrationTier, dominantIssuerName };
}

/**
 * Computes period return % and annualized daily volatility % from historical daily points.
 */
export function computeHistoricalStats(points: readonly RwaHistoricalPoint[]): HistoricalStats {
  const valid = points.filter((p) => Number.isFinite(p.priceUsd) && p.priceUsd > 0);
  if (valid.length < 2) {
    return { periodReturnPct: null, annualizedVolPct: null };
  }

  const first = valid[0].priceUsd;
  const last = valid[valid.length - 1].priceUsd;
  const periodReturnPct = Math.round(((last - first) / first) * 10_000) / 100;

  const logReturns: number[] = [];
  for (let i = 1; i < valid.length; i++) {
    logReturns.push(Math.log(valid[i].priceUsd / valid[i - 1].priceUsd));
  }
  const mean = logReturns.reduce((s, r) => s + r, 0) / logReturns.length;
  const variance = logReturns.reduce((s, r) => s + (r - mean) ** 2, 0) / logReturns.length;
  const annualizedVolPct = Math.round(Math.sqrt(variance) * Math.sqrt(365) * 10_000) / 100;

  return { periodReturnPct, annualizedVolPct };
}

/**
 * Classifies risk tier from TradFi peg spread, intra-token dispersion, and liquidity score.
 */
export function classifyRiskTier(
  pegSpreadPct: number | null,
  liquidityScore: number,
  tokenDispersionPct: number | null = null
): RiskTier {
  if (!Number.isFinite(liquidityScore)) return 'HIGH';
  const absSpread = pegSpreadPct !== null && Number.isFinite(pegSpreadPct) ? Math.abs(pegSpreadPct) : 0;
  const absDisp = tokenDispersionPct !== null && Number.isFinite(tokenDispersionPct) ? Math.abs(tokenDispersionPct) : 0;

  if (liquidityScore < 30 || absSpread > 2.0 || absDisp >= 3.5) return 'HIGH';
  if (liquidityScore < 55 || absSpread > 0.5 || absDisp >= 1.25) return 'MEDIUM';
  return 'LOW';
}

/**
 * Evaluates live deterministic Sentinel alert rules across ranked RWA assets.
 */
export function evaluateSentinelAlerts(assets: readonly RankedRwaAsset[]): SentinelAlertItem[] {
  const alerts: SentinelAlertItem[] = [];

  for (const a of assets) {
    if (a.pegSpreadPct !== null && Math.abs(a.pegSpreadPct) > 1.5) {
      alerts.push({
        id: `peg-${a.rwaId}`,
        severity: Math.abs(a.pegSpreadPct) > 2.0 ? 'CRITICAL' : 'WARNING',
        rule: 'PEG_OR_DISPERSION',
        rwaId: a.rwaId,
        symbol: a.symbol,
        message: `${a.symbol} TradFi peg spread is ${a.pegSpreadPct > 0 ? '+' : ''}${a.pegSpreadPct.toFixed(2)}%`,
        metricValue: a.pegSpreadPct
      });
    } else if (a.maxTokenDispersionPct !== null && a.maxTokenDispersionPct >= 1.5) {
      alerts.push({
        id: `disp-${a.rwaId}`,
        severity: a.maxTokenDispersionPct >= 3.5 ? 'CRITICAL' : 'WARNING',
        rule: 'PEG_OR_DISPERSION',
        rwaId: a.rwaId,
        symbol: a.symbol,
        message: `${a.symbol} cross-issuer token dispersion reached ±${a.maxTokenDispersionPct.toFixed(2)}%`,
        metricValue: a.maxTokenDispersionPct
      });
    }

    if (a.issuerHhi >= 8000 && a.tokenizedMarketCapUsd >= 10_000_000) {
      alerts.push({
        id: `hhi-${a.rwaId}`,
        severity: 'WARNING',
        rule: 'HIGH_CONCENTRATION',
        rwaId: a.rwaId,
        symbol: a.symbol,
        message: `${a.symbol} single-issuer concentration HHI ${a.issuerHhi.toLocaleString()} (${a.dominantIssuerName ?? 'Unknown'})`,
        metricValue: a.issuerHhi
      });
    }

    if (a.liquidityScore < 30 && a.tokenizedMarketCapUsd > 0) {
      alerts.push({
        id: `liq-${a.rwaId}`,
        severity: 'CRITICAL',
        rule: 'LOW_LIQUIDITY',
        rwaId: a.rwaId,
        symbol: a.symbol,
        message: `${a.symbol} liquidity score dropped to ${a.liquidityScore.toFixed(1)}/100`,
        metricValue: a.liquidityScore
      });
    }
  }

  return alerts.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'CRITICAL' ? -1 : 1)).slice(0, 12);
}

/**
 * Ranks tokenized RWA assets by liquidity score descending (tie-breaker: tokenized market cap).
 */
export function rankRwaAssets(assets: RawRwaAsset[]): RankedRwaAsset[] {
  const totalMarketCap = assets.reduce((sum, item) => sum + Math.max(0, item.tokenizedMarketCapUsd), 0);

  const enriched = assets.map((asset) => {
    const { turnoverComponent, marketCapScaleComponent, liquidityScore } = computeLiquidityBreakdown(
      asset.tokenizedVolume24hUsd,
      asset.tokenizedMarketCapUsd
    );
    const { pegSpreadPct, pegStatus } = computePegSpread(asset.averageTokenizedPriceUsd, asset.tradfiReferencePriceUsd);
    const maxTokenDispersionPct = computeTokenDispersion(asset.averageTokenizedPriceUsd, asset.tokens);
    const { issuerHhi, issuerConcentrationTier, dominantIssuerName } = computeIssuerHhi(asset.tokens);
    const riskTier = classifyRiskTier(pegSpreadPct, liquidityScore, maxTokenDispersionPct);
    const marketSharePct =
      totalMarketCap > 0
        ? Math.round((Math.max(0, asset.tokenizedMarketCapUsd) / totalMarketCap) * 10_000) / 100
        : 0;

    return {
      ...asset,
      turnoverComponent,
      marketCapScaleComponent,
      liquidityScore,
      pegSpreadPct,
      pegStatus,
      maxTokenDispersionPct,
      issuerHhi,
      issuerConcentrationTier,
      dominantIssuerName,
      riskTier,
      marketSharePct,
      rank: 0
    };
  });

  enriched.sort((a, b) => b.liquidityScore - a.liquidityScore || b.tokenizedMarketCapUsd - a.tokenizedMarketCapUsd);

  return enriched.map((asset, index) => ({
    ...asset,
    rank: index + 1
  }));
}
