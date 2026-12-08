import 'dotenv/config';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { CmcApiError, CmcClient, isValidAssetType, sanitizeExtraSymbols } from './cmcClient.js';
import { computeIssuerHhi, evaluateSentinelAlerts, rankRwaAssets } from './riskEngine.js';
import { VALID_RWA_ASSET_TYPES, type DataMode, type RwaAssetType, type RwaDashboardResponse } from './types.js';

export interface CreateAppOptions {
  rateLimitMax?: number;
  corsOrigin?: string;
}

const MCP_TOOL_SCHEMAS = [
  {
    name: 'get_rwa_rankings',
    description: 'Fetch live CMC v5 Real World Assets ranked by liquidity score, HHI issuer concentration, peg spread, and risk tier.',
    inputSchema: {
      type: 'object',
      properties: {
        mode: { type: 'string', description: 'Optional mode override: live or demo' },
        asset_type: { type: 'string', description: 'Optional CMC v5 asset_type: stock, commodity, currency, government_security, etf, real_estate' },
        rwa_id: { type: 'string', description: 'Optional numeric rwa_id filter' }
      }
    }
  },
  {
    name: 'get_rwa_issuers',
    description: 'List tokenized RWA issuers from /v5/real-world-assets/issuers/list or fetch a single issuer dossier by issuer_id.',
    inputSchema: {
      type: 'object',
      properties: {
        issuer_id: { type: 'string', description: 'Optional CMC issuer_id to fetch full issued token dossier' },
        mode: { type: 'string', description: 'Optional mode override: live or demo' }
      }
    }
  },
  {
    name: 'get_rwa_historical',
    description: 'Fetch 14-day daily historical tokenized price, market cap, return %, and volatility from /v5/real-world-assets/quotes/historical.',
    inputSchema: {
      type: 'object',
      properties: {
        rwa_id: { type: 'string', description: 'Numeric CMC rwa_id (e.g. 1 for Gold, 2 for NVDA, 3 for AAPL)' },
        days: { type: 'string', description: 'Optional number of days (2-30, default 14)' },
        mode: { type: 'string', description: 'Optional mode override: live or demo' }
      }
    }
  },
  {
    name: 'get_rwa_global_metrics',
    description: 'Fetch CoinMarketCap global market cap, 24h volume, and BTC dominance.',
    inputSchema: {
      type: 'object',
      properties: {
        mode: { type: 'string', description: 'Optional mode override: live or demo' }
      }
    }
  },
  {
    name: 'get_cmc_api_budget',
    description: 'Inspect current CoinMarketCap API monthly credit usage and remaining budget from /v1/key/info.',
    inputSchema: {
      type: 'object',
      properties: {}
    }
  }
];

function parseModeQuery(modeParam: unknown): DataMode | undefined | null {
  if (modeParam === undefined) return undefined;
  if (modeParam === 'live' || modeParam === 'demo') return modeParam;
  return null;
}

export function isSafeWebhookUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '::1' ||
      host === '[::1]' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      /^0\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function createApp(client: CmcClient = new CmcClient(), options: CreateAppOptions = {}) {
  const app = express();
  app.set('trust proxy', 1);

  app.use(helmet({ contentSecurityPolicy: false }));

  const allowedOrigin = options.corsOrigin ?? process.env.CORS_ORIGIN ?? '*';
  app.use(
    cors({
      origin: allowedOrigin === '*' ? true : allowedOrigin.split(',').map((o) => o.trim()),
      methods: ['GET', 'POST', 'OPTIONS']
    })
  );
  app.use(express.json({ limit: '64kb' }));

  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: options.rateLimitMax ?? 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests from this IP. Please retry in 60 seconds.' }
  });
  app.use('/api', apiLimiter);

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      hasApiKey: client.hasApiKey(),
      defaultMode: client.hasApiKey() ? 'live' : 'demo',
      environment: process.env.NODE_ENV ?? 'development',
      budget: client.getBudget(),
      timestamp: new Date().toISOString()
    });
  });

  app.get('/api/proofs', (_req, res) => {
    res.json({ proofs: client.getProofs() });
  });

  app.get('/api/mcp/tools', (_req, res) => {
    res.json({
      protocolVersion: '2024-11-05',
      serverInfo: { name: 'cmc-rwa-sentinel', version: '2.1.0' },
      endpoint: '/api/mcp',
      tools: MCP_TOOL_SCHEMAS
    });
  });

  // Hosted Streamable HTTP JSON-RPC 2.0 MCP endpoint
  app.post('/api/mcp', async (req, res) => {
    const body = req.body as {
      jsonrpc?: string;
      id?: string | number | null;
      method?: string;
      params?: Record<string, unknown>;
    };

    if (!body || body.jsonrpc !== '2.0' || typeof body.method !== 'string') {
      res.status(400).json({
        jsonrpc: '2.0',
        id: body?.id ?? null,
        error: { code: -32600, message: 'Invalid JSON-RPC 2.0 request' }
      });
      return;
    }

    const id = body.id ?? null;

    if (body.method === 'notifications/initialized') {
      res.status(204).end();
      return;
    }

    if (body.method === 'initialize') {
      res.json({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: { name: 'cmc-rwa-sentinel', version: '2.1.0' }
        }
      });
      return;
    }

    if (body.method === 'tools/list') {
      res.json({ jsonrpc: '2.0', id, result: { tools: MCP_TOOL_SCHEMAS } });
      return;
    }

    if (body.method === 'tools/call') {
      const name = typeof body.params?.name === 'string' ? body.params.name : '';
      const args = (body.params?.arguments && typeof body.params.arguments === 'object'
        ? body.params.arguments
        : {}) as Record<string, unknown>;
      const preferredMode = parseModeQuery(args.mode) ?? undefined;

      try {
        let payload: unknown;
        if (name === 'get_cmc_api_budget') {
          payload = await client.fetchKeyInfo(preferredMode);
        } else if (name === 'get_rwa_global_metrics') {
          payload = (await client.fetchGlobalMetrics(preferredMode)).metrics;
        } else if (name === 'get_rwa_issuers') {
          const issuerId = typeof args.issuer_id === 'string' && args.issuer_id.trim() ? args.issuer_id.trim() : null;
          payload = issuerId
            ? await client.fetchIssuerDetail(issuerId, preferredMode)
            : await client.fetchIssuersList(preferredMode);
        } else if (name === 'get_rwa_historical') {
          const rwaId = Number(args.rwa_id ?? 1);
          const days = Number(args.days ?? 14);
          payload = await client.fetchRwaHistorical(rwaId, days, preferredMode);
        } else if (name === 'get_rwa_rankings') {
          const assetType = isValidAssetType(args.asset_type) ? args.asset_type : undefined;
          const rwaRes = await client.fetchRwaAssets({ assetType, limit: 20, preferredMode });
          let ranked = rankRwaAssets(rwaRes.assets);
          if (args.rwa_id !== undefined) {
            const targetId = Number(args.rwa_id);
            ranked = ranked.filter((a) => a.rwaId === targetId);
          }
          payload = ranked;
        } else {
          res.json({
            jsonrpc: '2.0',
            id,
            error: { code: -32601, message: `Unknown MCP tool: ${name}` }
          });
          return;
        }

        res.json({
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(payload) }]
          }
        });
      } catch (err) {
        const msg = client.redact(err instanceof Error ? err.message : 'Tool execution failed');
        res.json({
          jsonrpc: '2.0',
          id,
          error: { code: -32000, message: msg }
        });
      }
      return;
    }

    res.json({
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Method not found: ${body.method}` }
    });
  });

  app.get('/api/rwa/historical/:rwaId', async (req, res) => {
    const preferredMode = parseModeQuery(req.query.mode);
    if (preferredMode === null) {
      res.status(400).json({ error: 'Invalid mode parameter. Expected "live" or "demo".' });
      return;
    }
    const rwaId = Number(req.params.rwaId);
    const days = typeof req.query.days === 'string' ? Number(req.query.days) : 14;
    if (!Number.isInteger(rwaId) || rwaId <= 0) {
      res.status(400).json({ error: 'Invalid rwaId parameter. Expected a positive integer.' });
      return;
    }

    try {
      const history = await client.fetchRwaHistorical(rwaId, Number.isFinite(days) ? days : 14, preferredMode);
      res.json({ history, proofs: client.getProofs() });
    } catch (err) {
      if (err instanceof CmcApiError) {
        res.status(err.diagnostic.status >= 400 && err.diagnostic.status < 600 ? err.diagnostic.status : 502).json({
          error: err.diagnostic.message,
          diagnostic: err.diagnostic,
          proofs: client.getProofs()
        });
        return;
      }
      res.status(502).json({
        error: client.redact(err instanceof Error ? err.message : 'Failed to load historical RWA quotes'),
        proofs: client.getProofs()
      });
    }
  });

  app.get('/api/rwa/issuers', async (req, res) => {
    const preferredMode = parseModeQuery(req.query.mode);
    if (preferredMode === null) {
      res.status(400).json({ error: 'Invalid mode parameter. Expected "live" or "demo".' });
      return;
    }
    try {
      const result = await client.fetchIssuersList(preferredMode);
      res.json({ ...result, proofs: client.getProofs() });
    } catch (err) {
      if (err instanceof CmcApiError) {
        res.status(err.diagnostic.status >= 400 && err.diagnostic.status < 600 ? err.diagnostic.status : 502).json({
          error: err.diagnostic.message,
          diagnostic: err.diagnostic,
          proofs: client.getProofs()
        });
        return;
      }
      res.status(502).json({ error: client.redact(err instanceof Error ? err.message : 'Failed to load issuers'), proofs: client.getProofs() });
    }
  });

  app.get('/api/rwa/issuers/:issuerId', async (req, res) => {
    const preferredMode = parseModeQuery(req.query.mode);
    if (preferredMode === null) {
      res.status(400).json({ error: 'Invalid mode parameter. Expected "live" or "demo".' });
      return;
    }
    try {
      const issuer = await client.fetchIssuerDetail(req.params.issuerId, preferredMode);
      res.json({ issuer, proofs: client.getProofs() });
    } catch (err) {
      if (err instanceof CmcApiError) {
        res.status(err.diagnostic.status >= 400 && err.diagnostic.status < 600 ? err.diagnostic.status : 502).json({
          error: err.diagnostic.message,
          diagnostic: err.diagnostic,
          proofs: client.getProofs()
        });
        return;
      }
      res.status(502).json({ error: client.redact(err instanceof Error ? err.message : 'Failed to load issuer dossier'), proofs: client.getProofs() });
    }
  });

  // Live Sentinel Alert Rules & SSRF-protected Webhook Dispatcher
  app.post('/api/alerts/test', async (req, res) => {
    const body = (req.body ?? {}) as { webhookUrl?: string; mode?: unknown; minSeverity?: string };
    const preferredMode = parseModeQuery(body.mode);
    if (preferredMode === null) {
      res.status(400).json({ error: 'Invalid mode parameter. Expected "live" or "demo".' });
      return;
    }

    const webhookUrl = typeof body.webhookUrl === 'string' ? body.webhookUrl.trim() : '';
    if (webhookUrl && !isSafeWebhookUrl(webhookUrl)) {
      res.status(400).json({
        error: 'Invalid webhookUrl. Must be a public https:// URL (localhost and private IP ranges are blocked).'
      });
      return;
    }

    try {
      const assetsRes = await client.fetchRwaAssets({ limit: 20, preferredMode });
      const ranked = rankRwaAssets(assetsRes.assets);
      let alerts = evaluateSentinelAlerts(ranked);
      if (body.minSeverity === 'CRITICAL') {
        alerts = alerts.filter((a) => a.severity === 'CRITICAL');
      }

      const summaryLines =
        alerts.length > 0
          ? alerts.slice(0, 5).map((a) => `[${a.severity}] ${a.message}`)
          : ['All monitored RWA assets passed Sentinel thresholds.'];

      const webhookPayload = {
        service: 'CMC RWA Sentinel',
        mode: assetsRes.mode,
        source: assetsRes.source,
        timestamp: new Date().toISOString(),
        alertCount: alerts.length,
        content: `**CMC RWA Sentinel Alert Digest (${alerts.length} alerts)**\n${summaryLines.join('\n')}`,
        text: `CMC RWA Sentinel Alert Digest (${alerts.length} alerts)\n${summaryLines.join('\n')}`,
        alerts: alerts.slice(0, 5)
      };

      if (!webhookUrl) {
        res.json({ dispatched: false, alertCount: alerts.length, preview: webhookPayload });
        return;
      }

      const dispatchRes = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(webhookPayload),
        signal: AbortSignal.timeout(5000)
      });
      res.json({
        dispatched: dispatchRes.ok,
        webhookStatus: dispatchRes.status,
        alertCount: alerts.length,
        preview: webhookPayload
      });
    } catch (err) {
      res.status(502).json({
        error: client.redact(err instanceof Error ? err.message : 'Failed to evaluate or dispatch Sentinel alerts')
      });
    }
  });

  app.get('/api/rwa/dashboard', async (req, res) => {
    const preferredMode = parseModeQuery(req.query.mode);
    if (preferredMode === null) {
      res.status(400).json({ error: 'Invalid mode parameter. Expected "live" or "demo".' });
      return;
    }

    const rawAssetType = req.query.asset_type;
    let assetType: RwaAssetType | undefined;
    if (rawAssetType !== undefined && rawAssetType !== 'all' && rawAssetType !== '') {
      if (!isValidAssetType(rawAssetType)) {
        res.status(400).json({
          error: `Invalid asset_type. Expected one of: ${VALID_RWA_ASSET_TYPES.join(', ')}.`
        });
        return;
      }
      assetType = rawAssetType;
    }

    const rawExtra = typeof req.query.extraSymbols === 'string' ? req.query.extraSymbols : undefined;
    let extraSymbols: string[] = [];
    try {
      extraSymbols = sanitizeExtraSymbols(rawExtra);
    } catch (err) {
      if (err instanceof CmcApiError) {
        res.status(400).json({ error: err.diagnostic.message, diagnostic: err.diagnostic });
        return;
      }
      res.status(400).json({ error: 'Invalid extraSymbols parameter.' });
      return;
    }

    const rawLimit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 20;
    const limit = Number.isFinite(rawLimit) ? Math.min(50, Math.max(1, Math.floor(rawLimit))) : 20;

    try {
      const [assetsResult, issuersResult, globalResult, budget] = await Promise.all([
        client.fetchRwaAssets({ assetType, limit, extraSymbols, preferredMode }),
        client.fetchIssuersList(preferredMode, 25),
        client.fetchGlobalMetrics(preferredMode),
        client.fetchKeyInfo(preferredMode)
      ]);

      const ranked = rankRwaAssets(assetsResult.assets);
      const allTokens = ranked.flatMap((a) => a.tokens);
      const portfolioIssuerHhi = computeIssuerHhi(allTokens).issuerHhi;
      const alerts = evaluateSentinelAlerts(ranked);
      const totalRwaMarketCapUsd = ranked.reduce((sum, a) => sum + a.tokenizedMarketCapUsd, 0);
      const totalRwaVolume24hUsd = ranked.reduce((sum, a) => sum + a.tokenizedVolume24hUsd, 0);
      const rwaShareOfCryptoPct =
        globalResult.metrics.totalMarketCapUsd > 0
          ? Math.round((totalRwaMarketCapUsd / globalResult.metrics.totalMarketCapUsd) * 100_000) / 1000
          : 0;

      const payload: RwaDashboardResponse = {
        mode: assetsResult.mode,
        source: assetsResult.source,
        stale: assetsResult.stale || globalResult.stale,
        environment: process.env.NODE_ENV ?? 'development',
        assetTypeFilter: assetType ?? 'all',
        extraSymbols: assetsResult.extraSymbols,
        totalUniverseSize: assetsResult.totalUniverseSize,
        totalIssuersCount: issuersResult.totalIssuersCount,
        portfolioIssuerHhi,
        alerts,
        assets: ranked,
        issuers: issuersResult.issuers,
        globalMetrics: globalResult.metrics,
        totalRwaMarketCapUsd,
        totalRwaVolume24hUsd,
        rwaShareOfCryptoPct,
        budget,
        proofs: client.getProofs()
      };

      res.json(payload);
    } catch (err) {
      if (err instanceof CmcApiError) {
        res.status(err.diagnostic.status >= 400 && err.diagnostic.status < 600 ? err.diagnostic.status : 502).json({
          error: err.diagnostic.message,
          diagnostic: err.diagnostic,
          proofs: client.getProofs()
        });
        return;
      }
      const rawMessage = err instanceof Error ? err.message : 'Failed to load RWA dashboard';
      const message = client.redact(rawMessage);
      res.status(502).json({ error: message, proofs: client.getProofs() });
    }
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found' });
  });

  if (process.env.NODE_ENV === 'production') {
    const currentDir = dirname(fileURLToPath(import.meta.url));
    const webDistDir = join(currentDir, '..', '..', 'web', 'dist');
    if (existsSync(webDistDir)) {
      app.use(express.static(webDistDir));
      app.get('*', (req, res, next) => {
        if (req.path.startsWith('/api/')) {
          next();
          return;
        }
        res.sendFile(join(webDistDir, 'index.html'));
      });
    }
  }

  return app;
}

const cmc = new CmcClient();
const app = createApp(cmc);

const port = Number(process.env.PORT) || 3001;
if (process.env.NODE_ENV !== 'test') {
  app.listen(port, () => {
    console.log(`cmc-rwa-sentinel server listening on http://localhost:${port}`);
  });
}

export { app, cmc };
