# CoinMarketCap API Evidence (8 Live Endpoints)

> **Live Capture Status:** VERIFIED LIVE CAPTURE (2026-12-07T01:13:40.031Z)

## Live Capture Summary (6 `/v5/real-world-assets/*` + 2 `/v1/*` Endpoints)

| Endpoint Purpose | Path | Status | Latency | Credit Cost |
|---|---|---|---|---|
| RWA Map (Zero-Credit Resolver) | `GET /v5/real-world-assets/map?limit=10` | HTTP 200 | 398 ms | 0 |
| RWA Assets List (Paginated Screener) | `GET /v5/real-world-assets/assets/list?limit=15` | HTTP 200 | 145 ms | 1 |
| RWA Quotes Latest (Aggregates + Tokens + TradFi) | `GET /v5/real-world-assets/quotes/latest?rwa_id=1,3,4` | HTTP 200 | 329 ms | 1 |
| RWA Static Metadata Info | `GET /v5/real-world-assets/info?rwa_id=1,3,4` | HTTP 200 | 326 ms | 1 |
| RWA Issuers List | `GET /v5/real-world-assets/issuers/list?limit=15` | HTTP 200 | 324 ms | 1 |
| RWA Single Issuer Dossier | `GET /v5/real-world-assets/issuers?issuer_id=6878977dcbbf471de3366e85` | HTTP 200 | 421 ms | 1 |
| Global Crypto Metrics | `GET /v1/global-metrics/quotes/latest` | HTTP 200 | 332 ms | 1 |
| API Key Credit Telemetry | `GET /v1/key/info` | HTTP 200 | 430 ms | 0 |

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
- **Latency:** 398 ms
- **Credit Count:** 0
- **Timestamp:** 2026-12-07T01:13:40.433Z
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
        "last_historical_data": "2026-12-07T01:11:00.000Z"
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
        "last_historical_data": "2026-12-05T00:59:00.000Z"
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
        "last_historical_data": "2026-12-05T00:58:00.000Z"
      },
      {
        "name": "Alphabet Inc Class A",
        "symbol": "GOOGL",
        "slug": "google",
        "rwa_id": 4,
        "asset_type": "stock",
        "rwa_rank": 3,
        "has_tokens": true,

```

### RWA Assets List (Paginated Screener) (`GET /v5/real-world-assets/assets/list?limit=15`)
- **HTTP Status:** 200
- **Latency:** 145 ms
- **Credit Count:** 1
- **Timestamp:** 2026-12-07T01:13:40.578Z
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
            "average_tokenized_price": 3751.9229222520194,
            "tokenized_market_cap": 4593169800.0330305,
            "tokenized_volume_24h": 277653450.6111049,
            "last_updated": "2026-12-07T01:13:05.000Z"
          }
        ],
        "rwa_id": 1,
        "asset_type": "commodity",
        "rwa_rank": 1,
        "has_tokens": true,
        "average_tokenized_price": 3751.9229222520194,
        "tokenized_market_cap": 4593169800.0330305,
        "tokenized_volume_24h": 277653450.6111049,
        "last_updated": "2026-12-07T01:13:11.000Z"
      },
      {
        "name": "Apple Inc.",
        "symbol": "AAPL",
        "slug": "apple",
        "quotes": [
          {
            "symbol": "USD",
            "crypto_id": 2781,
            "average_tokenized_price": 345.38817117320843,
            "tokenized_market_cap": 33990254.391334005,
            "tokenized_volume_24h": 13844221.85724119,
            "last_upda
```

### RWA Quotes Latest (Aggregates + Tokens + TradFi) (`GET /v5/real-world-assets/quotes/latest?rwa_id=1,3,4`)
- **HTTP Status:** 200
- **Latency:** 329 ms
- **Credit Count:** 1
- **Timestamp:** 2026-12-07T01:13:40.908Z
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
            "average_tokenized_price": 3751.9229222520194,
            "tokenized_market_cap": 4593169800.0330305,
            "tokenized_volume_24h": 277653450.6111049,
            "last_updated": "2026-12-07T01:13:05.000Z"
          }
        ],
        "rwa_id": 1,
        "asset_type": "commodity",
        "rwa_rank": 1,
        "has_tokens": true,
        "average_tokenized_price": 3751.9229222520194,
        "tokenized_market_cap": 4593169800.0330305,
        "tokenized_volume_24h": 277653450.6111049,
        "last_updated": "2026-12-07T01:13:11.481Z",
        "tokens": [
          {
            "symbol": "PAXG",
            "name": "PAX Gold",
            "price": 3751.926347360143,
            "crypto_id": 4705,
            "issuer_id": "68904c24abae9b5b9fb35815",
            "issuer_name": "Paxos",
            "market_cap": 1678205947.6005366,
            "volume_24h": 118376706.57839115
          },
          {
            "symbol": "XAUt",
            "name": "Tether
```

### RWA Static Metadata Info (`GET /v5/real-world-assets/info?rwa_id=1,3,4`)
- **HTTP Status:** 200
- **Latency:** 326 ms
- **Credit Count:** 1
- **Timestamp:** 2026-12-07T01:13:41.235Z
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

### RWA Issuers List (`GET /v5/real-world-assets/issuers/list?limit=15`)
- **HTTP Status:** 200
- **Latency:** 324 ms
- **Credit Count:** 1
- **Timestamp:** 2026-12-07T01:13:41.560Z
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
        "num_tokens": 123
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
- **Latency:** 421 ms
- **Credit Count:** 1
- **Timestamp:** 2026-12-07T01:13:41.982Z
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
- **Latency:** 332 ms
- **Credit Count:** 1
- **Timestamp:** 2026-12-07T01:13:42.315Z
```json
{
  "data": {
    "quote": {
      "USD": {
        "total_market_cap": 1691114339740.2773,
        "total_volume_24h": 83734750754.17,
        "total_volume_24h_reported": 507836352509.74,
        "altcoin_volume_24h": 43496660594.63818,
        "altcoin_volume_24h_reported": 277655127274.24915,
        "altcoin_market_cap": 764996318422.0712,
        "defi_volume_24h": 9349910805.499805,
        "defi_market_cap": 53412737802.92813,
        "defi_volume_24h_reported": 81619134528.59062,
        "defi_24h_percentage_change": -46.3071952446,
        "stablecoin_volume_24h": 82335163093.01122,
        "stablecoin_volume_24h_reported": 488666985014.35504,
        "stablecoin_market_cap": 264405370448.4131,
        "stablecoin_24h_percentage_change": -48.3110851492,
        "derivatives_volume_24h": 687495415553.6262,
        "derivatives_volume_24h_reported": 718979878480.685,
        "derivatives_24h_percentage_change": -39.1641839312,
        "total_market_cap_yesterday": 1609414530113.9546,
        "total_volume_24h_yesterday": 160377271223.25,
        "total_market_cap_yesterday_percentage_change": 5.07636834,
        "total_volume_24h_yesterday_percentage_change": -47.78889171,

```

### API Key Credit Telemetry (`GET /v1/key/info`)
- **HTTP Status:** 200
- **Latency:** 430 ms
- **Credit Count:** 0
- **Timestamp:** 2026-12-07T01:13:42.746Z
```json
{
  "data": {
    "plan": {
      "credit_limit_monthly": 15000,
      "credit_limit_monthly_reset": "In 24 days, 22 hours, 46 minutes",
      "credit_limit_monthly_reset_timestamp": "2027-01-01T00:00:00.000Z",
      "rate_limit_minute": 50
    },
    "usage": {
      "current_minute": {
        "requests_made": 8,
        "requests_left": 42
      },
      "current_day": {
        "credits_used": 20
      },
      "current_month": {
        "credits_used": 20,
        "credits_left": 14980
      }
    }
  },
  "status": {
    "timestamp": "2026-12-07T01:13:40.907Z",
    "error_code": 0,
    "error_message": null,
    "elapsed": 5,
    "credit_count": 0,
    "notice": null
  }
}
```
