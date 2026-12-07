import { EventEmitter } from 'node:events';
import { describe, expect, it } from 'vitest';
import { CmcClient } from '../src/cmcClient.js';
import { createApp } from '../src/index.js';

interface MockResponse {
  statusCode: number;
  headers: Record<string, string>;
  body: unknown;
}

async function dispatch(
  app: ReturnType<typeof createApp>,
  method: string,
  url: string
): Promise<MockResponse> {
  return new Promise((resolve, reject) => {
    const req = new EventEmitter() as unknown as Record<string, unknown>;
    req.method = method;
    req.url = url;
    req.headers = {};
    req.socket = { remoteAddress: '127.0.0.1' };
    req.ip = '127.0.0.1';

    let statusCode = 200;
    const headers: Record<string, string> = {};
    const res = new EventEmitter() as unknown as Record<string, unknown>;
    res.statusCode = 200;
    res.setHeader = (k: string, v: unknown) => {
      headers[k.toLowerCase()] = String(v);
      return res;
    };
    res.getHeader = (k: string) => headers[k.toLowerCase()];
    res.removeHeader = (k: string) => {
      delete headers[k.toLowerCase()];
    };
    res.status = (code: number) => {
      statusCode = code;
      res.statusCode = code;
      return res;
    };
    res.json = (payload: unknown) => {
      resolve({ statusCode, headers, body: payload });
      return res;
    };
    res.send = (payload: unknown) => {
      resolve({ statusCode, headers, body: payload });
      return res;
    };
    res.end = (payload?: unknown) => {
      resolve({ statusCode, headers, body: payload });
      return res;
    };

    (app as unknown as (rq: unknown, rs: unknown, next: (err?: unknown) => void) => void)(
      req,
      res,
      (err?: unknown) => {
        if (err) reject(err);
        else resolve({ statusCode: 404, headers, body: { error: 'Not found' } });
      }
    );
  });
}

describe('Express API routes & security middleware (CMC v5 RWA)', () => {
  it('GET /api/health returns ok, defaultMode, helmet headers, and rate-limit headers', async () => {
    const app = createApp(new CmcClient({ apiKey: '' }));
    const res = await dispatch(app, 'GET', '/api/health');
    expect(res.statusCode).toBe(200);
    expect((res.body as { ok: boolean; defaultMode: string }).ok).toBe(true);
    expect((res.body as { defaultMode: string }).defaultMode).toBe('demo');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['ratelimit-limit']).toBe('60');
  });

  it('enforces per-IP rate limiting on /api/* and returns 429 when exceeded', async () => {
    const app = createApp(new CmcClient({ apiKey: '' }), { rateLimitMax: 2 });
    expect((await dispatch(app, 'GET', '/api/health')).statusCode).toBe(200);
    expect((await dispatch(app, 'GET', '/api/health')).statusCode).toBe(200);
    expect((await dispatch(app, 'GET', '/api/health')).statusCode).toBe(429);
  });

  it('GET /api/mcp/tools returns all 4 MCP tool schemas', async () => {
    const app = createApp(new CmcClient({ apiKey: '' }));
    const res = await dispatch(app, 'GET', '/api/mcp/tools');
    expect(res.statusCode).toBe(200);
    expect((res.body as { tools: unknown[] }).tools).toHaveLength(4);
  });

  it('GET /api/rwa/dashboard rejects invalid mode, invalid asset_type, or invalid extraSymbols with 400', async () => {
    const app = createApp(new CmcClient({ apiKey: '' }));
    expect((await dispatch(app, 'GET', '/api/rwa/dashboard?mode=invalid')).statusCode).toBe(400);
    expect((await dispatch(app, 'GET', '/api/rwa/dashboard?asset_type=meme')).statusCode).toBe(400);
    expect((await dispatch(app, 'GET', '/api/rwa/dashboard?extraSymbols=BAD$SYM')).statusCode).toBe(400);
    expect((await dispatch(app, 'GET', '/api/rwa/dashboard?extraSymbols=A1,B2,C3,D4')).statusCode).toBe(400);
  });

  it('GET /api/rwa/dashboard returns v5 demo-fixture data and supports asset_type filtering', async () => {
    const app = createApp(new CmcClient({ apiKey: '' }));
    const allRes = await dispatch(app, 'GET', '/api/rwa/dashboard');
    expect(allRes.statusCode).toBe(200);
    const body = allRes.body as { mode: string; source: string; assets: unknown[]; issuers: unknown[]; totalUniverseSize: number };
    expect(body.mode).toBe('demo');
    expect(body.source).toBe('demo-fixture');
    expect(body.assets).toHaveLength(8);
    expect(body.issuers.length).toBeGreaterThan(0);
    expect(body.totalUniverseSize).toBe(7942);

    const stockRes = await dispatch(app, 'GET', '/api/rwa/dashboard?asset_type=stock');
    expect(stockRes.statusCode).toBe(200);
    expect((stockRes.body as { assets: Array<{ assetType: string }> }).assets.every((a) => a.assetType === 'stock')).toBe(true);
  });

  it('GET /api/rwa/issuers and GET /api/rwa/issuers/:issuerId return issuer list, dossier, and reject bad issuerId', async () => {
    const app = createApp(new CmcClient({ apiKey: '' }));
    const listRes = await dispatch(app, 'GET', '/api/rwa/issuers');
    expect(listRes.statusCode).toBe(200);
    expect((listRes.body as { issuers: unknown[] }).issuers.length).toBeGreaterThan(0);

    const detailRes = await dispatch(app, 'GET', '/api/rwa/issuers/6878977dcbbf471de3366e85');
    expect(detailRes.statusCode).toBe(200);
    expect((detailRes.body as { issuer: { name: string; tokens: unknown[] } }).issuer.name).toBe('Backed Assets');

    const badRes = await dispatch(app, 'GET', '/api/rwa/issuers/bad$id');
    expect(badRes.statusCode).toBe(400);
  });

  it('GET /api/proofs returns recorded proof entries', async () => {
    const app = createApp(new CmcClient({ apiKey: '' }));
    await dispatch(app, 'GET', '/api/rwa/dashboard');
    const res = await dispatch(app, 'GET', '/api/proofs');
    expect(res.statusCode).toBe(200);
    expect((res.body as { proofs: unknown[] }).proofs.length).toBeGreaterThan(0);
  });

  it('GET /api/rwa/dashboard surfaces upstream 401 without silent fallback', async () => {
    const mockFetch = async () =>
      new Response(JSON.stringify({ status: { error_code: 1002, error_message: 'Key invalid' } }), { status: 401 });
    const app = createApp(new CmcClient({ apiKey: 'bad-key', fetcher: mockFetch }));
    const res = await dispatch(app, 'GET', '/api/rwa/dashboard');
    expect(res.statusCode).toBe(401);
    expect((res.body as { diagnostic: { cmcErrorCode: number } }).diagnostic.cmcErrorCode).toBe(1002);
  });

  it('GET /api/health reports live defaultMode when API key is configured', async () => {
    const app = createApp(new CmcClient({ apiKey: 'configured-live-key' }));
    const res = await dispatch(app, 'GET', '/api/health');
    expect(res.statusCode).toBe(200);
    const body = res.body as { hasApiKey: boolean; defaultMode: string };
    expect(body.hasApiKey).toBe(true);
    expect(body.defaultMode).toBe('live');
  });

  it('GET /api/rwa/dashboard redacts secret key on unexpected network throw', async () => {
    const secret = 'network-leak-secret-555';
    const app = createApp(new CmcClient({ apiKey: secret, fetcher: async () => { throw new Error(`ECONNREFUSED ${secret}`); } }));
    const res = await dispatch(app, 'GET', '/api/rwa/dashboard');
    expect(res.statusCode).toBe(502);
    expect(JSON.stringify(res.body)).not.toContain(secret);
    expect(JSON.stringify(res.body)).toContain('[REDACTED]');
  });

  it('returns 404 for unknown API routes', async () => {
    const app = createApp(new CmcClient({ apiKey: '' }));
    expect((await dispatch(app, 'GET', '/api/nonexistent')).statusCode).toBe(404);
  });

  it('GET /api/rwa/dashboard accepts valid extraSymbols and echoes sanitized tickers', async () => {
    const app = createApp(new CmcClient({ apiKey: '' }));
    const res = await dispatch(app, 'GET', '/api/rwa/dashboard?extraSymbols=gold,aapl');
    expect(res.statusCode).toBe(200);
    expect((res.body as { extraSymbols: string[] }).extraSymbols).toEqual(['GOLD', 'AAPL']);
  });
});
