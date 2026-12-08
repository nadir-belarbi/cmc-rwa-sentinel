# CMC RWA Sentinel

**Track:** Real World Assets — Build with CMC: API Hackathon Round 2 (DoraHacks)  
**Live Demo:** https://cmc-rwa-sentinel.onrender.com/  
**GitHub Repo:** https://github.com/nadir-belarbi/cmc-rwa-sentinel  
**License:** [MIT](./LICENSE)

## Judge Quickstart (5 Lines)
1. **Live URL:** Open https://cmc-rwa-sentinel.onrender.com/ (auto-defaults to Live CMC v5 RWA API when `CMC_API_KEY` is configured on Render; full-width red `DEMO DATA — NOT LIVE` alert if absent in production).
2. **Proof Drawer & Issuers:** Click **Live API Proof** to inspect live `/v5/real-world-assets/*` endpoints, HTTP 200 statuses, latencies, credit costs, and redacted JSON; click any asset row for `tokens[]` + `/v5/real-world-assets/info` provenance, or click any issuer in the **Issuers Directory** to fetch `/v5/real-world-assets/issuers?issuer_id=...` live.
3. **Verify Locally:** Run `npm ci && npm run verify` → expects exit code `0` (`0` leaks across repo + `web/dist` + git history, strict `tsc` + Vite build, 70+ Vitest tests passing).
4. **Hosted HTTP MCP (Zero Setup):** Run `curl -s -X POST https://cmc-rwa-sentinel.onrender.com/api/mcp -H "Content-Type: application/json" -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'` (or stdio `node mcp/dist/index.js`).
5. **Expected Output:** JSON-RPC 2.0 response listing 5 tools: `get_rwa_rankings`, `get_rwa_issuers`, `get_rwa_historical`, `get_rwa_global_metrics`, and `get_cmc_api_budget`.

## Architecture

```mermaid
flowchart LR
  UI["Modular React + SVG Terminal (web/)"] -->|"GET /api/rwa/dashboard & /api/rwa/issuers/:id"| API["Hardened Express Proxy (server/)"]
  MCP["Stdio JSON-RPC 2.0 MCP Server (mcp/)"] -->|"4 Tools over /api/*"| API
  API -->|"X-CMC_PRO_API_KEY (Server-Side Only)"| CMC["CoinMarketCap Pro API (6 v5 RWA + 2 v1 Endpoints)"]
  API -->|"60s/24h TTL Cache + BudgetStore"| CACHE["Cache + Persistent Fallback"]
  API -->|"Redacted Proof Records + Peg/Liquidity Engine"| UI
```

## All 9 CoinMarketCap Pro API Endpoints Used (Basic-Tier Verified)
1. `GET /v5/real-world-assets/map` (0 credits) — resolves user tickers (`?extraSymbols=`) to stable `rwa_id`s.
2. `GET /v5/real-world-assets/assets/list` (1 credit) — paginated screener across all 7,900+ tokenized RWAs and all 6 official `asset_type` values (`stock`, `commodity`, `currency`, `government_security`, `etf`, `real_estate`).
3. `GET /v5/real-world-assets/quotes/latest` (1 credit) — aggregate tokenized metrics, underlying `tokens[]` (with null-safe `issuer_name` guards), and `tradfi_markets[]` references.
4. `GET /v5/real-world-assets/quotes/historical` (1 credit, 5m TTL) — 14-day daily historical tokenized price, market cap, return %, and annualized volatility charts.
5. `GET /v5/real-world-assets/info` (1 credit, 24h TTL) — static provenance metadata (`primary_exchange`, `industry`, `founded`, `employees`, `cik`, `website`, `about.description`).
6. `GET /v5/real-world-assets/issuers/list` (1 credit) — tokenized asset issuer concentration directory & 1-click Issuer Outage Fire-Drill simulator.
7. `GET /v5/real-world-assets/issuers?issuer_id=...` (1 credit) — on-demand single-issuer dossier listing all issued tokens.
8. `GET /v1/global-metrics/quotes/latest` (1 credit) — global crypto market cap & BTC dominance for RWA market share context.
9. `GET /v1/key/info` (0 credits) — live monthly credit telemetry (`credit_limit_monthly`, `credits_used`, `credits_left`).

## Deterministic Liquidity, Peg Spread & Risk Formula
- **Turnover Component (0–60 pts):** `min(60, (tokenizedVolume24hUsd / tokenizedMarketCapUsd) * 600)`
- **Market-Cap Scale Component (0–40 pts):** `min(40, log10(max(1, tokenizedMarketCapUsd / 1_000_000)) * 12)` *(market-cap scale proxy from quote data, not L2 order-book depth)*
- **TradFi Peg Spread:** `((averageTokenizedPriceUsd - tradfiReferencePriceUsd) / tradfiReferencePriceUsd) * 100` (`TIGHT_PEG` ≤ 0.5%, `MILD_SPREAD` ≤ 2.0%, `PEG_ANOMALY` > 2.0%, or `N/A` when no TradFi reference price is returned).
- **Intra-Token Dispersion:** Max % deviation of parity underlying `tokens[]` vs. `averageTokenizedPriceUsd` (scale-filtered to ignore fractional-unit tokens).

## Setup & Run (Local)

```bash
npm install
cp .env.example .env
# Set CMC_API_KEY=<your-key> in .env for Live Mode (defaults to Zero-Key Demo Mode if omitted)
npm run dev
```

## Live Evidence Capture & Verification

```bash
npm run capture:evidence
npm run verify
```

## One-Click Production Deploy (Render)
1. Push this repository to a public GitHub repo.
2. In Render, create a new **Blueprint** from `render.yaml`.
3. Set `CMC_API_KEY` when prompted.
4. Render builds `server/`, `mcp/`, and `web/dist`, then serves both UI and `/api/*` on one origin with `helmet` headers and 60 req/min/IP rate limiting.

## MCP Client Configuration

```json
{
  "mcpServers": {
    "cmc-rwa-sentinel": {
      "command": "node",
      "args": ["mcp/dist/index.js"],
      "env": {
        "SENTINEL_SERVER_URL": "http://localhost:3001"
      }
    }
  }
}
```
