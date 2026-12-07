import type { RankedRwaAsset, RwaAssetType } from '../types';

export function formatUsd(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—';
  if (value >= 1_000_000_000_000) return `$${(value / 1_000_000_000_000).toFixed(2)}T`;
  if (value >= 1_000_000_000) return `$${(value / 1_000_000_000).toFixed(2)}B`;
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 10_000) return `$${(value / 1_000).toFixed(1)}K`;
  if (value >= 10) return `$${value.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
  return `$${value.toLocaleString(undefined, { maximumFractionDigits: 4 })}`;
}

export function formatPct(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return 'N/A';
  return `${value >= 0 ? '+' : ''}${value.toFixed(2)}%`;
}

export function formatAssetType(assetType: RwaAssetType | 'all'): string {
  switch (assetType) {
    case 'all':
      return 'All Types';
    case 'stock':
      return 'Stock';
    case 'commodity':
      return 'Commodity';
    case 'currency':
      return 'Currency';
    case 'government_security':
      return 'Gov Security';
    case 'etf':
      return 'ETF';
    case 'real_estate':
      return 'Real Estate';
  }
}

export function buildRwaCsv(assets: RankedRwaAsset[]): string {
  const headers = [
    'Rank',
    'RWA_ID',
    'Symbol',
    'Name',
    'Asset_Type',
    'Avg_Tokenized_Price_USD',
    'TradFi_Ref_Price_USD',
    'Peg_Spread_Pct',
    'Peg_Status',
    'Token_Count',
    'Tokenized_Volume_24h_USD',
    'Tokenized_Market_Cap_USD',
    'Market_Share_Pct',
    'Turnover_Score',
    'MarketCap_Scale_Score',
    'Liquidity_Score',
    'Risk_Tier'
  ];
  const rows = assets.map((a) => [
    a.rank,
    a.rwaId,
    a.symbol,
    `"${a.name.replace(/"/g, '""')}"`,
    a.assetType,
    a.averageTokenizedPriceUsd,
    a.tradfiReferencePriceUsd ?? '',
    a.pegSpreadPct ?? '',
    a.pegStatus,
    a.tokens.length,
    a.tokenizedVolume24hUsd,
    a.tokenizedMarketCapUsd,
    a.marketSharePct,
    a.turnoverComponent,
    a.marketCapScaleComponent,
    a.liquidityScore,
    a.riskTier
  ]);
  return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
}

export function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
