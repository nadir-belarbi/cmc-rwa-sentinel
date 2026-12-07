import type { PegStatus, RankedRwaAsset, RawRwaAsset, RiskTier, RwaTokenInstance } from './types.js';

export interface LiquidityBreakdown {
  turnoverComponent: number;
  marketCapScaleComponent: number;
  liquidityScore: number;
}

export interface PegSpreadResult {
  pegSpreadPct: number | null;
  pegStatus: PegStatus;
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
 * - Tight Peg: |spread| <= 0.5%
 * - Mild Spread: 0.5% < |spread| <= 2.0%
 * - Peg Anomaly: |spread| > 2.0%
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
