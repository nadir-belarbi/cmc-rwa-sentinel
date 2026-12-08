# CoinMarketCap API Evidence (9 Live Endpoints)

> **Live Capture Status:** VERIFIED LIVE CAPTURE (2026-12-08T21:41:57.197Z)

## Live Capture Summary (7 `/v5/real-world-assets/*` + 2 `/v1/*` Endpoints)

| Endpoint Purpose | Path | Status | Latency | Credit Cost |
|---|---|---|---|---|
| RWA Map (Zero-Credit Resolver) | `GET /v5/real-world-assets/map?limit=10` | HTTP 200 | 241 ms | 0 |
| RWA Assets List (Paginated Screener) | `GET /v5/real-world-assets/assets/list?limit=15` | HTTP 200 | 218 ms | 1 |
| RWA Quotes Latest (Aggregates + Tokens + TradFi) | `GET /v5/real-world-assets/quotes/latest?rwa_id=1,3,7` | HTTP 200 | 379 ms | 1 |
| RWA Static Metadata Info | `GET /v5/real-world-assets/info?rwa_id=1,3,7` | HTTP 200 | 369 ms | 1 |
| RWA 14-Day Historical Quotes | `GET /v5/real-world-assets/quotes/historical?rwa_id=1&count=14&interval=daily` | HTTP 200 | 343 ms | 1 |
| RWA Issuers List | `GET /v5/real-world-assets/issuers/list?limit=15` | HTTP 200 | 430 ms | 1 |
| RWA Single Issuer Dossier | `GET /v5/real-world-assets/issuers?issuer_id=6878977dcbbf471de3366e85` | HTTP 200 | 315 ms | 1 |
| Global Crypto Metrics | `GET /v1/global-metrics/quotes/latest` | HTTP 200 | 335 ms | 1 |
| API Key Credit Telemetry | `GET /v1/key/info` | HTTP 200 | 315 ms | 0 |

## Server-Side Request Code
From [`server/src/cmcClient.ts`](./server/src/cmcClient.ts):
```ts
const response = await this.fetcher(`${CMC_BASE_URL}${endpoint}`, {
  headers: {
    'X-CMC_PRO_API_KEY': this.apiKey,
    Accept: 'application/json'
  }
});
```

## Sanitized Live Response Snapshots

### RWA Map (Zero-Credit Resolver) (`GET /v5/real-world-assets/map?limit=10`)
- **HTTP Status:** 200
- **Latency:** 241 ms
- **Credit Count:** 0
- **Timestamp:** 2026-12-08T21:41:57.442Z
```json
{
  "data": {
    "rwa_assets": [
      {
        "name": "Gold",
        "symbol": "GOLD",
        "slug": "gold",
        "rwa_id": 1,
        "asset_type": "commodity",
        "rwa_rank": 1,
        "has_tokens": true,
        "first_historical_data": "2009-09-27T00:00:00.000Z",
        "last_historical_data": "2026-12-08T21:40:00.000Z"
      },
      {
        "name": "Nvidia Corp",
        "symbol": "NVDA",
        "slug": "nvidia",
        "rwa_id": 2,
        "asset_type": "stock",
        "rwa_rank": 5,
        "has_tokens": true,
        "first_historical_data": "2003-09-07T04:00:00.000Z",
        "last_historical_data": "2026-12-08T21:35:00.000Z"
      },
      {
        "name": "Apple Inc.",
        "symbol": "AAPL",
        "slug": "apple",
        "rwa_id": 3,
        "asset_type": "stock",
        "rwa_rank": 2,
        "has_tokens": true,
        "first_historical_data": "2003-09-07T04:00:00.000Z",
        "last_historical_data": "2026-12-08T21:40:00.000Z"
      },
      {
        "name": "Alphabet Inc Class A",
        "symbol": "GOOGL",
        "slug": "google",
        "rwa_id": 4,
        "asset_type": "stock",
        "rwa_rank": 4,
        "has_tokens": true,

```

### RWA Assets List (Paginated Screener) (`GET /v5/real-world-assets/assets/list?limit=15`)
- **HTTP Status:** 200
- **Latency:** 218 ms
- **Credit Count:** 1
- **Timestamp:** 2026-12-08T21:41:57.661Z
```json
{
  "data": {
    "total_size": 7942,
    "has_more": true,
    "rwa_assets": [
      {
        "name": "Gold",
        "symbol": "GOLD",
        "slug": "gold",
        "quotes": [
          {
            "symbol": "USD",
            "crypto_id": 2781,
            "average_tokenized_price": 3734.5511034583305,
            "tokenized_market_cap": 4552054339.581921,
            "tokenized_volume_24h": 390978591.8807465,
            "last_updated": "2026-12-08T21:41:04.000Z"
          }
        ],
        "rwa_id": 1,
        "asset_type": "commodity",
        "rwa_rank": 1,
        "has_tokens": true,
        "average_tokenized_price": 3734.5511034583305,
        "tokenized_market_cap": 4552054339.581921,
        "tokenized_volume_24h": 390978591.8807465,
        "last_updated": "2026-12-08T21:41:14.000Z"
      },
      {
        "name": "Apple Inc.",
        "symbol": "AAPL",
        "slug": "apple",
        "quotes": [
          {
            "symbol": "USD",
            "crypto_id": 2781,
            "average_tokenized_price": 353.4408802713235,
            "tokenized_market_cap": 34127356.571363166,
            "tokenized_volume_24h": 16315907.53604055,
            "last_updated
```

### RWA Quotes Latest (Aggregates + Tokens + TradFi) (`GET /v5/real-world-assets/quotes/latest?rwa_id=1,3,7`)
- **HTTP Status:** 200
- **Latency:** 379 ms
- **Credit Count:** 1
- **Timestamp:** 2026-12-08T21:41:58.041Z
```json
{
  "data": {
    "rwa_assets": [
      {
        "name": "Gold",
        "symbol": "GOLD",
        "slug": "gold",
        "quotes": [
          {
            "symbol": "USD",
            "crypto_id": 2781,
            "average_tokenized_price": 3734.5511034583305,
            "tokenized_market_cap": 4552054339.581921,
            "tokenized_volume_24h": 390978591.8807465,
            "last_updated": "2026-12-08T21:41:04.000Z"
          }
        ],
        "rwa_id": 1,
        "asset_type": "commodity",
        "rwa_rank": 1,
        "has_tokens": true,
        "average_tokenized_price": 3734.5511034583305,
        "tokenized_market_cap": 4552054339.581921,
        "tokenized_volume_24h": 390978591.8807465,
        "last_updated": "2026-12-08T21:41:14.939Z",
        "tokens": [
          {
            "symbol": "PAXG",
            "name": "PAX Gold",
            "price": 3734.6032137116244,
            "crypto_id": 4705,
            "issuer_id": "68904c24abae9b5b9fb35815",
            "issuer_name": "Paxos",
            "market_cap": 1649345821.778816,
            "volume_24h": 103101967.70811357
          },
          {
            "symbol": "XAUt",
            "name": "Tether G
```

### RWA Static Metadata Info (`GET /v5/real-world-assets/info?rwa_id=1,3,7`)
- **HTTP Status:** 200
- **Latency:** 369 ms
- **Credit Count:** 1
- **Timestamp:** 2026-12-08T21:41:58.411Z
```json
{
  "data": {
    "rwa_assets": [
      {
        "name": "Gold",
        "symbol": "GOLD",
        "slug": "gold",
        "website": null,
        "employees": null,
        "founded": null,
        "industry": null,
        "cik": null,
        "about": {
          "description": "### What is gold, and why is it considered a safe-haven asset?\n\nWhen markets turn volatile, many investors shift to assets they perceive as stable. Gold tops that list.\n\nGold is a physical commodity and monetary metal that has served as a store of value for thousands of years. It’s considered a “safe haven” because it historically retains purchasing power during inflation, political instability, or financial crises. Unlike fiat currencies, gold cannot be printed or debased by central banks. It doesn’t default, it doesn’t rely on a counterparty, and it tends to perform well when trust in the financial system erodes.\n\n\n### Who controls gold production globally?\n\nNo single entity owns the gold market - but production is concentrated.\n\nGold is mined across the globe, with major producers including China, Russia, Australia, the U.S., and Canada. While governments regulate extraction, most gold mi
```

### RWA 14-Day Historical Quotes (`GET /v5/real-world-assets/quotes/historical?rwa_id=1&count=14&interval=daily`)
- **HTTP Status:** 200
- **Latency:** 343 ms
- **Credit Count:** 1
- **Timestamp:** 2026-12-08T21:41:58.755Z
```json
{
  "data": {
    "rwa_assets": [
      {
        "name": "Gold",
        "symbol": "GOLD",
        "slug": "gold",
        "quotes": [
          {
            "timestamp": "2026-11-25T00:00:00.000Z",
            "convert_id": 2781,
            "convert_symbol": "USD",
            "average_tokenized_price": 3540.0066391070263,
            "tokenized_market_cap": 4340899637.040263,
            "tokenized_volume_24h": 285910521.1024559
          },
          {
            "timestamp": "2026-11-26T00:00:00.000Z",
            "convert_id": 2781,
            "convert_symbol": "USD",
            "average_tokenized_price": 3572.375545554004,
            "tokenized_market_cap": 4379332805.836586,
            "tokenized_volume_24h": 476244601.7333282
          },
          {
            "timestamp": "2026-11-27T00:00:00.000Z",
            "convert_id": 2781,
            "convert_symbol": "USD",
            "average_tokenized_price": 3557.3707300152105,
            "tokenized_market_cap": 4360930143.494134,
            "tokenized_volume_24h": 213265465.09129775
          },
          {
            "timestamp": "2026-11-28T00:00:00.000Z",
            "convert_id": 2781,
            "convert_s
```

### RWA Issuers List (`GET /v5/real-world-assets/issuers/list?limit=15`)
- **HTTP Status:** 200
- **Latency:** 430 ms
- **Credit Count:** 1
- **Timestamp:** 2026-12-08T21:41:59.186Z
```json
{
  "data": {
    "issuers": [
      {
        "name": "Backed Assets",
        "website": "https://assets.backed.fi/",
        "logo": null,
        "issuer_id": "6878977dcbbf471de3366e85",
        "num_tokens": 1218
      },
      {
        "name": "Backpack",
        "website": "https://backpack.exchange",
        "logo": "https://s2.coinmarketcap.com/static/img/issuer/M7sS2GzR_400x400.png",
        "issuer_id": "6a2d54b697c45356b1a634f4",
        "num_tokens": 17
      },
      {
        "name": "Bitget Assets",
        "website": "https://www.bitget.com/",
        "logo": null,
        "issuer_id": "68a80be20135f56ec3188cdc",
        "num_tokens": 0
      },
      {
        "name": "bStocks",
        "website": null,
        "logo": "https://s2.coinmarketcap.com/static/img/issuer/Untitled_design__2_.png",
        "issuer_id": "6a2aed5097c45356b1a5f710",
        "num_tokens": 126
      },
      {
        "name": "Coinbase",
        "website": "https://www.coinbase.com/en-sg/tokenize",
        "logo": "https://s2.coinmarketcap.com/static/img/issuer/m_UOfXvz_400x400.png",
        "issuer_id": "6a72fe7072996604d45c6733",
        "num_tokens": 251
      },
      {
        "name": "
```

### RWA Single Issuer Dossier (`GET /v5/real-world-assets/issuers?issuer_id=6878977dcbbf471de3366e85`)
- **HTTP Status:** 200
- **Latency:** 315 ms
- **Credit Count:** 1
- **Timestamp:** 2026-12-08T21:41:59.502Z
```json
{
  "data": {
    "name": "Backed Assets",
    "website": "https://assets.backed.fi/",
    "tokens": [
      {
        "name": "Coinbase tokenized stock (xStock)",
        "symbol": "COINX",
        "crypto_id": 36989,
        "rwa_id": 82
      },
      {
        "name": "NVIDIA tokenized stock (xStock)",
        "symbol": "NVDAX",
        "crypto_id": 36992,
        "rwa_id": 2
      },
      {
        "name": "Apple tokenized stock (xStock)",
        "symbol": "AAPLX",
        "crypto_id": 36994,
        "rwa_id": 3
      },
      {
        "name": "MicroStrategy tokenized stock (xStock)",
        "symbol": "MSTRX",
        "crypto_id": 37003,
        "rwa_id": 114
      },
      {
        "name": "Tesla tokenized stock (xStock)",
        "symbol": "TSLAX",
        "crypto_id": 37004,
        "rwa_id": 14
      },
      {
        "name": "Circle tokenized stock (xStock)",
        "symbol": "CRCLX",
        "crypto_id": 37005,
        "rwa_id": 115
      },
      {
        "name": "SP500 tokenized ETF (xStock)",
        "symbol": "SPYX",
        "crypto_id": 37006,
        "rwa_id": 86
      },
      {
        "name": "Abbott tokenized stock (xStock)",
        "symbol": "ABTX",
 
```

### Global Crypto Metrics (`GET /v1/global-metrics/quotes/latest`)
- **HTTP Status:** 200
- **Latency:** 335 ms
- **Credit Count:** 1
- **Timestamp:** 2026-12-08T21:41:59.838Z
```json
{
  "data": {
    "quote": {
      "USD": {
        "total_market_cap": 1721096355027.6187,
        "total_volume_24h": 66576646526.77,
        "total_volume_24h_reported": 505059946823.22,
        "altcoin_volume_24h": 37370635885.38346,
        "altcoin_volume_24h_reported": 311905982346.274,
        "altcoin_market_cap": 767402469064.8046,
        "defi_volume_24h": 9269482468.053747,
        "defi_market_cap": 53401810590.647804,
        "defi_volume_24h_reported": 153003094867.61377,
        "defi_24h_percentage_change": -12.0097477195,
        "stablecoin_volume_24h": 68792611526.58948,
        "stablecoin_volume_24h_reported": 491352956319.61615,
        "stablecoin_market_cap": 264216104167.57297,
        "stablecoin_24h_percentage_change": -28.6560915343,
        "derivatives_volume_24h": 691671174483.8898,
        "derivatives_volume_24h_reported": 716124175712.4258,
        "derivatives_24h_percentage_change": -20.7742210401,
        "total_market_cap_yesterday": 1726581110464.838,
        "total_volume_24h_yesterday": 93266453525.59,
        "total_market_cap_yesterday_percentage_change": -0.31766567,
        "total_volume_24h_yesterday_percentage_change": -28.61672765,
```

### API Key Credit Telemetry (`GET /v1/key/info`)
- **HTTP Status:** 200
- **Latency:** 315 ms
- **Credit Count:** 0
- **Timestamp:** 2026-12-08T21:42:00.154Z
```json
{
  "data": {
    "plan": {
      "credit_limit_monthly": 15000,
      "credit_limit_monthly_reset": "In 23 days, 2 hours, 18 minutes",
      "credit_limit_monthly_reset_timestamp": "2027-01-01T00:00:00.000Z",
      "rate_limit_minute": 50
    },
    "usage": {
      "current_minute": {
        "requests_made": 9,
        "requests_left": 41
      },
      "current_day": {
        "credits_used": 8
      },
      "current_month": {
        "credits_used": 113,
        "credits_left": 14887
      }
    }
  },
  "status": {
    "timestamp": "2026-12-08T21:41:58.700Z",
    "error_code": 0,
    "error_message": null,
    "elapsed": 6,
    "credit_count": 0,
    "notice": null
  }
}
```
