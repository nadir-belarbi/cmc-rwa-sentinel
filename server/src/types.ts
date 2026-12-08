export const VALID_RWA_ASSET_TYPES = [
  'stock',
  'commodity',
  'currency',
  'government_security',
  'etf',
  'real_estate'
] as const;

export type RwaAssetType = (typeof VALID_RWA_ASSET_TYPES)[number];
export type RiskTier = 'LOW' | 'MEDIUM' | 'HIGH';
export type PegStatus = 'TIGHT_PEG' | 'MILD_SPREAD' | 'PEG_ANOMALY' | 'N/A';
export type ConcentrationTier = 'DIVERSIFIED' | 'MODERATE' | 'CONCENTRATED';
export type DataMode = 'live' | 'demo';
export type DataSource = 'coinmarketcap-v5-rwa' | 'demo-fixture';
export type TelemetrySource = 'cmc-key-info' | 'local-estimate';

export interface RwaTokenInstance {
  symbol: string;
  name: string;
  cryptoId: number;
  priceUsd: number | null;
  marketCapUsd: number | null;
  volume24hUsd: number | null;
  issuerId: string | null;
  issuerName: string;
}

export interface TradFiMarketRef {
  exchangeName: string;
  ticker: string;
  marketUrl: string | null;
  priceUsd: number | null;
}

export interface RwaInfoMetadata {
  website: string | null;
  logoUrl: string | null;
  employees: number | null;
  founded: string | null;
  industry: string | null;
  cik: string | null;
  primaryExchange: string | null;
  aboutDescription: string | null;
  metadataSource: 'cmc-v5-info' | 'demo-fixture' | 'unavailable';
}

export interface RwaIssuerSummary {
  issuerId: string;
  name: string;
  website: string | null;
  logoUrl: string | null;
  numTokens: number;
}

export interface RwaIssuerTokenRef {
  name: string;
  symbol: string;
  cryptoId: number;
  rwaId: number;
}

export interface RwaIssuerDetail {
  issuerId: string;
  name: string;
  website: string | null;
  logoUrl: string | null;
  tokens: RwaIssuerTokenRef[];
  mode: DataMode;
  source: DataSource;
}

export interface RwaHistoricalPoint {
  timestamp: string;
  priceUsd: number;
  marketCapUsd: number;
  volume24hUsd: number;
}

export interface RwaHistoricalResponse {
  rwaId: number;
  symbol: string;
  name: string;
  days: number;
  points: RwaHistoricalPoint[];
  periodReturnPct: number | null;
  annualizedVolPct: number | null;
  mode: DataMode;
  source: DataSource;
  receiptSha256: string;
}

export interface SentinelAlertItem {
  id: string;
  severity: 'CRITICAL' | 'WARNING';
  rule: 'HIGH_CONCENTRATION' | 'PEG_OR_DISPERSION' | 'LOW_LIQUIDITY';
  rwaId: number;
  symbol: string;
  message: string;
  metricValue: number;
}

export interface RawRwaAsset {
  rwaId: number;
  symbol: string;
  name: string;
  slug: string;
  assetType: RwaAssetType;
  rwaRank: number;
  hasTokens: boolean;
  averageTokenizedPriceUsd: number;
  tokenizedMarketCapUsd: number;
  tokenizedVolume24hUsd: number;
  tradfiReferencePriceUsd: number | null;
  lastUpdated: string;
  tokens: RwaTokenInstance[];
  tradfiMarkets: TradFiMarketRef[];
  info: RwaInfoMetadata;
}

export interface RankedRwaAsset extends RawRwaAsset {
  turnoverComponent: number;
  marketCapScaleComponent: number;
  liquidityScore: number;
  pegSpreadPct: number | null;
  pegStatus: PegStatus;
  maxTokenDispersionPct: number | null;
  issuerHhi: number;
  issuerConcentrationTier: ConcentrationTier;
  dominantIssuerName: string | null;
  riskTier: RiskTier;
  marketSharePct: number;
  rank: number;
}

export interface GlobalMetrics {
  totalMarketCapUsd: number;
  totalVolume24hUsd: number;
  btcDominancePct: number;
  activeCryptocurrencies: number;
  lastUpdated: string;
}

export interface ApiProofRecord {
  id: string;
  endpoint: string;
  status: number;
  latencyMs: number;
  timestamp: string;
  mode: DataMode;
  source: DataSource;
  cached: boolean;
  creditCost: number;
  receiptSha256: string;
  sanitizedPayload: unknown;
}

export interface RateLimitBudget {
  monthlyLimit: number;
  used: number;
  remaining: number;
  telemetrySource: TelemetrySource;
  lastUpdated: string;
}

export interface CmcErrorDiagnostic {
  status: number;
  endpoint: string;
  cmcErrorCode: number | string | null;
  message: string;
}

export interface RwaDashboardResponse {
  mode: DataMode;
  source: DataSource;
  stale: boolean;
  environment: string;
  assetTypeFilter: RwaAssetType | 'all';
  extraSymbols: string[];
  totalUniverseSize: number;
  totalIssuersCount: number;
  portfolioIssuerHhi: number;
  alerts: SentinelAlertItem[];
  assets: RankedRwaAsset[];
  issuers: RwaIssuerSummary[];
  globalMetrics: GlobalMetrics;
  totalRwaMarketCapUsd: number;
  totalRwaVolume24hUsd: number;
  rwaShareOfCryptoPct: number;
  budget: RateLimitBudget;
  proofs: ApiProofRecord[];
}
