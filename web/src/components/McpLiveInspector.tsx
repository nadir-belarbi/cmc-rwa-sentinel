import { Cpu, Play, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { DataMode } from '../types';

interface McpLiveInspectorProps {
  open: boolean;
  activeMode: DataMode;
  onClose: () => void;
}

const MCP_TOOLS = [
  {
    name: 'get_rwa_rankings',
    description: 'Fetch CMC v5 Real World Assets ranked by liquidity score, HHI issuer concentration, and risk tier.',
    defaultArgs: {}
  },
  {
    name: 'get_rwa_issuers',
    description: 'List tokenized RWA issuers (/v5/real-world-assets/issuers/list) or inspect a single issuer dossier.',
    defaultArgs: {}
  },
  {
    name: 'get_rwa_historical',
    description: 'Fetch 14-day daily historical price, market cap, return %, and volatility (/v5/real-world-assets/quotes/historical).',
    defaultArgs: { rwa_id: '1', days: '14' }
  },
  {
    name: 'get_rwa_global_metrics',
    description: 'Fetch CoinMarketCap global market cap, 24h volume, and BTC dominance.',
    defaultArgs: {}
  },
  {
    name: 'get_cmc_api_budget',
    description: 'Inspect current CoinMarketCap API monthly credit usage and remaining budget.',
    defaultArgs: {}
  }
] as const;

export function McpLiveInspector({ open, activeMode, onClose }: McpLiveInspectorProps) {
  const [selectedTool, setSelectedTool] = useState<(typeof MCP_TOOLS)[number]['name']>('get_rwa_rankings');
  const [previewOutput, setPreviewOutput] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const currentTool = MCP_TOOLS.find((t) => t.name === selectedTool) ?? MCP_TOOLS[0];
  const rpcPayload = {
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/call',
    params: {
      name: selectedTool,
      arguments: { ...currentTool.defaultArgs, mode: activeMode }
    }
  };

  const runPreview = async () => {
    setRunning(true);
    setPreviewOutput(null);
    try {
      const res = await fetch('/api/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(rpcPayload)
      });
      const json = (await res.json()) as unknown;
      setPreviewOutput(JSON.stringify(json, null, 2).slice(0, 4000));
    } catch (err) {
      setPreviewOutput(
        JSON.stringify({ jsonrpc: '2.0', id: 1, error: { code: -32000, message: err instanceof Error ? err.message : 'Preview failed' } }, null, 2)
      );
    } finally {
      setRunning(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-label="MCP Live Inspector"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[85vh] w-full max-w-3xl flex-col rounded-2xl border border-slate-800 bg-slate-950 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Cpu className="h-5 w-5 text-sky-400" />
            <div>
              <h2 className="text-base font-semibold text-slate-100">Hosted HTTP &amp; Stdio MCP Inspector (5 Tools)</h2>
              <p className="text-xs text-slate-400">
                Live JSON-RPC 2.0 at <code className="text-sky-300">POST /api/mcp</code> &amp; stdio{' '}
                <code className="text-sky-300">node mcp/dist/index.js</code>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close MCP Inspector"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {MCP_TOOLS.map((tool) => (
              <button
                key={tool.name}
                type="button"
                onClick={() => setSelectedTool(tool.name)}
                className={`rounded-xl border p-3 text-left transition ${
                  selectedTool === tool.name
                    ? 'border-sky-500/50 bg-sky-500/10 text-sky-200'
                    : 'border-slate-800 bg-slate-900/60 text-slate-300 hover:border-slate-700'
                }`}
              >
                <div className="font-mono text-xs font-semibold">{tool.name}</div>
                <p className="mt-1 text-[11px] text-slate-400">{tool.description}</p>
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-3">
            <code className="truncate text-xs text-slate-300">{JSON.stringify(rpcPayload)}</code>
            <button
              type="button"
              onClick={() => void runPreview()}
              disabled={running}
              className="ml-3 inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              {running ? 'Running...' : 'Run Live MCP Call'}
            </button>
          </div>

          {previewOutput && (
            <pre className="max-h-72 overflow-auto rounded-xl border border-slate-800 bg-slate-900 p-4 font-mono text-xs text-emerald-300">
              {previewOutput}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
}
