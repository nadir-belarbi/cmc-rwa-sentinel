# CMC RWA Sentinel

Real-World Asset (RWA) risk and liquidity terminal backed by 9 CoinMarketCap Pro API endpoints and a hosted JSON-RPC 2.0 MCP server.

## What It Solves

Evaluating tokenized real-world assets across liquidity, TradFi peg spread, and issuer concentration requires combining multiple market and provenance endpoints. CMC RWA Sentinel unifies **9 Basic-tier verified CoinMarketCap Pro endpoints** into one terminal with deterministic scoring, 14-day SVG charts, issuer outage fire-drills, SHA-256 receipts, and an MCP endpoint for AI clients.

## Live Demo & Proof

- **Live App (Render):** [cmc-rwa-sentinel.onrender.com](https://cmc-rwa-sentinel.onrender.com/) *(free-tier Render instance may take ~30–60s to wake from cold start; falls back to clearly labeled `DEMO DATA — NOT LIVE` mode if `CMC_API_KEY` is unset)*
- **Hosted HTTP MCP Check (Zero Setup):**
  ```bash
  curl -s -X POST https://cmc-rwa-sentinel.onrender.com/api/mcp \
    -H "Content-Type: application/json" \
    -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
  ```
  Returns 5 MCP tools: `get_rwa_rankings`, `get_rwa_issuers`, `get_rwa_historical`, `get_rwa_global_metrics`, and `get_cmc_api_budget`.
- **Origin:** *Build with CMC: API Hackathon Round 2 (DoraHacks)* — Track: Real World Assets.
- **API Verification Docs:** [API_EVIDENCE.md](./API_EVIDENCE.md) · [CMC_API_FEEDBACK.md](./CMC_API_FEEDBACK.md)

## Architecture & Tech Stack

```mermaid
flowchart LR
  UI["Modular React + SVG Terminal (web/)"] -->|"GET /api/rwa/dashboard & /api/rwa/issuers/:id"| API["Hardened Express Proxy (server/)"]
  MCP["JSON-RPC 2.0 MCP Server (mcp/)"] -->|"5 Tools over /api/*"| API
  API -->|"X-CMC_PRO_API_KEY (Server-Side Only)"| CMC["CoinMarketCap Pro API (9 Endpoints)"]
  API -->|"60s/24h TTL Cache + BudgetStore"| CACHE["Cache + Persistent Fallback"]
```

- **Monorepo Workspaces:** `server/` (Express proxy, `helmet`, 60 req/min/IP rate limiting), `web/` (React + TypeScript + 14-day SVG charts), `mcp/` (JSON-RPC 2.0 MCP server)
- **Verification:** `vitest`, strict `tsc`, leak scanner (`scripts/check-leaks.mjs`)
- **Deploy:** `render.yaml` one-click Blueprint

## CoinMarketCap Pro API Endpoints Integrated

1. `GET /v5/real-world-assets/map` (0 credits) — resolves tickers to stable `rwa_id`s
2. `GET /v5/real-world-assets/assets/list` (1 credit) — paginated screener across all 6 official `asset_type` values
3. `GET /v5/real-world-assets/quotes/latest` (1 credit) — aggregate tokenized metrics, underlying `tokens[]`, `tradfi_markets[]`
4. `GET /v5/real-world-assets/quotes/historical` (1 credit, 5m TTL) — 14-day daily price, market cap, return %, volatility
5. `GET /v5/real-world-assets/info` (1 credit, 24h TTL) — static provenance metadata
6. `GET /v5/real-world-assets/issuers/list` (1 credit) — issuer concentration directory & outage fire-drill simulator
7. `GET /v5/real-world-assets/issuers?issuer_id=...` (1 credit) — single-issuer token dossier
8. `GET /v1/global-metrics/quotes/latest` (1 credit) — global crypto market cap & BTC dominance
9. `GET /v1/key/info` (0 credits) — monthly credit budget telemetry

## Key Engineering Decisions

- **Deterministic risk & peg math (no opaque LLM scores):**
  - Turnover (0–60 pts): `min(60, (tokenizedVolume24hUsd / tokenizedMarketCapUsd) * 600)`
  - Market-cap scale (0–40 pts): `min(40, log10(max(1, tokenizedMarketCapUsd / 1_000_000)) * 12)`
  - TradFi peg spread: `((averageTokenizedPriceUsd - tradfiReferencePriceUsd) / tradfiReferencePriceUsd) * 100` (`TIGHT_PEG` ≤ 0.5%, `MILD_SPREAD` ≤ 2.0%, `PEG_ANOMALY` > 2.0%)
- **Server-side secret isolation & caching:** `CMC_API_KEY` stays strictly on the Express backend with 60s–24h TTL caches, budget tracking, payload-size caps, and JSON 404 handling.
- **Single-command verification:** `npm run verify` runs leak checks, builds all three workspaces (`server`, `mcp`, `web`), and executes Vitest tests.

## Local Setup

```bash
git clone https://github.com/nadir-belarbi/cmc-rwa-sentinel.git
cd cmc-rwa-sentinel
npm install
cp .env.example .env
# Optional: set CMC_API_KEY for Live Mode (PORT defaults per .env.example)
npm run dev
```

Verify & capture live API evidence:

```bash
npm run verify
npm run capture:evidence
```

### MCP Client Configuration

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

## License

MIT — see [LICENSE](./LICENSE).
