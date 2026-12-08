import { Bell, Send } from 'lucide-react';
import { useState } from 'react';
import type { DataMode, SentinelAlertItem } from '../types';

interface SentinelAlertsPanelProps {
  alerts: SentinelAlertItem[];
  activeMode: DataMode;
}

export function SentinelAlertsPanel({ alerts, activeMode }: SentinelAlertsPanelProps) {
  const [webhookUrl, setWebhookUrl] = useState('');
  const [dispatching, setDispatching] = useState(false);
  const [dispatchResult, setDispatchResult] = useState<string | null>(null);
  const [dispatchError, setDispatchError] = useState<string | null>(null);

  const handleDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setDispatching(true);
    setDispatchResult(null);
    setDispatchError(null);
    try {
      const res = await fetch('/api/alerts/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ webhookUrl: webhookUrl.trim() || undefined, mode: activeMode })
      });
      const json = (await res.json()) as {
        dispatched?: boolean;
        webhookStatus?: number;
        alertCount?: number;
        preview?: { content?: string };
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error ?? `HTTP ${res.status}`);
      }
      setDispatchResult(
        json.dispatched
          ? `Dispatched ${json.alertCount ?? 0} alerts to webhook (HTTP ${json.webhookStatus}).`
          : `Preview generated (${json.alertCount ?? 0} alerts):\n${json.preview?.content ?? ''}`
      );
    } catch (err) {
      setDispatchError(err instanceof Error ? err.message : 'Alert dispatch failed');
    } finally {
      setDispatching(false);
    }
  };

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Bell className="h-4 w-4 text-amber-400" />
          <h2 className="text-sm font-semibold text-slate-100">Sentinel Risk Alert Rules &amp; Webhook Desk</h2>
          <span className="rounded-full bg-amber-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-300">
            {alerts.length} active
          </span>
        </div>

        <form onSubmit={(e) => void handleDispatch(e)} className="flex flex-wrap items-center gap-2">
          <input
            type="url"
            value={webhookUrl}
            onChange={(e) => setWebhookUrl(e.target.value)}
            placeholder="Optional Discord/Slack https:// webhook URL..."
            aria-label="Optional Discord or Slack webhook URL"
            className="w-64 rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={dispatching}
            className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/30 bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 disabled:opacity-50"
          >
            <Send className="h-3 w-3" />
            {dispatching ? 'Sending...' : webhookUrl.trim() ? 'Send Webhook Alert' : 'Preview Alert Digest'}
          </button>
        </form>
      </div>

      {alerts.length === 0 ? (
        <p className="text-xs text-slate-400">All monitored RWA assets are within normal liquidity, dispersion, and HHI thresholds.</p>
      ) : (
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2 lg:grid-cols-3">
          {alerts.slice(0, 6).map((alert) => (
            <div
              key={alert.id}
              className={`rounded-lg border px-3 py-2 text-xs ${
                alert.severity === 'CRITICAL'
                  ? 'border-rose-500/30 bg-rose-500/10 text-rose-200'
                  : 'border-amber-500/25 bg-amber-500/5 text-amber-200'
              }`}
            >
              <div className="mb-0.5 flex items-center justify-between font-mono text-[10px]">
                <span className="font-bold">{alert.severity}</span>
                <span className="opacity-75">{alert.rule}</span>
              </div>
              <p className="text-[11px] leading-snug">{alert.message}</p>
            </div>
          ))}
        </div>
      )}

      {dispatchError && (
        <div className="mt-3 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          {dispatchError}
        </div>
      )}
      {dispatchResult && (
        <pre className="mt-3 overflow-x-auto rounded-lg border border-emerald-500/30 bg-slate-950 p-3 font-mono text-[11px] text-emerald-300">
          {dispatchResult}
        </pre>
      )}
    </section>
  );
}
