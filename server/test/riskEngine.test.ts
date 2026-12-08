import { describe, expect, it } from 'vitest';
import {
  classifyRiskTier,
  computeHistoricalStats,
  computeIssuerHhi,
  computeLiquidityBreakdown,
  computeLiquidityScore,
  computePegSpread,
  computeTokenDispersion,
  evaluateSentinelAlerts,
  rankRwaAssets
} from '../src/riskEngine.js';
import type { RawRwaAsset } from '../src/types.js';

function makeAsset(overrides: Partial<RawRwaAsset> = {}): RawRwaAsset {
  return {
    rwaId: 1,
    symbol: 'GOLD',
    name: 'Gold',
    slug: 'gold',
    assetType: 'commodity',
    rwaRank: 1,
    hasTokens: true,
    averageTokenizedPriceUsd: 3760,
    tokenizedMarketCapUsd: 500_000_000,
    tokenizedVolume24hUsd: 50_000_000,
    tradfiReferencePriceUsd: 3758,
    lastUpdated: '2026-12-07T01:00:00.000Z',
    tokens: [
      {
        symbol: 'PAXG',
        name: 'PAX Gold',
        cryptoId: 4705,
        priceUsd: 3762,
        marketCapUsd: 250_000_000,
        volume24hUsd: 25_000_000,
        issuerId: '68904c24abae9b5b9fb35815',
        issuerName: 'Paxos'
      }
    ],
    tradfiMarkets: [],
    info: {
      website: null,
      logoUrl: null,
      employees: null,
      founded: null,
      industry: null,
      cik: null,
      primaryExchange: null,
      aboutDescription: null,
      metadataSource: 'demo-fixture'
    },
    ...overrides
  };
}

describe('riskEngine (CMC v5 RWA)', () => {
  it('returns 0 liquidity score when volume or market cap is zero or negative', () => {
    expect(computeLiquidityScore(0, 1_000_000)).toBe(0);
    expect(computeLiquidityScore(1_000_000, 0)).toBe(0);
    expect(computeLiquidityScore(-500, 1_000_000)).toBe(0);
  });

  it('breaks down liquidity score into turnoverComponent (0-60) and marketCapScaleComponent (0-40)', () => {
    const b = computeLiquidityBreakdown(50_000_000, 500_000_000);
    expect(b.turnoverComponent).toBe(60);
    expect(b.marketCapScaleComponent).toBeGreaterThan(25);
    expect(b.marketCapScaleComponent).toBeLessThanOrEqual(40);
    expect(b.liquidityScore).toBe(Math.min(100, Math.round((b.turnoverComponent + b.marketCapScaleComponent) * 10) / 10));
  });

  it('caps liquidity score at 100 under extreme turnover and market cap', () => {
    const score = computeLiquidityScore(10_000_000_000, 1_000_000_000_000);
    expect(score).toBeLessThanOrEqual(100);
    expect(score).toBeGreaterThan(40);
  });

  it('computes TradFi peg spread and classifies TIGHT_PEG, MILD_SPREAD, PEG_ANOMALY, and N/A', () => {
    expect(computePegSpread(100.2, 100)).toEqual({ pegSpreadPct: 0.2, pegStatus: 'TIGHT_PEG' });
    expect(computePegSpread(101.2, 100)).toEqual({ pegSpreadPct: 1.2, pegStatus: 'MILD_SPREAD' });
    expect(computePegSpread(103.5, 100)).toEqual({ pegSpreadPct: 3.5, pegStatus: 'PEG_ANOMALY' });
    expect(computePegSpread(100, null)).toEqual({ pegSpreadPct: null, pegStatus: 'N/A' });
  });

  it('computes intra-token dispersion while ignoring fractional-unit tokens (e.g. 1g vs 1oz gold)', () => {
    const dispersion = computeTokenDispersion(3763, [
      { symbol: 'PAXG', name: 'PAX Gold', cryptoId: 4705, priceUsd: 3765, marketCapUsd: 1, volume24hUsd: 1, issuerId: null, issuerName: 'Paxos' },
      { symbol: 'CGO', name: 'Comtech Gold (1g)', cryptoId: 20245, priceUsd: 121, marketCapUsd: 1, volume24hUsd: 1, issuerId: null, issuerName: 'Comtech' },
      { symbol: 'NULLTOK', name: 'Null Price', cryptoId: 999, priceUsd: null, marketCapUsd: null, volume24hUsd: null, issuerId: null, issuerName: 'Unknown Issuer' }
    ]);
    expect(dispersion).toBeLessThan(0.2);
  });

  it('classifies LOW, MEDIUM, and HIGH risk tiers at exact peg/dispersion/liquidity boundaries', () => {
    expect(classifyRiskTier(0.2, 60, 0.2)).toBe('LOW');
    expect(classifyRiskTier(0.8, 60, 0.2)).toBe('MEDIUM');
    expect(classifyRiskTier(0.1, 54.9, 0.1)).toBe('MEDIUM');
    expect(classifyRiskTier(2.5, 80, 0.1)).toBe('HIGH');
    expect(classifyRiskTier(null, 29.9, 0.1)).toBe('HIGH');
    expect(classifyRiskTier(null, 80, 3.6)).toBe('HIGH');
  });

  it('ranks assets deterministically by liquidity score then tokenized market cap', () => {
    const a = makeAsset({ rwaId: 1, symbol: 'A', tokenizedVolume24hUsd: 10_000_000, tokenizedMarketCapUsd: 100_000_000 });
    const b = makeAsset({ rwaId: 2, symbol: 'B', tokenizedVolume24hUsd: 100_000_000, tokenizedMarketCapUsd: 300_000_000 });
    const c = makeAsset({ rwaId: 3, symbol: 'C', tokenizedVolume24hUsd: 100_000_000, tokenizedMarketCapUsd: 600_000_000 });

    const ranked = rankRwaAssets([a, b, c]);
    expect(ranked.map((r) => r.symbol)).toEqual(['C', 'B', 'A']);
    expect(ranked.map((r) => r.rank)).toEqual([1, 2, 3]);
  });

  it('computes market share percentages summing to ~100%', () => {
    const whale = makeAsset({ rwaId: 1, symbol: 'WHALE', tokenizedMarketCapUsd: 99_000_000_000 });
    const minnow = makeAsset({ rwaId: 2, symbol: 'MINNOW', tokenizedMarketCapUsd: 1_000_000_000 });

    const ranked = rankRwaAssets([minnow, whale]);
    expect(ranked.find((r) => r.symbol === 'WHALE')!.marketSharePct).toBe(99);
    expect(ranked.find((r) => r.symbol === 'MINNOW')!.marketSharePct).toBe(1);
  });

  it('handles empty list and zero market cap without NaN', () => {
    expect(rankRwaAssets([])).toEqual([]);
    const zero = makeAsset({ rwaId: 9, symbol: 'ZERO', tokenizedMarketCapUsd: 0, tokenizedVolume24hUsd: 0, tradfiReferencePriceUsd: null });
    const ranked = rankRwaAssets([zero]);
    expect(ranked[0].marketSharePct).toBe(0);
    expect(ranked[0].liquidityScore).toBe(0);
    expect(ranked[0].pegStatus).toBe('N/A');
    expect(ranked[0].riskTier).toBe('HIGH');
  });

  it('handles NaN and Infinity inputs safely', () => {
    expect(computeLiquidityScore(Number.NaN, 1_000_000)).toBe(0);
    expect(computeLiquidityScore(1_000_000, Number.POSITIVE_INFINITY)).toBe(0);
    expect(classifyRiskTier(0, Number.NaN)).toBe('HIGH');
  });

  it('computes negative peg spread and flags PEG_ANOMALY below -2%', () => {
    expect(computePegSpread(97.5, 100)).toEqual({ pegSpreadPct: -2.5, pegStatus: 'PEG_ANOMALY' });
    expect(classifyRiskTier(-2.5, 90, 0)).toBe('HIGH');
  });

  it('computes HHI issuer concentration across diversified, moderate, concentrated, and empty token sets', () => {
    expect(computeIssuerHhi([]).issuerHhi).toBe(10_000);
    const single = computeIssuerHhi([
      { symbol: 'A', name: 'A', cryptoId: 1, priceUsd: 10, marketCapUsd: 100, volume24hUsd: 10, issuerId: '1', issuerName: 'Backed' }
    ]);
    expect(single).toEqual({ issuerHhi: 10_000, issuerConcentrationTier: 'CONCENTRATED', dominantIssuerName: 'Backed' });

    const fiveEqual = computeIssuerHhi(
      ['I1', 'I2', 'I3', 'I4', 'I5'].map((name, i) => ({
        symbol: `T${i}`,
        name: `T${i}`,
        cryptoId: i + 1,
        priceUsd: 10,
        marketCapUsd: 100,
        volume24hUsd: 10,
        issuerId: String(i),
        issuerName: name
      }))
    );
    expect(fiveEqual.issuerHhi).toBe(2000);
    expect(fiveEqual.issuerConcentrationTier).toBe('DIVERSIFIED');
  });

  it('computes historical period return and annualized volatility safely', () => {
    expect(computeHistoricalStats([])).toEqual({ periodReturnPct: null, annualizedVolPct: null });
    const stats = computeHistoricalStats([
      { timestamp: '2026-11-25T00:00:00.000Z', priceUsd: 100, marketCapUsd: 1_000_000, volume24hUsd: 100_000 },
      { timestamp: '2026-11-26T00:00:00.000Z', priceUsd: 102, marketCapUsd: 1_020_000, volume24hUsd: 100_000 },
      { timestamp: '2026-11-27T00:00:00.000Z', priceUsd: 105, marketCapUsd: 1_050_000, volume24hUsd: 100_000 }
    ]);
    expect(stats.periodReturnPct).toBe(5);
    expect(stats.annualizedVolPct).toBeGreaterThan(0);
  });

  it('evaluates live Sentinel alert rules for peg anomaly, HHI concentration, and low liquidity', () => {
    const ranked = rankRwaAssets([
      makeAsset({
        rwaId: 10,
        symbol: 'RISK',
        averageTokenizedPriceUsd: 105,
        tradfiReferencePriceUsd: 100,
        tokenizedMarketCapUsd: 50_000_000,
        tokenizedVolume24hUsd: 100
      })
    ]);
    const alerts = evaluateSentinelAlerts(ranked);
    expect(alerts.some((a) => a.rule === 'PEG_OR_DISPERSION' && a.severity === 'CRITICAL')).toBe(true);
    expect(alerts.some((a) => a.rule === 'HIGH_CONCENTRATION')).toBe(true);
    expect(alerts.some((a) => a.rule === 'LOW_LIQUIDITY' && a.severity === 'CRITICAL')).toBe(true);
  });
});
