import { afterEach, describe, expect, it, vi } from 'vitest';
import { CMC_RWA_MCP_TOOLS, handleMcpJsonRpcRequest, invokeCmcRwaTool } from '../src/index.js';

describe('MCP RWA Tools (CMC v5)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('exposes all 5 expected MCP tool definitions', () => {
    expect(CMC_RWA_MCP_TOOLS.map((t) => t.name)).toEqual([
      'get_rwa_rankings',
      'get_rwa_issuers',
      'get_rwa_historical',
      'get_rwa_global_metrics',
      'get_cmc_api_budget'
    ]);
  });

  it('invokes get_rwa_historical against /api/rwa/historical/:rwaId', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ history: { rwaId: 1, points: [] } }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const res = (await invokeCmcRwaTool('get_rwa_historical', { rwa_id: '1', days: '14', mode: 'demo' }, 'http://localhost:3001')) as {
      history: { rwaId: number };
    };
    expect(fetchMock).toHaveBeenCalledWith('http://localhost:3001/api/rwa/historical/1?days=14&mode=demo');
    expect(res.history.rwaId).toBe(1);
  });

  it('invokes get_cmc_api_budget against /api/health', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ ok: true, budget: { remaining: 14990 } }), { status: 200 }))
    );
    const result = (await invokeCmcRwaTool('get_cmc_api_budget', {}, 'http://localhost:3001')) as { ok: boolean };
    expect(result.ok).toBe(true);
  });

  it('invokes get_rwa_issuers for both issuer list and single-issuer dossier', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes('/issuers/6878977dcbbf471de3366e85')) {
        return new Response(JSON.stringify({ issuer: { name: 'Backed Assets', tokens: [{ symbol: 'AAPLX' }] } }), { status: 200 });
      }
      return new Response(JSON.stringify({ issuers: [{ name: 'Backed Assets', numTokens: 1218 }] }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const list = (await invokeCmcRwaTool('get_rwa_issuers', { mode: 'demo' }, 'http://localhost:3001')) as { issuers: unknown[] };
    expect(list.issuers).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledWith('http://localhost:3001/api/rwa/issuers?mode=demo');

    const detail = (await invokeCmcRwaTool(
      'get_rwa_issuers',
      { issuer_id: '6878977dcbbf471de3366e85', mode: 'demo' },
      'http://localhost:3001'
    )) as { issuer: { name: string } };
    expect(detail.issuer.name).toBe('Backed Assets');
  });

  it('invokes get_rwa_global_metrics and returns globalMetrics', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ assets: [], globalMetrics: { btcDominancePct: 54.74 } }), { status: 200 }))
    );
    const result = (await invokeCmcRwaTool('get_rwa_global_metrics', {}, 'http://localhost:3001')) as { btcDominancePct: number };
    expect(result.btcDominancePct).toBe(54.74);
  });

  it('filters get_rwa_rankings by asset_type and rwa_id', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          assets: [
            { rwaId: 1, symbol: 'GOLD', assetType: 'commodity' },
            { rwaId: 3, symbol: 'AAPL', assetType: 'stock' }
          ],
          globalMetrics: {}
        }),
        { status: 200 }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    const byType = (await invokeCmcRwaTool('get_rwa_rankings', { asset_type: 'stock', mode: 'demo' }, 'http://localhost:3001')) as Array<{
      symbol: string;
    }>;
    expect(fetchMock).toHaveBeenCalledWith('http://localhost:3001/api/rwa/dashboard?mode=demo&asset_type=stock');
    expect(byType).toHaveLength(1);
    expect(byType[0].symbol).toBe('AAPL');

    const byId = (await invokeCmcRwaTool('get_rwa_rankings', { rwa_id: '1' }, 'http://localhost:3001')) as Array<{ symbol: string }>;
    expect(byId).toHaveLength(1);
    expect(byId[0].symbol).toBe('GOLD');
  });

  it('throws on unknown MCP tool name', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ assets: [] }), { status: 200 })));
    await expect(invokeCmcRwaTool('unknown_tool', {}, 'http://localhost:3001')).rejects.toThrow(
      'Unknown MCP tool: unknown_tool'
    );
  });

  it('propagates HTTP error status from server on budget, issuers, and dashboard failures', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('Server error', { status: 503 })));
    await expect(invokeCmcRwaTool('get_cmc_api_budget', {}, 'http://localhost:3001')).rejects.toThrow('Health check failed: HTTP 503');
    await expect(invokeCmcRwaTool('get_rwa_issuers', {}, 'http://localhost:3001')).rejects.toThrow('Issuers fetch failed: HTTP 503');
    await expect(invokeCmcRwaTool('get_rwa_global_metrics', {}, 'http://localhost:3001')).rejects.toThrow('Dashboard fetch failed: HTTP 503');
  });

  it('handles MCP JSON-RPC initialize, tools/list, tools/call, and unknown methods', async () => {
    const initRes = await handleMcpJsonRpcRequest({ jsonrpc: '2.0', id: 1, method: 'initialize' });
    expect(initRes?.result).toMatchObject({ serverInfo: { name: 'cmc-rwa-sentinel', version: '2.0.0' } });

    const listRes = await handleMcpJsonRpcRequest({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
    expect((listRes?.result as { tools: unknown[] }).tools).toHaveLength(5);

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ ok: true, budget: { remaining: 14995 } }), { status: 200 }))
    );
    const callRes = await handleMcpJsonRpcRequest(
      { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'get_cmc_api_budget', arguments: {} } },
      'http://localhost:3001'
    );
    expect((callRes?.result as { content: Array<{ text: string }> }).content[0].text).toContain('14995');

    const badRes = await handleMcpJsonRpcRequest({ jsonrpc: '2.0', id: 4, method: 'unknown/method' });
    expect(badRes?.error?.code).toBe(-32601);
  });
});
