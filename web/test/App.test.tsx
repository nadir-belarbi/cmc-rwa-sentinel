// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import type { RwaDashboardResponse } from '../src/types';

function makeMockDashboard(overrides: Partial<RwaDashboardResponse> = {}): RwaDashboardResponse {
  return {
    mode: 'demo',
    source: 'demo-fixture',
    stale: false,
    environment: 'development',
    assetTypeFilter: 'all',
    extraSymbols: [],
    totalUniverseSize: 7942,
    totalIssuersCount: 25,
    portfolioIssuerHhi: 4200,
    alerts: [
      {
        id: 'hhi-3',
        severity: 'WARNING',
        rule: 'HIGH_CONCENTRATION',
        rwaId: 3,
        symbol: 'AAPL',
        message: 'AAPL single-issuer concentration HHI 10,000 (Backed Assets)',
        metricValue: 10000
      }
    ],
    totalRwaMarketCapUsd: 7_093_511_861,
    totalRwaVolume24hUsd: 450_831_511,
    rwaShareOfCryptoPct: 0.419,
    globalMetrics: {
      totalMarketCapUsd: 1_693_547_852_205,
      totalVolume24hUsd: 83_743_034_575,
      btcDominancePct: 54.74,
      activeCryptocurrencies: 7764,
      lastUpdated: '2026-12-07T01:00:00.000Z'
    },
    budget: {
      monthlyLimit: 15_000,
      used: 0,
      remaining: 15_000,
      telemetrySource: 'local-estimate',
      lastUpdated: '2026-12-07T01:00:00.000Z'
    },
    issuers: [
      { issuerId: '6878977dcbbf471de3366e85', name: 'Backed Assets', website: 'https://assets.backed.fi/', logoUrl: null, numTokens: 1218 },
      { issuerId: '68904c24abae9b5b9fb35815', name: 'Paxos', website: 'https://paxos.com', logoUrl: null, numTokens: 2 }
    ],
    proofs: [
      {
        id: 'proof-1',
        endpoint: '/v5/real-world-assets/assets/list?limit=20',
        status: 200,
        latencyMs: 145,
        timestamp: '2026-12-07T01:00:00.000Z',
        mode: 'demo',
        source: 'demo-fixture',
        cached: false,
        creditCost: 0,
        receiptSha256: 'a'.repeat(64),
        sanitizedPayload: { status: { error_code: 0 }, key: '[REDACTED]' }
      }
    ],
    assets: [
      {
        rwaId: 1,
        symbol: 'GOLD',
        name: 'Gold',
        slug: 'gold',
        assetType: 'commodity',
        rwaRank: 1,
        hasTokens: true,
        averageTokenizedPriceUsd: 3763.77,
        tokenizedMarketCapUsd: 4_607_993_761,
        tokenizedVolume24hUsd: 273_821_292,
        tradfiReferencePriceUsd: 3760.5,
        lastUpdated: '2026-12-07T01:00:00.000Z',
        tokens: [
          { symbol: 'PAXG', name: 'PAX Gold', cryptoId: 4705, priceUsd: 3765.42, marketCapUsd: 1_684_243_368, volume24hUsd: 116_672_518, issuerId: '68904c24abae9b5b9fb35815', issuerName: 'Paxos' }
        ],
        tradfiMarkets: [{ exchangeName: 'COMEX', ticker: 'XAUUSD', marketUrl: null, priceUsd: 3760.5 }],
        info: { website: null, logoUrl: null, employees: null, founded: null, industry: 'Precious Metals', cik: null, primaryExchange: 'COMEX', aboutDescription: 'Physical gold.', metadataSource: 'demo-fixture' },
        turnoverComponent: 35.7,
        marketCapScaleComponent: 40,
        liquidityScore: 75.7,
        pegSpreadPct: 0.09,
        pegStatus: 'TIGHT_PEG',
        maxTokenDispersionPct: 0.04,
        issuerHhi: 10000,
        issuerConcentrationTier: 'CONCENTRATED',
        dominantIssuerName: 'Paxos',
        riskTier: 'LOW',
        marketSharePct: 99.2,
        rank: 1
      },
      {
        rwaId: 3,
        symbol: 'AAPL',
        name: 'Apple Inc.',
        slug: 'apple',
        assetType: 'stock',
        rwaRank: 2,
        hasTokens: true,
        averageTokenizedPriceUsd: 346.23,
        tokenizedMarketCapUsd: 34_018_100,
        tokenizedVolume24hUsd: 13_800_219,
        tradfiReferencePriceUsd: 345.1,
        lastUpdated: '2026-12-07T01:00:00.000Z',
        tokens: [
          { symbol: 'AAPLX', name: 'Apple xStock', cryptoId: 36994, priceUsd: 345.78, marketCapUsd: 12_683_056, volume24hUsd: 5_911_655, issuerId: '6878977dcbbf471de3366e85', issuerName: 'Backed Assets' }
        ],
        tradfiMarkets: [{ exchangeName: 'Nasdaq', ticker: 'AAPL', marketUrl: 'https://apple.com', priceUsd: 345.1 }],
        info: { website: 'https://apple.com', logoUrl: null, employees: 164000, founded: '1976-03-31', industry: 'Electronic Computers', cik: '0000320193', primaryExchange: 'Nasdaq', aboutDescription: 'Apple stock.', metadataSource: 'demo-fixture' },
        turnoverComponent: 60,
        marketCapScaleComponent: 18.4,
        liquidityScore: 78.4,
        pegSpreadPct: 0.33,
        pegStatus: 'TIGHT_PEG',
        maxTokenDispersionPct: 0.13,
        issuerHhi: 10000,
        issuerConcentrationTier: 'CONCENTRATED',
        dominantIssuerName: 'Backed Assets',
        riskTier: 'LOW',
        marketSharePct: 0.8,
        rank: 2
      }
    ],
    ...overrides
  };
}

describe('CMC RWA Sentinel Web UI (v5 RWA)', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('renders v5 RWA rows, Asset Detail Drawer (tokens[] + info), Issuer Dossier lookup, and Proof Drawer', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes('/api/rwa/issuers/6878977dcbbf471de3366e85')) {
        return new Response(
          JSON.stringify({
            issuer: {
              issuerId: '6878977dcbbf471de3366e85',
              name: 'Backed Assets',
              website: 'https://assets.backed.fi/',
              logoUrl: null,
              tokens: [{ name: 'Apple xStock', symbol: 'AAPLX', cryptoId: 36994, rwaId: 3 }],
              mode: 'demo',
              source: 'demo-fixture'
            },
            proofs: makeMockDashboard().proofs
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify(makeMockDashboard()), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/Demo Mode — Serving deterministic Zero-Key v5 RWA fixture data/i)).toBeTruthy();
    });

    // Click Apple Inc. row -> Asset Detail Drawer with tokens[] and SEC CIK
    fireEvent.click(screen.getByText('Apple Inc.'));
    expect(screen.getByRole('dialog', { name: 'Asset Intelligence Drawer' })).toBeTruthy();
    expect(screen.getByText('AAPLX')).toBeTruthy();
    expect(screen.getByText('0000320193')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close Asset Detail Drawer' }));

    // Click Backed Assets issuer -> fetches /api/rwa/issuers/:issuerId
    fireEvent.click(screen.getByText('Backed Assets'));
    await waitFor(() => {
      expect(screen.getByText(/Backed Assets — Issued Token Dossier/i)).toBeTruthy();
    });

    // Open Live API Proof Drawer and verify v5 endpoint + latency + [REDACTED]
    fireEvent.click(screen.getByRole('button', { name: /Live API Proof/i }));
    expect(screen.getByRole('dialog', { name: 'Live API Proof Drawer' })).toBeTruthy();
    expect(screen.getByText('/v5/real-world-assets/assets/list?limit=20')).toBeTruthy();
    expect(screen.getByText('145 ms')).toBeTruthy();
    expect(screen.getByText(/\[REDACTED\]/)).toBeTruthy();
  });

  it('renders full-width red DEMO DATA — NOT LIVE alert in production without API key', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(makeMockDashboard({ environment: 'production', mode: 'demo' })), { status: 200 }))
    );

    render(<App />);
    await waitFor(() => {
      expect(screen.getByText(/DEMO DATA — NOT LIVE/i)).toBeTruthy();
    });
  });

  it('triggers CSV export download', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(makeMockDashboard()), { status: 200 })));
    const createUrlSpy = vi.fn(() => 'blob:mock-csv');
    const revokeUrlSpy = vi.fn();
    vi.stubGlobal('URL', { ...URL, createObjectURL: createUrlSpy, revokeObjectURL: revokeUrlSpy });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    render(<App />);
    await waitFor(() => expect(screen.getByText('Apple Inc.')).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: 'CSV' }));
    expect(createUrlSpy).toHaveBeenCalledTimes(1);
    expect(revokeUrlSpy).toHaveBeenCalledTimes(1);
  });

  it('renders cold-start waking state and explicit HTTP 401 error banner without silent demo fallback', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'Upstream 401: Invalid API key' }), { status: 401 }));
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);
    await waitFor(() => expect(screen.getByText(/Server waking up/i)).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(screen.getByText(/Upstream 401: Invalid API key/i)).toBeTruthy());
  });

  it('requests ?asset_type=stock when Stock filter is clicked and opens 4-tool MCP Inspector', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(makeMockDashboard()), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);
    await waitFor(() => expect(screen.getByText('Apple Inc.')).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: 'Stock' }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith('/api/rwa/dashboard?asset_type=stock');
    });

    fireEvent.click(screen.getByRole('button', { name: /MCP Inspector/i }));
    expect(screen.getByRole('dialog', { name: 'MCP Live Inspector' })).toBeTruthy();
    expect(screen.getByText('get_rwa_issuers')).toBeTruthy();
    expect(screen.getByText('get_rwa_historical')).toBeTruthy();
  });

  it('activates 1-click Issuer Outage Fire-Drill and previews Sentinel Alert Digest', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes('/api/alerts/test')) {
        return new Response(
          JSON.stringify({ dispatched: false, alertCount: 1, preview: { content: 'Alert Digest Preview OK' } }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify(makeMockDashboard()), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);
    await waitFor(() => expect(screen.getByText('Backed Assets')).toBeTruthy());

    // Trigger 1-click Issuer Outage Fire-Drill for Backed Assets
    fireEvent.click(screen.getByRole('button', { name: 'Simulate outage for Backed Assets' }));
    expect(screen.getByText(/Issuer Outage Fire-Drill Active: Backed Assets marked OFFLINE/i)).toBeTruthy();
    expect(screen.getByText(/Frozen Cap at Risk/i)).toBeTruthy();

    // Trigger Sentinel Alert Digest preview
    fireEvent.click(screen.getByRole('button', { name: /Preview Alert Digest/i }));
    await waitFor(() => {
      expect(screen.getByText(/Alert Digest Preview OK/i)).toBeTruthy();
    });
  });
});
