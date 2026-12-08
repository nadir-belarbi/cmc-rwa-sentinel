import { rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { CmcApiError, CmcClient, sanitizeExtraSymbols, sanitizeIssuerId, toFiniteNumber } from '../src/cmcClient.js';

describe('CmcClient (CMC v5 RWA)', () => {
  it('defaults to demo mode with v5 RWA fixtures covering all 6 asset types when API key is missing', async () => {
    const client = new CmcClient({ apiKey: '' });
    expect(client.hasApiKey()).toBe(false);
    expect(client.resolveMode()).toBe('demo');

    const res = await client.fetchRwaAssets();
    expect(res.mode).toBe('demo');
    expect(res.source).toBe('demo-fixture');
    expect(res.assets.length).toBe(8);
    expect(res.totalUniverseSize).toBe(7942);
    expect(client.getProofs()[0].source).toBe('demo-fixture');
  });

  it('filters demo assets by official asset_type', async () => {
    const client = new CmcClient({ apiKey: '' });
    const stocks = await client.fetchRwaAssets({ assetType: 'stock' });
    expect(stocks.assets.every((a) => a.assetType === 'stock')).toBe(true);
    expect(stocks.assets.length).toBe(3);
  });

  it('defaults to live mode when API key is present', () => {
    const client = new CmcClient({ apiKey: 'live-key-abc' });
    expect(client.hasApiKey()).toBe(true);
    expect(client.resolveMode()).toBe('live');
    expect(client.resolveMode('demo')).toBe('demo');
  });

  it('throws CmcApiError when live mode is explicitly requested without an API key', async () => {
    const client = new CmcClient({ apiKey: '' });
    await expect(client.fetchGlobalMetrics('live')).rejects.toThrow(CmcApiError);
  });

  it('sanitizes extraSymbols and issuerId strictly', () => {
    expect(sanitizeExtraSymbols(' gold, aapl , GOLD ')).toEqual(['GOLD', 'AAPL']);
    expect(() => sanitizeExtraSymbols('A,B,C,D')).toThrow(CmcApiError);
    expect(() => sanitizeExtraSymbols('BAD$SYM')).toThrow(CmcApiError);
    expect(sanitizeIssuerId('6878977dcbbf471de3366e85')).toBe('6878977dcbbf471de3366e85');
    expect(() => sanitizeIssuerId('../etc/passwd')).toThrow(CmcApiError);
  });

  it('guards null issuer_name, null token prices, and nullable equity info fields in v5 payloads', async () => {
    const mockFetch = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes('/v5/real-world-assets/assets/list')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            status: { credit_count: 1 },
            data: {
              total_size: 7942,
              has_more: true,
              rwa_assets: [
                {
                  rwa_id: 3,
                  symbol: 'AAPL',
                  name: 'Apple Inc.',
                  slug: 'apple',
                  asset_type: 'stock',
                  rwa_rank: 2,
                  has_tokens: true,
                  average_tokenized_price: 346.23,
                  tokenized_market_cap: 34_018_100,
                  tokenized_volume_24h: 13_800_219
                }
              ]
            }
          })
        };
      }
      if (url.includes('/v5/real-world-assets/quotes/latest')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            status: { credit_count: 1 },
            data: {
              rwa_assets: [
                {
                  rwa_id: 3,
                  symbol: 'AAPL',
                  name: 'Apple Inc.',
                  asset_type: 'stock',
                  average_tokenized_price: 346.23,
                  tokenized_market_cap: 34_018_100,
                  tokenized_volume_24h: 13_800_219,
                  tokens: [
                    { symbol: 'AAPL.D', name: 'Dinari AAPL', crypto_id: 28624, price: null, market_cap: null, volume_24h: null, issuer_id: null, issuer_name: null }
                  ],
                  tradfi_markets: [{ exchange: { name: 'Nasdaq' }, ticker: 'AAPL', market_url: 'https://apple.com' }]
                }
              ]
            }
          })
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          status: { credit_count: 1 },
          data: {
            rwa_assets: [
              { rwa_id: 3, website: 'https://apple.com', employees: 164000, founded: '1976-03-31', industry: 'Electronic Computers', cik: '0000320193', primary_exchange: 'Nasdaq', about: { description: 'Apple description' } }
            ]
          }
        })
      };
    }) as unknown as typeof fetch;

    const client = new CmcClient({ apiKey: 'v5-key', fetcher: mockFetch });
    const res = await client.fetchRwaAssets();
    expect(res.mode).toBe('live');
    expect(res.source).toBe('coinmarketcap-v5-rwa');
    expect(res.assets[0].tokens[0].issuerName).toBe('Unknown Issuer');
    expect(res.assets[0].tokens[0].priceUsd).toBeNull();
    expect(res.assets[0].info.primaryExchange).toBe('Nasdaq');
    expect(res.assets[0].info.cik).toBe('0000320193');
    expect(res.assets[0].info.metadataSource).toBe('cmc-v5-info');
  });

  it('resolves extraSymbols via 0-credit /v5/real-world-assets/map and merges into quotes', async () => {
    const calledUrls: string[] = [];
    const mockFetch = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      calledUrls.push(url);
      if (url.includes('/v5/real-world-assets/assets/list')) {
        return { ok: true, status: 200, json: async () => ({ status: { credit_count: 1 }, data: { total_size: 7942, rwa_assets: [{ rwa_id: 1, symbol: 'GOLD', name: 'Gold', asset_type: 'commodity' }] } }) };
      }
      if (url.includes('/v5/real-world-assets/map')) {
        return { ok: true, status: 200, json: async () => ({ status: { credit_count: 0 }, data: { rwa_assets: [{ rwa_id: 2, symbol: 'NVDA', name: 'Nvidia Corp', asset_type: 'stock' }] } }) };
      }
      if (url.includes('/v5/real-world-assets/quotes/latest')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            status: { credit_count: 1 },
            data: {
              rwa_assets: [
                { rwa_id: 1, symbol: 'GOLD', name: 'Gold', asset_type: 'commodity', average_tokenized_price: 3763, tokenized_market_cap: 4_600_000_000, tokenized_volume_24h: 270_000_000, tokens: [] },
                { rwa_id: 2, symbol: 'NVDA', name: 'Nvidia Corp', asset_type: 'stock', average_tokenized_price: 184, tokenized_market_cap: 50_000_000, tokenized_volume_24h: 20_000_000, tokens: [] }
              ]
            }
          })
        };
      }
      return { ok: true, status: 200, json: async () => ({ status: { credit_count: 1 }, data: { rwa_assets: [] } }) };
    }) as unknown as typeof fetch;

    const client = new CmcClient({ apiKey: 'map-key', fetcher: mockFetch });
    const res = await client.fetchRwaAssets({ extraSymbols: ['NVDA'] });
    expect(calledUrls.some((u) => u.includes('/v5/real-world-assets/map?symbol=NVDA'))).toBe(true);
    expect(res.assets.map((a) => a.symbol)).toEqual(['GOLD', 'NVDA']);
  });

  it('degrades /v5/real-world-assets/info gracefully on HTTP 403 while keeping live quotes intact', async () => {
    const mockFetch = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes('/v5/real-world-assets/info')) {
        return { ok: false, status: 403, text: async () => JSON.stringify({ status: { error_code: 1006, error_message: 'Plan restricted' } }) };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          status: { credit_count: 1 },
          data: { rwa_assets: [{ rwa_id: 1, symbol: 'GOLD', name: 'Gold', asset_type: 'commodity', average_tokenized_price: 3763, tokenized_market_cap: 4_600_000_000, tokenized_volume_24h: 270_000_000 }] }
        })
      };
    }) as unknown as typeof fetch;

    const client = new CmcClient({ apiKey: 'info-403-key', fetcher: mockFetch });
    const res = await client.fetchRwaAssets();
    expect(res.mode).toBe('live');
    expect(res.assets[0].info.metadataSource).toBe('unavailable');
    expect(client.getProofs().some((p) => p.endpoint.includes('/v5/real-world-assets/info') && p.status === 403)).toBe(true);
  });

  it('fetches /v5/real-world-assets/issuers/list and single-issuer dossier', async () => {
    const mockFetch = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes('/issuers/list')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            status: { credit_count: 1 },
            data: { total_size: 25, issuers: [{ issuer_id: '6878977dcbbf471de3366e85', name: 'Backed Assets', website: 'https://assets.backed.fi/', logo: null, num_tokens: 1218 }] }
          })
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          status: { credit_count: 1 },
          data: { name: 'Backed Assets', website: 'https://assets.backed.fi/', tokens: [{ name: 'Apple xStock', symbol: 'AAPLX', crypto_id: 36994, rwa_id: 3 }] }
        })
      };
    }) as unknown as typeof fetch;

    const client = new CmcClient({ apiKey: 'issuer-key', fetcher: mockFetch });
    const list = await client.fetchIssuersList();
    expect(list.totalIssuersCount).toBe(25);
    expect(list.issuers[0].name).toBe('Backed Assets');

    const detail = await client.fetchIssuerDetail('6878977dcbbf471de3366e85');
    expect(detail.tokens[0].symbol).toBe('AAPLX');
  });

  it('caches live responses within TTL and expires after cacheTtlMs', async () => {
    vi.useFakeTimers();
    try {
      let btcDom = 54.7;
      const mockFetch = vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          status: { credit_count: 1 },
          data: { btc_dominance: btcDom, active_cryptocurrencies: 7764, quote: { USD: { total_market_cap: 1_700_000_000_000, total_volume_24h: 80_000_000_000 } } }
        })
      })) as unknown as typeof fetch;

      const client = new CmcClient({ apiKey: 'ttl-key', cacheTtlMs: 5_000, monthlyLimit: 10, fetcher: mockFetch });
      expect((await client.fetchGlobalMetrics()).metrics.btcDominancePct).toBe(54.7);
      btcDom = 56.1;
      vi.advanceTimersByTime(2_000);
      expect((await client.fetchGlobalMetrics()).metrics.btcDominancePct).toBe(54.7);
      expect(mockFetch).toHaveBeenCalledTimes(1);

      vi.advanceTimersByTime(4_000);
      expect((await client.fetchGlobalMetrics()).metrics.btcDominancePct).toBe(56.1);
      expect(mockFetch).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('serves stale cached live snapshot when budget is exhausted after TTL expiry, or throws 429 if uncached', async () => {
    const emptyBudgetClient = new CmcClient({ apiKey: 'k', monthlyLimit: 0 });
    await expect(emptyBudgetClient.fetchGlobalMetrics()).rejects.toMatchObject({
      diagnostic: { status: 429, cmcErrorCode: 'BUDGET_EXHAUSTED' }
    });

    vi.useFakeTimers();
    try {
      const mockFetch = vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({ status: { credit_count: 1 }, data: { btc_dominance: 55.2, quote: { USD: { total_market_cap: 1, total_volume_24h: 1 } } } })
      })) as unknown as typeof fetch;

      const client = new CmcClient({ apiKey: 'stale-key', cacheTtlMs: 1_000, monthlyLimit: 1, fetcher: mockFetch });
      await client.fetchGlobalMetrics();
      vi.advanceTimersByTime(2_000);
      const staleRes = await client.fetchGlobalMetrics();
      expect(staleRes.stale).toBe(true);
      expect(staleRes.metrics.btcDominancePct).toBe(55.2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('fetches real credit telemetry from /v1/key/info and degrades cleanly on 403', async () => {
    const keyInfoFetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        status: { credit_count: 0 },
        data: { plan: { credit_limit_monthly: 15_000 }, usage: { current_month: { credits_used: 12, credits_left: 14988 } } }
      })
    })) as unknown as typeof fetch;

    const client = new CmcClient({ apiKey: 'key-info-ok', fetcher: keyInfoFetch });
    const budget = await client.fetchKeyInfo();
    expect(budget.telemetrySource).toBe('cmc-key-info');
    expect(budget.remaining).toBe(14988);

    const failClient = new CmcClient({
      apiKey: 'key-info-fail',
      fetcher: vi.fn(async () => ({ ok: false, status: 403, text: async () => 'Forbidden' })) as unknown as typeof fetch
    });
    expect((await failClient.fetchKeyInfo()).telemetrySource).toBe('local-estimate');
  });

  it('persists local credit counter to disk and handles non-writable paths gracefully', async () => {
    const tempFile = join(tmpdir(), `cmc-v5-budget-${Date.now()}.json`);
    try {
      const mockFetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ status: { credit_count: 1 }, data: {} }) })) as unknown as typeof fetch;
      const c1 = new CmcClient({ apiKey: 'persist-key', budgetFilePath: tempFile, fetcher: mockFetch });
      await c1.fetchGlobalMetrics();
      const c2 = new CmcClient({ apiKey: 'persist-key', budgetFilePath: tempFile, fetcher: mockFetch });
      expect(c2.getBudget().used).toBe(1);
    } finally {
      rmSync(tempFile, { force: true });
    }

    const badPathClient = new CmcClient({
      apiKey: 'persist-key',
      budgetFilePath: '\0invalid-path/budget.json',
      fetcher: vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ data: {} }) })) as unknown as typeof fetch
    });
    await expect(badPathClient.fetchGlobalMetrics()).resolves.toBeDefined();
  });

  it.each([401, 403, 429, 500])(
    'never falls back to demo on HTTP %i upstream error and returns structured diagnostic',
    async (status) => {
      const mockFetch = vi.fn(async () => ({
        ok: false,
        status,
        text: async () => JSON.stringify({ status: { error_code: 1001, error_message: `Upstream ${status}` } })
      })) as unknown as typeof fetch;

      const client = new CmcClient({ apiKey: 'secret-key-xyz', fetcher: mockFetch });
      await expect(client.fetchGlobalMetrics()).rejects.toMatchObject({
        diagnostic: { status, cmcErrorCode: 1001, endpoint: '/v1/global-metrics/quotes/latest' }
      });
    }
  );

  it('redacts API key from error diagnostics and 200 OK upstream payload echoes', async () => {
    const secret = 'super-secret-cmc-v5-key-999';
    const errClient = new CmcClient({
      apiKey: secret,
      fetcher: vi.fn(async () => ({ ok: false, status: 401, text: async () => `Invalid key: ${secret}` })) as unknown as typeof fetch
    });
    await expect(errClient.fetchGlobalMetrics()).rejects.toThrow();
    expect(JSON.stringify(errClient.getProofs())).not.toContain(secret);
    expect(JSON.stringify(errClient.getProofs())).toContain('[REDACTED]');

    const okClient = new CmcClient({
      apiKey: secret,
      fetcher: vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ status: { notice: `echo ${secret}` }, data: {} }) })) as unknown as typeof fetch
    });
    await okClient.fetchGlobalMetrics();
    expect(JSON.stringify(okClient.getProofs())).not.toContain(secret);
    expect(JSON.stringify(okClient.getProofs())).toContain('[REDACTED]');
  });

  it('coerces numbers defensively and handles empty upstream payloads', async () => {
    expect(toFiniteNumber('123.45')).toBe(123.45);
    expect(toFiniteNumber(null, 0)).toBe(0);
    expect(toFiniteNumber('bad', 0)).toBe(0);

    const client = new CmcClient({
      apiKey: 'empty',
      fetcher: vi.fn(async () => ({ ok: true, status: 200, json: async () => ({}) })) as unknown as typeof fetch
    });
    expect((await client.fetchGlobalMetrics()).metrics.totalMarketCapUsd).toBe(0);
    expect((await client.fetchRwaAssets()).assets).toEqual([]);
  });

  it('skips quotes/latest and info calls when assets/list returns 0 items (e.g. empty government_security slice)', async () => {
    const mockFetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ status: { credit_count: 1 }, data: { total_size: 0, has_more: false, rwa_assets: [] } })
    })) as unknown as typeof fetch;

    const client = new CmcClient({ apiKey: 'empty-slice-key', fetcher: mockFetch });
    const res = await client.fetchRwaAssets({ assetType: 'government_security' });
    expect(res.assets).toEqual([]);
    expect(res.totalUniverseSize).toBe(0);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('degrades gracefully when /v5/real-world-assets/map returns 400 for an unknown ticker', async () => {
    const mockFetch = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes('/v5/real-world-assets/map')) {
        return { ok: false, status: 400, text: async () => JSON.stringify({ status: { error_code: 400, error_message: 'Invalid parameter.' } }) };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          status: { credit_count: 1 },
          data: { total_size: 7942, rwa_assets: [{ rwa_id: 1, symbol: 'GOLD', name: 'Gold', asset_type: 'commodity', average_tokenized_price: 3763, tokenized_market_cap: 4_600_000_000, tokenized_volume_24h: 270_000_000 }] }
        })
      };
    }) as unknown as typeof fetch;

    const client = new CmcClient({ apiKey: 'unknown-sym-key', fetcher: mockFetch });
    const res = await client.fetchRwaAssets({ extraSymbols: ['ZZZZZ'] });
    expect(res.assets).toHaveLength(1);
    expect(res.assets[0].symbol).toBe('GOLD');
    expect(client.getProofs().some((p) => p.endpoint.includes('/v5/real-world-assets/map') && p.status === 400)).toBe(true);
  });

  it('attaches 64-hex SHA-256 verifiable receipt hashes to every proof record and fetches historical series', async () => {
    const demoClient = new CmcClient({ apiKey: '' });
    const demoHist = await demoClient.fetchRwaHistorical(1, 14, 'demo');
    expect(demoHist.points).toHaveLength(14);
    expect(demoHist.receiptSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(demoClient.getProofs()[0].receiptSha256).toMatch(/^[a-f0-9]{64}$/);
    await expect(demoClient.fetchRwaHistorical(-5)).rejects.toThrow(CmcApiError);

    const liveFetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        status: { credit_count: 1 },
        data: {
          rwa_assets: [
            {
              rwa_id: 1,
              symbol: 'GOLD',
              name: 'Gold',
              quotes: [
                { timestamp: '2026-11-25T00:00:00.000Z', average_tokenized_price: 3500, tokenized_market_cap: 4_000_000_000, tokenized_volume_24h: 200_000_000 },
                { timestamp: '2026-11-26T00:00:00.000Z', average_tokenized_price: 3675, tokenized_market_cap: 4_200_000_000, tokenized_volume24h: 210_000_000 }
              ]
            }
          ]
        }
      })
    })) as unknown as typeof fetch;

    const liveClient = new CmcClient({ apiKey: 'hist-live-key', fetcher: liveFetch });
    const liveHist = await liveClient.fetchRwaHistorical(1, 14);
    expect(liveHist.mode).toBe('live');
    expect(liveHist.periodReturnPct).toBe(5);
    expect(liveHist.receiptSha256).toMatch(/^[a-f0-9]{64}$/);
  });

  it.skipIf(!process.env.CMC_API_KEY)('live CMC v5 RWA integration test (runs only when CMC_API_KEY is set)', async () => {
    const client = new CmcClient({ apiKey: process.env.CMC_API_KEY });
    const [rwa, issuers] = await Promise.all([client.fetchRwaAssets({ limit: 5 }), client.fetchIssuersList()]);
    expect(rwa.mode).toBe('live');
    expect(rwa.assets.length).toBeGreaterThan(0);
    expect(issuers.issuers.length).toBeGreaterThan(0);
  });
});
