# Submission Checklist — 01-cmc-rwa-sentinel

**Track:** Real World Assets (Build with CMC: API Hackathon Round 2 — DoraHacks)  
**Deadline:** Wed Dec 9, 2026 23:59 UTC (`Thu Dec 10, 2026 00:59 CET`)

- [x] `COMPETITION_INTEL.md` completed (rules, 100-pt rubric mapping, multi-track analysis, rival kill-matrix)
- [x] `CMC_API_KEY` kept strictly server-side (verified 0 leaks in repo + `web/dist` + git-history scanner)
- [x] **8 live Basic-tier CMC Pro endpoints integrated:** all 6 `/v5/real-world-assets/*` endpoints (`/map`, `/assets/list`, `/quotes/latest`, `/info`, `/issuers/list`, `/issuers`) + `/v1/global-metrics/quotes/latest` + `/v1/key/info`
- [x] Server-side TTL caching (60s quotes/key-info, 24h metadata), disk-persisted fallback credit counter (`BudgetStore`), stale-cache resilience on budget exhaustion, `helmet` headers, and per-IP rate limiting (60 req/min on `/api/*`)
- [x] Zero-Key Demo Mode fallback (12-asset parity), auto-defaults to Live Mode when `CMC_API_KEY` is configured, full-width red `DEMO DATA — NOT LIVE` alert in production without key, and cold-start waking-up retry UI
- [x] Modular RWA terminal UI: Risk vs. Liquidity SVG quadrant chart, sector breakdown bar, Asset Intelligence Drawer, in-browser MCP Live Inspector, CSV/JSON export, and Live API Proof Drawer
- [x] Runnable stdio JSON-RPC 2.0 MCP server (`mcp/dist/index.js`) verified end-to-end
- [x] `CMC_API_FEEDBACK.md` completed with concise, actionable engineering feedback
- [x] `README.md` with 5-line Judge Quickstart, Mermaid architecture diagram, 4 endpoints, honest liquidity formula docs, MCP config, Render deploy guide, and MIT `LICENSE`
- [x] `npm run verify` passes 100% (52 automated tests passing across `server`, `mcp`, `web`; 1 env-gated live integration test cleanly skipped when `CMC_API_KEY` is absent)
- [x] `API_EVIDENCE.md` populated with live capture output across all 8 CoinMarketCap Pro endpoints (HTTP 200 on all 8)
- [x] Push to a public GitHub repository (`https://github.com/nadir-belarbi/cmc-rwa-sentinel`)
- [x] Deploy via Render Blueprint (`render.yaml`), configure `CMC_API_KEY` in Render, verify live URL (`https://cmc-rwa-sentinel.onrender.com/`), and update `README.md`
- [ ] **MANUAL:** Record 60–90s demo video showing Live Mode + Proof Drawer + Asset Detail Drawer + MCP Inspector
- [ ] **MANUAL:** Publish mandatory X post with DoraHacks BUIDL link + demo video + `#BuildwithCMC` + positive CMC-API framing, and paste X post URL into DoraHacks submission form
