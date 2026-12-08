import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BudgetStore } from './budgetStore.js';
import { computeHistoricalStats } from './riskEngine.js';
import {
  VALID_RWA_ASSET_TYPES,
  type ApiProofRecord,
  type CmcErrorDiagnostic,
  type DataMode,
  type DataSource,
  type GlobalMetrics,
  type RateLimitBudget,
  type RawRwaAsset,
  type RwaAssetType,
  type RwaHistoricalPoint,
  type RwaHistoricalResponse,
  type RwaInfoMetadata,
  type RwaIssuerDetail,
  type RwaIssuerSummary,
  type RwaTokenInstance,
  type TradFiMarketRef
} from './types.js';

const CMC_BASE_URL = 'https://pro-api.coinmarketcap.com';
const INFO_TTL_MS = 24 * 60 * 60 * 1000;
const EXTRA_SYMBOL_REGEX = /^[A-Z0-9.-]{1,12}$/;
const ISSUER_ID_REGEX = /^[a-zA-Z0-9_-]{4,48}$/;
export const MAX_EXTRA_SYMBOLS = 3;

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

export interface CmcClientOptions {
  apiKey?: string;
  cacheTtlMs?: number;
  infoCacheTtlMs?: number;
  monthlyLimit?: number;
  budgetFilePath?: string | null;
  fetcher?: typeof fetch;
}

export class CmcApiError extends Error {
  public readonly diagnostic: CmcErrorDiagnostic;

  constructor(diagnostic: CmcErrorDiagnostic) {
    super(diagnostic.message);
    this.name = 'CmcApiError';
    this.diagnostic = diagnostic;
  }
}

export function toFiniteNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : fallback;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

export function toNullableFiniteNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function isValidAssetType(value: unknown): value is RwaAssetType {
  return typeof value === 'string' && (VALID_RWA_ASSET_TYPES as readonly string[]).includes(value);
}

export function sanitizeExtraSymbols(raw?: string | readonly string[]): string[] {
  if (!raw) return [];
  const parts: string[] =
    typeof raw === 'string'
      ? raw
          .split(',')
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean)
      : raw.map((s) => s.trim().toUpperCase()).filter(Boolean);

  const unique = Array.from(new Set(parts));
  if (unique.length > MAX_EXTRA_SYMBOLS) {
    throw new CmcApiError({
      status: 400,
      endpoint: 'extra-symbols',
      cmcErrorCode: 'INVALID_EXTRA_SYMBOLS',
      message: `At most ${MAX_EXTRA_SYMBOLS} custom RWA symbols are allowed per request.`
    });
  }

  for (const sym of unique) {
    if (!EXTRA_SYMBOL_REGEX.test(sym)) {
      throw new CmcApiError({
        status: 400,
        endpoint: 'extra-symbols',
        cmcErrorCode: 'INVALID_EXTRA_SYMBOLS',
        message: `Invalid RWA symbol "${sym}". Expected 1-12 uppercase alphanumeric characters.`
      });
    }
  }
  return unique;
}

export function sanitizeIssuerId(issuerId: string): string {
  const trimmed = issuerId.trim();
  if (!ISSUER_ID_REGEX.test(trimmed)) {
    throw new CmcApiError({
      status: 400,
      endpoint: 'issuer-lookup',
      cmcErrorCode: 'INVALID_ISSUER_ID',
      message: `Invalid issuer_id "${trimmed}".`
    });
  }
  return trimmed;
}

const DEMO_ISSUERS: RwaIssuerSummary[] = [
  { issuerId: '6878977dcbbf471de3366e85', name: 'Backed Assets', website: 'https://assets.backed.fi/', logoUrl: null, numTokens: 1218 },
  { issuerId: '68904c24abae9b5b9fb35815', name: 'Paxos', website: 'https://paxos.com', logoUrl: null, numTokens: 2 },
  { issuerId: '68904e9cabae9b5b9fb358ac', name: 'Tether Holdings', website: 'https://gold.tether.to', logoUrl: null, numTokens: 2 },
  { issuerId: '6a72fe7072996604d45c6733', name: 'Coinbase', website: 'https://www.coinbase.com/en-sg/tokenize', logoUrl: null, numTokens: 251 },
  { issuerId: '688c6172abae9b5b9fb30359', name: 'Dinari Assets', website: 'https://dinari.com', logoUrl: null, numTokens: 84 },
  { issuerId: '68905a7babae9b5b9fb35a8d', name: 'Matrixdock', website: 'https://matrixdock.com', logoUrl: null, numTokens: 4 }
];

const DEMO_ASSETS: RawRwaAsset[] = [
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
    lastUpdated: '2026-12-07T01:06:00.000Z',
    tokens: [
      { symbol: 'PAXG', name: 'PAX Gold', cryptoId: 4705, priceUsd: 3765.42, marketCapUsd: 1_684_243_368, volume24hUsd: 116_672_518, issuerId: '68904c24abae9b5b9fb35815', issuerName: 'Paxos' },
      { symbol: 'XAUt', name: 'Tether Gold', cryptoId: 5176, priceUsd: 3764.26, marketCapUsd: 2_821_023_727, volume24hUsd: 155_529_567, issuerId: '68904e9cabae9b5b9fb358ac', issuerName: 'Tether Holdings' },
      { symbol: 'XAUM', name: 'Matrixdock Gold', cryptoId: 34212, priceUsd: 3786.64, marketCapUsd: 65_735_750, volume24hUsd: 518_227, issuerId: '68905a7babae9b5b9fb35a8d', issuerName: 'Matrixdock' }
    ],
    tradfiMarkets: [{ exchangeName: 'COMEX', ticker: 'XAUUSD', marketUrl: null, priceUsd: 3760.5 }],
    info: { website: null, logoUrl: null, employees: null, founded: null, industry: 'Precious Metals', cik: null, primaryExchange: 'COMEX', aboutDescription: 'Physical monetary metal backed 1:1 by vaulted London Good Delivery gold bars across regulated token issuers.', metadataSource: 'demo-fixture' }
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
    lastUpdated: '2026-12-07T01:07:00.000Z',
    tokens: [
      { symbol: 'AAPLX', name: 'Apple tokenized stock (xStock)', cryptoId: 36994, priceUsd: 345.78, marketCapUsd: 12_683_056, volume24hUsd: 5_911_655, issuerId: '6878977dcbbf471de3366e85', issuerName: 'Backed Assets' },
      { symbol: 'AAPL.D', name: 'AAPL tokenized stock (Dinari)', cryptoId: 28624, priceUsd: null, marketCapUsd: null, volume24hUsd: null, issuerId: '688c6172abae9b5b9fb30359', issuerName: 'Dinari Assets' }
    ],
    tradfiMarkets: [{ exchangeName: 'Nasdaq', ticker: 'AAPL', marketUrl: 'https://www.apple.com', priceUsd: 345.1 }],
    info: { website: 'https://www.apple.com', logoUrl: null, employees: 164000, founded: '1976-03-31', industry: 'Electronic Computers', cik: '0000320193', primaryExchange: 'Nasdaq', aboutDescription: 'Tokenized equity exposure to Apple Inc. common stock issued by regulated European and US tokenization platforms.', metadataSource: 'demo-fixture' }
  },
  {
    rwaId: 2,
    symbol: 'NVDA',
    name: 'Nvidia Corp',
    slug: 'nvidia',
    assetType: 'stock',
    rwaRank: 5,
    hasTokens: true,
    averageTokenizedPriceUsd: 184.5,
    tokenizedMarketCapUsd: 52_400_000,
    tokenizedVolume24hUsd: 24_900_000,
    tradfiReferencePriceUsd: 182.9,
    lastUpdated: '2026-12-07T01:07:00.000Z',
    tokens: [
      { symbol: 'NVDAX', name: 'NVIDIA tokenized stock (xStock)', cryptoId: 36992, priceUsd: 184.5, marketCapUsd: 52_400_000, volume24hUsd: 24_900_000, issuerId: '6878977dcbbf471de3366e85', issuerName: 'Backed Assets' }
    ],
    tradfiMarkets: [{ exchangeName: 'Nasdaq', ticker: 'NVDA', marketUrl: 'https://www.nvidia.com', priceUsd: 182.9 }],
    info: { website: 'https://www.nvidia.com', logoUrl: null, employees: 36000, founded: '1993-04-05', industry: 'Semiconductors', cik: '0001045810', primaryExchange: 'Nasdaq', aboutDescription: 'Tokenized NVIDIA Corp equity backed 1:1 by underlying custody shares.', metadataSource: 'demo-fixture' }
  },
  {
    rwaId: 86,
    symbol: 'SPY',
    name: 'SPDR S&P 500 ETF Trust',
    slug: 'sp500-etf',
    assetType: 'etf',
    rwaRank: 8,
    hasTokens: true,
    averageTokenizedPriceUsd: 612.4,
    tokenizedMarketCapUsd: 95_200_000,
    tokenizedVolume24hUsd: 18_400_000,
    tradfiReferencePriceUsd: 611.9,
    lastUpdated: '2026-12-07T01:07:00.000Z',
    tokens: [
      { symbol: 'SPYX', name: 'SP500 tokenized ETF (xStock)', cryptoId: 37006, priceUsd: 612.4, marketCapUsd: 95_200_000, volume24hUsd: 18_400_000, issuerId: '6878977dcbbf471de3366e85', issuerName: 'Backed Assets' }
    ],
    tradfiMarkets: [{ exchangeName: 'NYSE Arca', ticker: 'SPY', marketUrl: null, priceUsd: 611.9 }],
    info: { website: null, logoUrl: null, employees: null, founded: '1993-01-22', industry: 'Index ETF', cik: '0000884394', primaryExchange: 'NYSE Arca', aboutDescription: 'Tokenized S&P 500 index ETF tracking 500 large-cap US equities.', metadataSource: 'demo-fixture' }
  },
  {
    rwaId: 14,
    symbol: 'TSLA',
    name: 'Tesla Inc.',
    slug: 'tesla',
    assetType: 'stock',
    rwaRank: 11,
    hasTokens: true,
    averageTokenizedPriceUsd: 412.8,
    tokenizedMarketCapUsd: 41_100_000,
    tokenizedVolume24hUsd: 19_200_000,
    tradfiReferencePriceUsd: 401.2,
    lastUpdated: '2026-12-07T01:07:00.000Z',
    tokens: [
      { symbol: 'TSLAX', name: 'Tesla tokenized stock (xStock)', cryptoId: 37004, priceUsd: 412.8, marketCapUsd: 41_100_000, volume24hUsd: 19_200_000, issuerId: '6878977dcbbf471de3366e85', issuerName: 'Backed Assets' }
    ],
    tradfiMarkets: [{ exchangeName: 'Nasdaq', ticker: 'TSLA', marketUrl: 'https://www.tesla.com', priceUsd: 401.2 }],
    info: { website: 'https://www.tesla.com', logoUrl: null, employees: 140473, founded: '2003-07-01', industry: 'Motor Vehicles', cik: '0001318605', primaryExchange: 'Nasdaq', aboutDescription: 'Tokenized Tesla equity with weekend/after-hours on-chain price discovery.', metadataSource: 'demo-fixture' }
  },
  {
    rwaId: 901,
    symbol: 'US3M',
    name: 'US 3-Month Treasury Bill',
    slug: 'us-3m-treasury',
    assetType: 'government_security',
    rwaRank: 15,
    hasTokens: true,
    averageTokenizedPriceUsd: 100.12,
    tokenizedMarketCapUsd: 1_850_000_000,
    tokenizedVolume24hUsd: 62_000_000,
    tradfiReferencePriceUsd: 100.05,
    lastUpdated: '2026-12-07T01:07:00.000Z',
    tokens: [
      { symbol: 'STBT', name: 'Short-term Treasury Bill Token', cryptoId: 23801, priceUsd: 100.12, marketCapUsd: 1_850_000_000, volume24hUsd: 62_000_000, issuerId: '68905a7babae9b5b9fb35a8d', issuerName: 'Matrixdock' }
    ],
    tradfiMarkets: [],
    info: { website: 'https://matrixdock.com', logoUrl: null, employees: null, founded: null, industry: 'Sovereign Debt', cik: null, primaryExchange: 'US Treasury', aboutDescription: 'Short-duration US Treasury bill exposure tokenized for institutional on-chain settlement.', metadataSource: 'demo-fixture' }
  },
  {
    rwaId: 902,
    symbol: 'EUR',
    name: 'Euro Tokenized FX',
    slug: 'euro-fx',
    assetType: 'currency',
    rwaRank: 18,
    hasTokens: true,
    averageTokenizedPriceUsd: 1.084,
    tokenizedMarketCapUsd: 410_000_000,
    tokenizedVolume24hUsd: 38_500_000,
    tradfiReferencePriceUsd: 1.083,
    lastUpdated: '2026-12-07T01:07:00.000Z',
    tokens: [
      { symbol: 'EURC', name: 'Euro Coin', cryptoId: 20641, priceUsd: 1.084, marketCapUsd: 410_000_000, volume24hUsd: 38_500_000, issuerId: '6a72fe7072996604d45c6733', issuerName: 'Coinbase' }
    ],
    tradfiMarkets: [{ exchangeName: 'FX Spot', ticker: 'EURUSD', marketUrl: null, priceUsd: 1.083 }],
    info: { website: null, logoUrl: null, employees: null, founded: null, industry: 'Fiat Currency', cik: null, primaryExchange: 'FX Interbank', aboutDescription: 'Regulated Euro-denominated tokenized currency rails for 24/7 FX settlement.', metadataSource: 'demo-fixture' }
  },
  {
    rwaId: 903,
    symbol: 'REALT',
    name: 'Tokenized US Residential Real Estate',
    slug: 'us-residential-real-estate',
    assetType: 'real_estate',
    rwaRank: 24,
    hasTokens: true,
    averageTokenizedPriceUsd: 52.1,
    tokenizedMarketCapUsd: 12_800_000,
    tokenizedVolume24hUsd: 210_000,
    tradfiReferencePriceUsd: null,
    lastUpdated: '2026-12-07T01:07:00.000Z',
    tokens: [
      { symbol: 'REALTOKEN', name: 'RealT Property Basket', cryptoId: 29991, priceUsd: 52.1, marketCapUsd: 12_800_000, volume24hUsd: 210_000, issuerId: null, issuerName: 'Unknown Issuer' }
    ],
    tradfiMarkets: [],
    info: { website: null, logoUrl: null, employees: null, founded: null, industry: 'Real Estate', cik: null, primaryExchange: null, aboutDescription: 'Fractionalized rental real estate deeds tokenized for on-chain yield distribution.', metadataSource: 'demo-fixture' }
  }
];

const DEMO_GLOBAL_METRICS: GlobalMetrics = {
  totalMarketCapUsd: 1_693_547_852_205,
  totalVolume24hUsd: 83_743_034_575,
  btcDominancePct: 54.74,
  activeCryptocurrencies: 7764,
  lastUpdated: '2026-12-07T01:01:59.999Z'
};

interface CmcV5AssetItem {
  rwa_id?: number | string;
  name?: string;
  symbol?: string;
  slug?: string;
  asset_type?: string;
  rwa_rank?: number | string;
  has_tokens?: boolean;
  average_tokenized_price?: number | string | null;
  tokenized_market_cap?: number | string | null;
  tokenized_volume_24h?: number | string | null;
  last_updated?: string;
  quotes?: Array<{
    symbol?: string;
    average_tokenized_price?: number | string | null;
    tokenized_market_cap?: number | string | null;
    tokenized_volume_24h?: number | string | null;
    last_updated?: string;
  }>;
  tokens?: Array<{
    symbol?: string;
    name?: string;
    price?: number | string | null;
    crypto_id?: number | string;
    issuer_id?: string | null;
    issuer_name?: string | null;
    market_cap?: number | string | null;
    volume_24h?: number | string | null;
  }>;
  tradfi_markets?: Array<{
    exchange?: { name?: string | null; slug?: string | null } | null;
    ticker?: string | null;
    market_url?: string | null;
    price?: number | string | null;
    last_price?: number | string | null;
  }>;
  tradfi_price?: number | string | null;
}

interface CmcV5InfoItem {
  rwa_id?: number | string;
  website?: string | null;
  logo?: string | null;
  employees?: number | string | null;
  founded?: string | null;
  industry?: string | null;
  cik?: string | null;
  primary_exchange?: string | null;
  about?: { description?: string | null } | null;
}

interface CmcV5IssuerListResponse {
  data?: {
    total_size?: number;
    has_more?: boolean;
    issuers?: Array<{
      issuer_id?: string;
      name?: string;
      website?: string | null;
      logo?: string | null;
      num_tokens?: number | string | null;
    }>;
  };
}

interface CmcV5IssuerDetailResponse {
  data?: {
    issuer_id?: string;
    name?: string;
    website?: string | null;
    logo?: string | null;
    tokens?: Array<{
      name?: string;
      symbol?: string;
      crypto_id?: number | string;
      rwa_id?: number | string;
    }>;
  };
}

interface CmcKeyInfoResponse {
  data?: {
    plan?: { credit_limit_monthly?: number | string | null };
    usage?: {
      current_month?: {
        credits_used?: number | string | null;
        credits_left?: number | string | null;
      };
    };
  };
}

export class CmcClient {
  private readonly apiKey: string;
  private readonly cacheTtlMs: number;
  private readonly infoCacheTtlMs: number;
  private readonly fetcher: typeof fetch;
  private readonly cache = new Map<string, CacheEntry<unknown>>();
  private readonly lastKnownLive = new Map<string, unknown>();
  private readonly proofs: ApiProofRecord[] = [];
  private readonly budgetStore: BudgetStore;
  private budget: RateLimitBudget;

  constructor(options: CmcClientOptions = {}) {
    this.apiKey = (options.apiKey ?? process.env.CMC_API_KEY ?? '').trim();
    this.cacheTtlMs = options.cacheTtlMs ?? 60_000;
    this.infoCacheTtlMs = options.infoCacheTtlMs ?? INFO_TTL_MS;
    this.fetcher = options.fetcher ?? fetch;
    const defaultStorePath =
      options.budgetFilePath !== undefined
        ? options.budgetFilePath
        : process.env.NODE_ENV === 'test'
          ? null
          : join(tmpdir(), 'cmc-rwa-sentinel-budget.json');
    this.budgetStore = new BudgetStore(defaultStorePath);
    const limit = Math.max(0, options.monthlyLimit ?? 15_000);
    const initialUsed = Math.min(limit, this.budgetStore.loadUsed());
    this.budget = {
      monthlyLimit: limit,
      used: initialUsed,
      remaining: Math.max(0, limit - initialUsed),
      telemetrySource: 'local-estimate',
      lastUpdated: new Date().toISOString()
    };
  }

  public hasApiKey(): boolean {
    return this.apiKey.length > 0;
  }

  public resolveMode(preferredMode?: DataMode): DataMode {
    if (preferredMode === 'demo') return 'demo';
    if (preferredMode === 'live') {
      if (!this.hasApiKey()) {
        throw new CmcApiError({
          status: 400,
          endpoint: 'mode-selection',
          cmcErrorCode: 'MISSING_API_KEY',
          message: 'Live mode requested but CMC_API_KEY is not configured on the server.'
        });
      }
      return 'live';
    }
    return this.hasApiKey() ? 'live' : 'demo';
  }

  public getBudget(): RateLimitBudget {
    return { ...this.budget };
  }

  public getProofs(): ApiProofRecord[] {
    return [...this.proofs];
  }

  public redact(text: string): string {
    if (!this.apiKey) return text;
    return text.split(this.apiKey).join('[REDACTED]');
  }

  private sanitizePayload(payload: unknown): unknown {
    try {
      const serialized = JSON.stringify(payload);
      if (!serialized) return payload;
      const redacted = this.apiKey && serialized.includes(this.apiKey) ? this.redact(serialized) : serialized;
      if (redacted.length <= 1800) {
        return JSON.parse(redacted) as unknown;
      }
      return {
        truncated: true,
        originalBytes: redacted.length,
        preview: `${redacted.slice(0, 1400)}...`
      };
    } catch {
      return { redacted: true };
    }
  }

  private recordProof(proof: Omit<ApiProofRecord, 'receiptSha256'>): ApiProofRecord {
    const receiptSha256 = createHash('sha256')
      .update(
        `${proof.endpoint}|${proof.status}|${proof.timestamp}|${proof.mode}|${proof.source}|${JSON.stringify(proof.sanitizedPayload)}`
      )
      .digest('hex');
    const full: ApiProofRecord = { ...proof, receiptSha256 };
    this.proofs.unshift(full);
    if (this.proofs.length > 20) {
      this.proofs.length = 20;
    }
    return full;
  }

  private async requestCmc<T>(
    endpoint: string,
    ttlMs: number = this.cacheTtlMs,
    defaultCreditCost = 1
  ): Promise<{ data: T; status: number; latencyMs: number; cached: boolean; stale: boolean }> {
    const cached = this.cache.get(endpoint) as CacheEntry<T> | undefined;
    if (cached && cached.expiresAt > Date.now()) {
      return { data: cached.value, status: 200, latencyMs: 0, cached: true, stale: false };
    }

    if (this.budget.remaining <= 0 && defaultCreditCost > 0) {
      const staleData = this.lastKnownLive.get(endpoint) as T | undefined;
      if (staleData !== undefined) {
        this.recordProof({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          endpoint,
          status: 200,
          latencyMs: 0,
          timestamp: new Date().toISOString(),
          mode: 'live',
          source: 'coinmarketcap-v5-rwa',
          cached: true,
          creditCost: 0,
          sanitizedPayload: { stale: true, reason: 'Local credit budget exhausted; serving last cached live snapshot.' }
        });
        return { data: staleData, status: 200, latencyMs: 0, cached: true, stale: true };
      }
      throw new CmcApiError({
        status: 429,
        endpoint,
        cmcErrorCode: 'BUDGET_EXHAUSTED',
        message: `Local CMC API credit budget exhausted (${this.budget.used}/${this.budget.monthlyLimit}).`
      });
    }

    const start = Date.now();
    const response = await this.fetcher(`${CMC_BASE_URL}${endpoint}`, {
      headers: {
        'X-CMC_PRO_API_KEY': this.apiKey,
        Accept: 'application/json'
      }
    });
    const latencyMs = Date.now() - start;

    if (!response.ok) {
      const nextUsed = this.budget.used + defaultCreditCost;
      this.budget = {
        ...this.budget,
        used: nextUsed,
        remaining: Math.max(0, this.budget.monthlyLimit - nextUsed),
        lastUpdated: new Date().toISOString()
      };
      this.budgetStore.saveUsed(nextUsed);

      const rawText = await response.text().catch(() => '');
      let cmcErrorCode: number | string | null = null;
      let cmcMessage = `CMC API ${endpoint} failed with HTTP ${response.status}`;
      try {
        const parsed = JSON.parse(rawText) as { status?: { error_code?: number | string; error_message?: string } };
        if (parsed.status?.error_code !== undefined) cmcErrorCode = parsed.status.error_code;
        if (parsed.status?.error_message) cmcMessage = parsed.status.error_message;
      } catch {
        if (rawText) cmcMessage = `${cmcMessage}: ${rawText.slice(0, 200)}`;
      }

      const safeMessage = this.redact(cmcMessage);
      this.recordProof({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        endpoint,
        status: response.status,
        latencyMs,
        timestamp: new Date().toISOString(),
        mode: 'live',
        source: 'coinmarketcap-v5-rwa',
        cached: false,
        creditCost: defaultCreditCost,
        sanitizedPayload: { error: safeMessage, cmcErrorCode }
      });

      throw new CmcApiError({
        status: response.status,
        endpoint,
        cmcErrorCode,
        message: safeMessage
      });
    }

    const json = (await response.json()) as T;
    const creditCost = toFiniteNumber(
      (json as { status?: { credit_count?: number } })?.status?.credit_count,
      defaultCreditCost
    );
    const nextUsed = this.budget.used + creditCost;
    this.budget = {
      ...this.budget,
      used: nextUsed,
      remaining: Math.max(0, this.budget.monthlyLimit - nextUsed),
      lastUpdated: new Date().toISOString()
    };
    this.budgetStore.saveUsed(nextUsed);

    this.cache.set(endpoint, { value: json, expiresAt: Date.now() + ttlMs });
    this.lastKnownLive.set(endpoint, json);

    this.recordProof({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      endpoint,
      status: response.status,
      latencyMs,
      timestamp: new Date().toISOString(),
      mode: 'live',
      source: 'coinmarketcap-v5-rwa',
      cached: false,
      creditCost,
      sanitizedPayload: this.sanitizePayload(json)
    });

    return { data: json, status: response.status, latencyMs, cached: false, stale: false };
  }

  public async fetchKeyInfo(preferredMode?: DataMode): Promise<RateLimitBudget> {
    const mode = this.resolveMode(preferredMode);
    if (mode === 'demo') {
      return { ...this.budget, telemetrySource: 'local-estimate' };
    }
    try {
      const { data } = await this.requestCmc<CmcKeyInfoResponse>('/v1/key/info', this.cacheTtlMs, 0);
      const monthlyLimit = toFiniteNumber(data.data?.plan?.credit_limit_monthly, this.budget.monthlyLimit);
      const used = toFiniteNumber(data.data?.usage?.current_month?.credits_used, this.budget.used);
      const remaining = toFiniteNumber(
        data.data?.usage?.current_month?.credits_left,
        Math.max(0, monthlyLimit - used)
      );
      this.budget = {
        monthlyLimit,
        used,
        remaining,
        telemetrySource: 'cmc-key-info',
        lastUpdated: new Date().toISOString()
      };
      this.budgetStore.saveUsed(used);
      return { ...this.budget };
    } catch {
      return { ...this.budget, telemetrySource: 'local-estimate' };
    }
  }

  public async fetchGlobalMetrics(
    preferredMode?: DataMode
  ): Promise<{ metrics: GlobalMetrics; mode: DataMode; source: DataSource; stale: boolean }> {
    const mode = this.resolveMode(preferredMode);
    if (mode === 'demo') {
      this.recordProof({
        id: `${Date.now()}-demo-global`,
        endpoint: '/v1/global-metrics/quotes/latest',
        status: 200,
        latencyMs: 1,
        timestamp: new Date().toISOString(),
        mode: 'demo',
        source: 'demo-fixture',
        cached: false,
        creditCost: 0,
        sanitizedPayload: { status: { error_code: 0 }, source: 'demo-fixture', data: DEMO_GLOBAL_METRICS }
      });
      return { metrics: DEMO_GLOBAL_METRICS, mode: 'demo', source: 'demo-fixture', stale: false };
    }

    interface CmcGlobalResponse {
      data?: {
        btc_dominance?: number | string | null;
        active_cryptocurrencies?: number | string | null;
        last_updated?: string;
        quote?: {
          USD?: {
            total_market_cap?: number | string | null;
            total_volume_24h?: number | string | null;
          };
        };
      };
    }

    const { data, stale } = await this.requestCmc<CmcGlobalResponse>('/v1/global-metrics/quotes/latest');
    const usd = data.data?.quote?.USD;
    return {
      mode: 'live',
      source: 'coinmarketcap-v5-rwa',
      stale,
      metrics: {
        totalMarketCapUsd: toFiniteNumber(usd?.total_market_cap),
        totalVolume24hUsd: toFiniteNumber(usd?.total_volume_24h),
        btcDominancePct: toFiniteNumber(data.data?.btc_dominance),
        activeCryptocurrencies: toFiniteNumber(data.data?.active_cryptocurrencies),
        lastUpdated: data.data?.last_updated ?? new Date().toISOString()
      }
    };
  }

  public async fetchRwaInfo(rwaIds: readonly number[]): Promise<Record<number, RwaInfoMetadata>> {
    if (rwaIds.length === 0) return {};
    const endpoint = `/v5/real-world-assets/info?rwa_id=${rwaIds.join(',')}`;
    try {
      const { data } = await this.requestCmc<{ data?: { rwa_assets?: CmcV5InfoItem[] } }>(endpoint, this.infoCacheTtlMs);
      const map: Record<number, RwaInfoMetadata> = {};
      for (const item of data.data?.rwa_assets ?? []) {
        const id = toFiniteNumber(item.rwa_id);
        if (id <= 0) continue;
        map[id] = {
          website: item.website ?? null,
          logoUrl: item.logo ?? null,
          employees: toNullableFiniteNumber(item.employees),
          founded: item.founded ?? null,
          industry: item.industry ?? null,
          cik: item.cik ?? null,
          primaryExchange: item.primary_exchange ?? null,
          aboutDescription: item.about?.description ? item.about.description.slice(0, 600) : null,
          metadataSource: 'cmc-v5-info'
        };
      }
      return map;
    } catch {
      return {};
    }
  }

  public async fetchIssuersList(
    preferredMode?: DataMode,
    limit = 25
  ): Promise<{ issuers: RwaIssuerSummary[]; totalIssuersCount: number; mode: DataMode; source: DataSource }> {
    const mode = this.resolveMode(preferredMode);
    if (mode === 'demo') {
      this.recordProof({
        id: `${Date.now()}-demo-issuers`,
        endpoint: `/v5/real-world-assets/issuers/list?limit=${limit}`,
        status: 200,
        latencyMs: 1,
        timestamp: new Date().toISOString(),
        mode: 'demo',
        source: 'demo-fixture',
        cached: false,
        creditCost: 0,
        sanitizedPayload: { source: 'demo-fixture', total_size: DEMO_ISSUERS.length, issuers: DEMO_ISSUERS.slice(0, 3) }
      });
      return { issuers: DEMO_ISSUERS, totalIssuersCount: DEMO_ISSUERS.length, mode: 'demo', source: 'demo-fixture' };
    }

    try {
      const { data } = await this.requestCmc<CmcV5IssuerListResponse>(
        `/v5/real-world-assets/issuers/list?limit=${Math.min(100, Math.max(1, limit))}`
      );
      const issuers: RwaIssuerSummary[] = (data.data?.issuers ?? []).map((item) => ({
        issuerId: String(item.issuer_id ?? ''),
        name: item.name ?? 'Unknown Issuer',
        website: item.website ?? null,
        logoUrl: item.logo ?? null,
        numTokens: toFiniteNumber(item.num_tokens)
      }));
      return {
        issuers,
        totalIssuersCount: toFiniteNumber(data.data?.total_size, issuers.length),
        mode: 'live',
        source: 'coinmarketcap-v5-rwa'
      };
    } catch {
      return { issuers: [], totalIssuersCount: 0, mode: 'live', source: 'coinmarketcap-v5-rwa' };
    }
  }

  public async fetchIssuerDetail(issuerIdInput: string, preferredMode?: DataMode): Promise<RwaIssuerDetail> {
    const issuerId = sanitizeIssuerId(issuerIdInput);
    const mode = this.resolveMode(preferredMode);
    if (mode === 'demo') {
      const found = DEMO_ISSUERS.find((i) => i.issuerId === issuerId) ?? DEMO_ISSUERS[0];
      const tokens = DEMO_ASSETS.flatMap((asset) =>
        asset.tokens
          .filter((t) => t.issuerId === found.issuerId)
          .map((t) => ({ name: t.name, symbol: t.symbol, cryptoId: t.cryptoId, rwaId: asset.rwaId }))
      );
      this.recordProof({
        id: `${Date.now()}-demo-issuer-detail`,
        endpoint: `/v5/real-world-assets/issuers?issuer_id=${encodeURIComponent(issuerId)}`,
        status: 200,
        latencyMs: 1,
        timestamp: new Date().toISOString(),
        mode: 'demo',
        source: 'demo-fixture',
        cached: false,
        creditCost: 0,
        sanitizedPayload: { source: 'demo-fixture', issuer: found.name, tokenCount: tokens.length }
      });
      return {
        issuerId: found.issuerId,
        name: found.name,
        website: found.website,
        logoUrl: found.logoUrl,
        tokens,
        mode: 'demo',
        source: 'demo-fixture'
      };
    }

    const endpoint = `/v5/real-world-assets/issuers?issuer_id=${encodeURIComponent(issuerId)}`;
    const { data } = await this.requestCmc<CmcV5IssuerDetailResponse>(endpoint);
    return {
      issuerId: data.data?.issuer_id ?? issuerId,
      name: data.data?.name ?? 'Unknown Issuer',
      website: data.data?.website ?? null,
      logoUrl: data.data?.logo ?? null,
      tokens: (data.data?.tokens ?? []).map((t) => ({
        name: t.name ?? t.symbol ?? 'Unknown Token',
        symbol: t.symbol ?? 'UNKNOWN',
        cryptoId: toFiniteNumber(t.crypto_id),
        rwaId: toFiniteNumber(t.rwa_id)
      })),
      mode: 'live',
      source: 'coinmarketcap-v5-rwa'
    };
  }

  public async fetchRwaHistorical(
    rwaId: number,
    daysInput = 14,
    preferredMode?: DataMode
  ): Promise<RwaHistoricalResponse> {
    if (!Number.isInteger(rwaId) || rwaId <= 0) {
      throw new CmcApiError({
        status: 400,
        endpoint: 'rwa-historical',
        cmcErrorCode: 'INVALID_RWA_ID',
        message: `Invalid rwa_id "${rwaId}". Expected a positive integer.`
      });
    }
    const days = Math.min(30, Math.max(2, Math.floor(daysInput)));
    const mode = this.resolveMode(preferredMode);

    if (mode === 'demo') {
      const demo = DEMO_ASSETS.find((a) => a.rwaId === rwaId) ?? DEMO_ASSETS[0];
      const basePrice = demo.averageTokenizedPriceUsd;
      const baseCap = demo.tokenizedMarketCapUsd;
      const baseVol = demo.tokenizedVolume24hUsd;
      const now = Date.now();
      const points: RwaHistoricalPoint[] = Array.from({ length: days }, (_, idx) => {
        const dayOffset = days - 1 - idx;
        const drift = 1 + Math.sin((idx + rwaId) * 0.6) * 0.018 + (idx - days / 2) * 0.0025;
        return {
          timestamp: new Date(now - dayOffset * 86_400_000).toISOString(),
          priceUsd: Math.round(basePrice * drift * 100) / 100,
          marketCapUsd: Math.round(baseCap * drift),
          volume24hUsd: Math.round(baseVol * (0.85 + ((idx * 37) % 30) / 100))
        };
      });
      const stats = computeHistoricalStats(points);
      const proof = this.recordProof({
        id: `${Date.now()}-demo-hist`,
        endpoint: `/v5/real-world-assets/quotes/historical?rwa_id=${rwaId}&count=${days}&interval=daily`,
        status: 200,
        latencyMs: 1,
        timestamp: new Date().toISOString(),
        mode: 'demo',
        source: 'demo-fixture',
        cached: false,
        creditCost: 0,
        sanitizedPayload: { source: 'demo-fixture', rwa_id: rwaId, points: points.length }
      });
      return {
        rwaId: demo.rwaId,
        symbol: demo.symbol,
        name: demo.name,
        days,
        points,
        ...stats,
        mode: 'demo',
        source: 'demo-fixture',
        receiptSha256: proof.receiptSha256
      };
    }

    interface CmcV5HistoricalResponse {
      data?: {
        rwa_assets?: Array<{
          rwa_id?: number | string;
          symbol?: string;
          name?: string;
          quotes?: Array<{
            timestamp?: string;
            average_tokenized_price?: number | string | null;
            tokenized_market_cap?: number | string | null;
            tokenized_volume_24h?: number | string | null;
          }>;
        }>;
      };
    }

    const endpoint = `/v5/real-world-assets/quotes/historical?rwa_id=${rwaId}&count=${days}&interval=daily`;
    const { data } = await this.requestCmc<CmcV5HistoricalResponse>(endpoint, 300_000);
    const asset = data.data?.rwa_assets?.[0];
    const points: RwaHistoricalPoint[] = (asset?.quotes ?? []).map((q) => ({
      timestamp: q.timestamp ?? new Date().toISOString(),
      priceUsd: toFiniteNumber(q.average_tokenized_price),
      marketCapUsd: toFiniteNumber(q.tokenized_market_cap),
      volume24hUsd: toFiniteNumber(q.tokenized_volume_24h)
    }));
    const stats = computeHistoricalStats(points);
    const latestProof = this.proofs.find((p) => p.endpoint === endpoint);
    const receiptSha256 =
      latestProof?.receiptSha256 ??
      createHash('sha256').update(`${endpoint}|${points.length}|${points[points.length - 1]?.timestamp ?? ''}`).digest('hex');

    return {
      rwaId: toFiniteNumber(asset?.rwa_id, rwaId),
      symbol: (asset?.symbol ?? `RWA-${rwaId}`).toUpperCase(),
      name: asset?.name ?? `RWA #${rwaId}`,
      days,
      points,
      ...stats,
      mode: 'live',
      source: 'coinmarketcap-v5-rwa',
      receiptSha256
    };
  }

  private mapV5Asset(
    base: CmcV5AssetItem,
    quoteItem: CmcV5AssetItem | undefined,
    infoMap: Record<number, RwaInfoMetadata>
  ): RawRwaAsset {
    const merged = quoteItem ?? base;
    const rwaId = toFiniteNumber(merged.rwa_id ?? base.rwa_id);
    const usdQuote = merged.quotes?.find((q) => q.symbol === 'USD') ?? merged.quotes?.[0];
    const assetType: RwaAssetType = isValidAssetType(merged.asset_type)
      ? merged.asset_type
      : isValidAssetType(base.asset_type)
        ? base.asset_type
        : 'stock';

    const tokens: RwaTokenInstance[] = (quoteItem?.tokens ?? base.tokens ?? []).map((t) => ({
      symbol: t.symbol ?? 'UNKNOWN',
      name: t.name ?? t.symbol ?? 'Unknown Token',
      cryptoId: toFiniteNumber(t.crypto_id),
      priceUsd: toNullableFiniteNumber(t.price),
      marketCapUsd: toNullableFiniteNumber(t.market_cap),
      volume24hUsd: toNullableFiniteNumber(t.volume_24h),
      issuerId: t.issuer_id ?? null,
      issuerName: typeof t.issuer_name === 'string' && t.issuer_name.trim() !== '' ? t.issuer_name : 'Unknown Issuer'
    }));

    const tradfiMarkets: TradFiMarketRef[] = (quoteItem?.tradfi_markets ?? base.tradfi_markets ?? []).map((m) => ({
      exchangeName: m.exchange?.name ?? 'TradFi',
      ticker: m.ticker ?? merged.symbol ?? '',
      marketUrl: m.market_url ?? null,
      priceUsd: toNullableFiniteNumber(m.price ?? m.last_price)
    }));

    const tradfiReferencePriceUsd =
      toNullableFiniteNumber(quoteItem?.tradfi_price ?? base.tradfi_price) ??
      tradfiMarkets.find((m) => m.priceUsd !== null)?.priceUsd ??
      null;

    return {
      rwaId,
      symbol: (merged.symbol ?? base.symbol ?? 'UNKNOWN').toUpperCase(),
      name: merged.name ?? base.name ?? 'Unknown RWA',
      slug: merged.slug ?? base.slug ?? String(rwaId),
      assetType,
      rwaRank: toFiniteNumber(merged.rwa_rank ?? base.rwa_rank),
      hasTokens: Boolean(merged.has_tokens ?? base.has_tokens ?? tokens.length > 0),
      averageTokenizedPriceUsd: toFiniteNumber(merged.average_tokenized_price ?? usdQuote?.average_tokenized_price),
      tokenizedMarketCapUsd: toFiniteNumber(merged.tokenized_market_cap ?? usdQuote?.tokenized_market_cap),
      tokenizedVolume24hUsd: toFiniteNumber(merged.tokenized_volume_24h ?? usdQuote?.tokenized_volume_24h),
      tradfiReferencePriceUsd,
      lastUpdated: merged.last_updated ?? usdQuote?.last_updated ?? new Date().toISOString(),
      tokens,
      tradfiMarkets,
      info: infoMap[rwaId] ?? {
        website: null,
        logoUrl: null,
        employees: null,
        founded: null,
        industry: null,
        cik: null,
        primaryExchange: null,
        aboutDescription: null,
        metadataSource: 'unavailable'
      }
    };
  }

  public async fetchRwaAssets(
    options: {
      assetType?: RwaAssetType;
      limit?: number;
      extraSymbols?: readonly string[];
      preferredMode?: DataMode;
    } = {}
  ): Promise<{
    assets: RawRwaAsset[];
    totalUniverseSize: number;
    mode: DataMode;
    source: DataSource;
    stale: boolean;
    extraSymbols: string[];
  }> {
    const extraSymbols = sanitizeExtraSymbols(options.extraSymbols);
    const mode = this.resolveMode(options.preferredMode);
    const limit = Math.min(50, Math.max(1, options.limit ?? 20));

    if (mode === 'demo') {
      const filtered = options.assetType
        ? DEMO_ASSETS.filter((a) => a.assetType === options.assetType)
        : DEMO_ASSETS;
      this.recordProof({
        id: `${Date.now()}-demo-v5-list`,
        endpoint: `/v5/real-world-assets/assets/list?limit=${limit}${options.assetType ? `&asset_type=${options.assetType}` : ''}`,
        status: 200,
        latencyMs: 1,
        timestamp: new Date().toISOString(),
        mode: 'demo',
        source: 'demo-fixture',
        cached: false,
        creditCost: 0,
        sanitizedPayload: { source: 'demo-fixture', total_size: 7942, returned: filtered.length, sample: filtered.slice(0, 2) }
      });
      return {
        assets: filtered,
        totalUniverseSize: 7942,
        mode: 'demo',
        source: 'demo-fixture',
        stale: false,
        extraSymbols
      };
    }

    const listEndpoint = `/v5/real-world-assets/assets/list?limit=${limit}${options.assetType ? `&asset_type=${encodeURIComponent(options.assetType)}` : ''}`;
    const listRes = await this.requestCmc<{
      data?: { total_size?: number; has_more?: boolean; rwa_assets?: CmcV5AssetItem[] };
    }>(listEndpoint);

    let stale = listRes.stale;
    const seenIds = new Set<number>();
    const baseItems: CmcV5AssetItem[] = [];
    for (const item of listRes.data.data?.rwa_assets ?? []) {
      const id = toFiniteNumber(item.rwa_id);
      if (id > 0 && !seenIds.has(id)) {
        seenIds.add(id);
        baseItems.push(item);
      }
    }
    const totalUniverseSize = toFiniteNumber(listRes.data.data?.total_size, baseItems.length);

    if (extraSymbols.length > 0) {
      const mapEndpoint = `/v5/real-world-assets/map?symbol=${encodeURIComponent(extraSymbols.join(','))}`;
      try {
        const mapRes = await this.requestCmc<{ data?: { rwa_assets?: CmcV5AssetItem[] } }>(mapEndpoint, this.cacheTtlMs, 0);
        const existingIds = new Set(baseItems.map((i) => toFiniteNumber(i.rwa_id)));
        for (const mapped of mapRes.data.data?.rwa_assets ?? []) {
          const id = toFiniteNumber(mapped.rwa_id);
          if (id > 0 && !existingIds.has(id)) {
            baseItems.push(mapped);
            existingIds.add(id);
          }
        }
      } catch (err) {
        // CMC /v5/real-world-assets/map returns HTTP 400 when a ticker is not in the RWA universe;
        // keep the main screener intact while preserving the 400 proof record.
        if (!(err instanceof CmcApiError && err.diagnostic.status === 400)) {
          throw err;
        }
      }
    }

    const rwaIds = baseItems.map((i) => toFiniteNumber(i.rwa_id)).filter((id) => id > 0);
    if (rwaIds.length === 0) {
      return { assets: [], totalUniverseSize, mode: 'live', source: 'coinmarketcap-v5-rwa', stale, extraSymbols };
    }

    const quotesEndpoint = `/v5/real-world-assets/quotes/latest?rwa_id=${rwaIds.join(',')}`;
    const [quotesRes, infoMap] = await Promise.all([
      this.requestCmc<{ data?: { rwa_assets?: CmcV5AssetItem[] } }>(quotesEndpoint),
      this.fetchRwaInfo(rwaIds)
    ]);
    stale = stale || quotesRes.stale;

    const quoteById = new Map<number, CmcV5AssetItem>();
    for (const q of quotesRes.data.data?.rwa_assets ?? []) {
      const id = toFiniteNumber(q.rwa_id);
      if (id > 0) quoteById.set(id, q);
    }

    const assets = baseItems.map((base) => {
      const id = toFiniteNumber(base.rwa_id);
      return this.mapV5Asset(base, quoteById.get(id), infoMap);
    });

    return { assets, totalUniverseSize, mode: 'live', source: 'coinmarketcap-v5-rwa', stale, extraSymbols };
  }
}
