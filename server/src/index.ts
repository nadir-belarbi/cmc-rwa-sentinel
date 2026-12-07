import 'dotenv/config';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { CmcApiError, CmcClient, isValidAssetType, sanitizeExtraSymbols } from './cmcClient.js';
import { rankRwaAssets } from './riskEngine.js';
import { VALID_RWA_ASSET_TYPES, type DataMode, type RwaAssetType, type RwaDashboardResponse } from './types.js';

export interface CreateAppOptions {
  rateLimitMax?: number;
  corsOrigin?: string;
}

const MCP_TOOL_SCHEMAS = [
  {
    name: 'get_rwa_rankings',
    description: 'Fetch live CMC v5 Real World Assets ranked by liquidity score, peg spread, and risk tier.',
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
  app.use(express.json());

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
      serverInfo: { name: 'cmc-rwa-sentinel', version: '2.0.0' },
      tools: MCP_TOOL_SCHEMAS
    });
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
