#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

function loadApiKey() {
  if (process.env.CMC_API_KEY?.trim()) return process.env.CMC_API_KEY.trim();
  const envPath = join(process.cwd(), '.env');
  if (!existsSync(envPath)) return '';
  const content = readFileSync(envPath, 'utf8');
  for (const line of content.split(/\r?\n/)) {
    const match = line.match(/^\s*CMC_API_KEY\s*=\s*(.+)\s*$/);
    if (match) {
      return match[1].replace(/^["']|["']$/g, '').trim();
    }
  }
  return '';
}

const apiKey = loadApiKey();
if (!apiKey) {
  console.error('LIVE_KEY_PENDING: CMC_API_KEY is not set in environment or .env.');
  console.error('Runbook:');
  console.error('  1. cp .env.example .env && set CMC_API_KEY=<your-cmc-pro-key>');
  console.error('  2. npm run capture:evidence');
  console.error('  3. npm run verify');
  process.exit(1);
}

async function callCmc(path) {
  const url = `https://pro-api.coinmarketcap.com${path}`;
  const start = Date.now();
  const res = await fetch(url, {
    headers: {
      'X-CMC_PRO_API_KEY': apiKey,
      Accept: 'application/json'
    }
  });
  const latencyMs = Date.now() - start;
  const text = await res.text();
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = { raw: text.slice(0, 400) };
  }
  return { path, status: res.status, latencyMs, parsed, timestamp: new Date().toISOString() };
}

const capturedAt = new Date().toISOString();
const results = [];

const mapRes = await callCmc('/v5/real-world-assets/map?limit=10');
results.push({ label: 'RWA Map (Zero-Credit Resolver)', required: true, ...mapRes });

const listRes = await callCmc('/v5/real-world-assets/assets/list?limit=15');
results.push({ label: 'RWA Assets List (Paginated Screener)', required: true, ...listRes });

const topRwaIds = (listRes.parsed?.data?.rwa_assets ?? [])
  .slice(0, 3)
  .map((a) => a.rwa_id)
  .filter(Boolean);
const rwaIdParam = topRwaIds.length > 0 ? topRwaIds.join(',') : '1,2,3';

const quotesRes = await callCmc(`/v5/real-world-assets/quotes/latest?rwa_id=${rwaIdParam}`);
results.push({ label: 'RWA Quotes Latest (Aggregates + Tokens + TradFi)', required: true, ...quotesRes });

const infoRes = await callCmc(`/v5/real-world-assets/info?rwa_id=${rwaIdParam}`);
results.push({ label: 'RWA Static Metadata Info', required: true, ...infoRes });

const histRes = await callCmc('/v5/real-world-assets/quotes/historical?rwa_id=1&count=14&interval=daily');
results.push({ label: 'RWA 14-Day Historical Quotes', required: true, ...histRes });

const issuersListRes = await callCmc('/v5/real-world-assets/issuers/list?limit=15');
results.push({ label: 'RWA Issuers List', required: true, ...issuersListRes });

const firstIssuerId = issuersListRes.parsed?.data?.issuers?.[0]?.issuer_id ?? '6878977dcbbf471de3366e85';
const issuerDetailRes = await callCmc(`/v5/real-world-assets/issuers?issuer_id=${firstIssuerId}`);
results.push({ label: 'RWA Single Issuer Dossier', required: true, ...issuerDetailRes });

const globalRes = await callCmc('/v1/global-metrics/quotes/latest');
results.push({ label: 'Global Crypto Metrics', required: true, ...globalRes });

const keyInfoRes = await callCmc('/v1/key/info');
results.push({ label: 'API Key Credit Telemetry', required: false, ...keyInfoRes });

const failed = results.filter((r) => r.required && r.status !== 200);
if (failed.length > 0) {
  console.error('ERROR: Required CMC endpoints failed:', failed.map((f) => `${f.path} -> HTTP ${f.status}`).join(', '));
  process.exit(1);
}

const rows = results.map((r) => {
  const creditCount = r.parsed?.status?.credit_count ?? (r.status === 200 ? 1 : 0);
  return `| ${r.label} | \`GET ${r.path}\` | HTTP ${r.status} | ${r.latencyMs} ms | ${creditCount} |`;
});

const sections = results.map((r) => {
  const creditCount = r.parsed?.status?.credit_count ?? (r.status === 200 ? 1 : 0);
  const sanitized = JSON.stringify(r.parsed, null, 2).split(apiKey).join('[REDACTED]').slice(0, 1200);
  return (
    `### ${r.label} (\`GET ${r.path}\`)\n` +
    `- **HTTP Status:** ${r.status}\n` +
    `- **Latency:** ${r.latencyMs} ms\n` +
    `- **Credit Count:** ${creditCount}\n` +
    `- **Timestamp:** ${r.timestamp}\n` +
    '```json\n' +
    sanitized +
    '\n```\n'
  );
});

const markdown = [
  '# CoinMarketCap API Evidence (9 Live Endpoints)',
  '',
  `> **Live Capture Status:** VERIFIED LIVE CAPTURE (${capturedAt})`,
  '',
  '## Live Capture Summary (7 `/v5/real-world-assets/*` + 2 `/v1/*` Endpoints)',
  '',
  '| Endpoint Purpose | Path | Status | Latency | Credit Cost |',
  '|---|---|---|---|---|',
  ...rows,
  '',
  '## Server-Side Request Code',
  'From [`server/src/cmcClient.ts`](./server/src/cmcClient.ts):',
  '```ts',
  'const response = await this.fetcher(`${CMC_BASE_URL}${endpoint}`, {',
  '  headers: {',
  "    'X-CMC_PRO_API_KEY': this.apiKey,",
  "    Accept: 'application/json'",
  '  }',
  '});',
  '```',
  '',
  '## Sanitized Live Response Snapshots',
  '',
  ...sections
].join('\n');

if (markdown.includes(apiKey)) {
  console.error('SECURITY ABORT: API key string detected in serialized output. Refusing to write API_EVIDENCE.md.');
  process.exit(2);
}

writeFileSync(join(process.cwd(), 'API_EVIDENCE.md'), markdown, 'utf8');
console.log(`capture-live-evidence: OK (wrote verified live snapshots for ${results.length} endpoints to API_EVIDENCE.md).`);
