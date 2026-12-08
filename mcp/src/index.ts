import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';

export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: {
    type: 'object';
    properties: Record<string, { type: string; description: string }>;
  };
}

export interface JsonRpcRequest {
  jsonrpc: '2.0';
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

export interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number | null;
  result?: unknown;
  error?: { code: number; message: string };
}

export const CMC_RWA_MCP_TOOLS: McpToolDefinition[] = [
  {
    name: 'get_rwa_rankings',
    description: 'Fetch live or demo CMC v5 Real World Assets ranked by liquidity score, peg spread, and risk tier.',
    inputSchema: {
      type: 'object',
      properties: {
        mode: { type: 'string', description: 'Optional mode override: live or demo' },
        asset_type: {
          type: 'string',
          description: 'Optional CMC v5 asset_type: stock, commodity, currency, government_security, etf, real_estate'
        },
        rwa_id: { type: 'string', description: 'Optional numeric rwa_id filter' }
      }
    }
  },
  {
    name: 'get_rwa_issuers',
    description: 'List tokenized RWA issuers (/v5/real-world-assets/issuers/list) or inspect a single issuer dossier by issuer_id.',
    inputSchema: {
      type: 'object',
      properties: {
        issuer_id: { type: 'string', description: 'Optional CMC issuer_id for single-issuer token dossier' },
        mode: { type: 'string', description: 'Optional mode override: live or demo' }
      }
    }
  },
  {
    name: 'get_rwa_historical',
    description: 'Fetch 14-day daily historical tokenized price, market cap, return %, and volatility from /v5/real-world-assets/quotes/historical.',
    inputSchema: {
      type: 'object',
      properties: {
        rwa_id: { type: 'string', description: 'Numeric CMC rwa_id (e.g. 1 for Gold)' },
        days: { type: 'string', description: 'Optional days (2-30, default 14)' },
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
    description: 'Inspect current CoinMarketCap API monthly credit usage and remaining budget.',
    inputSchema: {
      type: 'object',
      properties: {}
    }
  }
];

export async function invokeCmcRwaTool(
  toolName: string,
  args: Record<string, string | undefined> = {},
  serverBaseUrl = process.env.SENTINEL_SERVER_URL ?? 'http://localhost:3001'
): Promise<unknown> {
  if (toolName === 'get_cmc_api_budget') {
    const res = await fetch(`${serverBaseUrl}/api/health`);
    if (!res.ok) throw new Error(`Health check failed: HTTP ${res.status}`);
    return res.json();
  }

  if (toolName === 'get_rwa_issuers') {
    const modeQuery = args.mode ? `?mode=${encodeURIComponent(args.mode)}` : '';
    const url = args.issuer_id
      ? `${serverBaseUrl}/api/rwa/issuers/${encodeURIComponent(args.issuer_id)}${modeQuery}`
      : `${serverBaseUrl}/api/rwa/issuers${modeQuery}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Issuers fetch failed: HTTP ${res.status}`);
    return res.json();
  }

  if (toolName === 'get_rwa_historical') {
    const rwaId = args.rwa_id ?? '1';
    const params = new URLSearchParams();
    if (args.days) params.set('days', args.days);
    if (args.mode) params.set('mode', args.mode);
    const qs = params.toString() ? `?${params.toString()}` : '';
    const res = await fetch(`${serverBaseUrl}/api/rwa/historical/${encodeURIComponent(rwaId)}${qs}`);
    if (!res.ok) throw new Error(`Historical fetch failed: HTTP ${res.status}`);
    return res.json();
  }

  const params = new URLSearchParams();
  if (args.mode) params.set('mode', args.mode);
  if (args.asset_type) params.set('asset_type', args.asset_type);
  const query = params.toString() ? `?${params.toString()}` : '';

  const res = await fetch(`${serverBaseUrl}/api/rwa/dashboard${query}`);
  if (!res.ok) throw new Error(`Dashboard fetch failed: HTTP ${res.status}`);
  const data = (await res.json()) as {
    assets: Array<{ rwaId: number; assetType: string }>;
    globalMetrics: unknown;
  };

  if (toolName === 'get_rwa_global_metrics') {
    return data.globalMetrics;
  }

  if (toolName === 'get_rwa_rankings') {
    let items = data.assets;
    if (args.asset_type) {
      items = items.filter((a) => a.assetType.toLowerCase() === args.asset_type?.toLowerCase());
    }
    if (args.rwa_id) {
      const targetId = Number(args.rwa_id);
      items = items.filter((a) => a.rwaId === targetId);
    }
    return items;
  }

  throw new Error(`Unknown MCP tool: ${toolName}`);
}

export async function handleMcpJsonRpcRequest(
  request: JsonRpcRequest,
  serverBaseUrl = process.env.SENTINEL_SERVER_URL ?? 'http://localhost:3001'
): Promise<JsonRpcResponse | null> {
  if (request.method === 'notifications/initialized') {
    return null;
  }

  const id = request.id ?? null;

  if (request.method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'cmc-rwa-sentinel', version: '2.0.0' }
      }
    };
  }

  if (request.method === 'tools/list') {
    return {
      jsonrpc: '2.0',
      id,
      result: { tools: CMC_RWA_MCP_TOOLS }
    };
  }

  if (request.method === 'tools/call') {
    const name = typeof request.params?.name === 'string' ? request.params.name : '';
    const rawArgs = request.params?.arguments;
    const args: Record<string, string | undefined> = {};
    if (rawArgs && typeof rawArgs === 'object') {
      for (const [k, v] of Object.entries(rawArgs as Record<string, unknown>)) {
        if (typeof v === 'string') args[k] = v;
        else if (typeof v === 'number') args[k] = String(v);
      }
    }

    try {
      const payload = await invokeCmcRwaTool(name, args, serverBaseUrl);
      return {
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(payload) }]
        }
      };
    } catch (err) {
      return {
        jsonrpc: '2.0',
        id,
        error: {
          code: -32000,
          message: err instanceof Error ? err.message : 'Tool invocation failed'
        }
      };
    }
  }

  return {
    jsonrpc: '2.0',
    id,
    error: { code: -32601, message: `Method not found: ${request.method}` }
  };
}

export function startStdioServer(serverBaseUrl = process.env.SENTINEL_SERVER_URL ?? 'http://localhost:3001'): void {
  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on('line', async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let parsed: JsonRpcRequest;
    try {
      parsed = JSON.parse(trimmed) as JsonRpcRequest;
    } catch {
      process.stdout.write(
        `${JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } })}\n`
      );
      return;
    }

    const response = await handleMcpJsonRpcRequest(parsed, serverBaseUrl);
    if (response) {
      process.stdout.write(`${JSON.stringify(response)}\n`);
    }
  });
}

const isEntrypoint =
  typeof process.argv[1] === 'string' && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isEntrypoint && process.env.NODE_ENV !== 'test') {
  startStdioServer();
}
