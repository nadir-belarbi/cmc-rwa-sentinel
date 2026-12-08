import { AlertTriangle, CheckCircle2, Terminal, X } from 'lucide-react';
import { useEffect } from 'react';
import type { ApiProofRecord } from '../types';

interface ApiProofDrawerProps {
  open: boolean;
  onClose: () => void;
  proofs: ApiProofRecord[];
}

export function ApiProofDrawer({ open, onClose, proofs }: ApiProofDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm"
      role="dialog"
      aria-label="Live API Proof Drawer"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-2xl flex-col border-l border-slate-800 bg-slate-950 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Terminal className="h-5 w-5 text-emerald-400" />
            <h2 className="text-base font-semibold text-slate-100">Live API Proof Drawer</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            aria-label="Close API Proof Drawer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          {proofs.length === 0 ? (
            <p className="text-sm text-slate-400">No API calls recorded yet.</p>
          ) : (
            proofs.map((proof) => (
              <div key={proof.id} className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <code className="break-all text-xs font-medium text-sky-300">{proof.endpoint}</code>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium ${
                        proof.status >= 200 && proof.status < 300
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-rose-500/15 text-rose-300'
                      }`}
                    >
                      {proof.status >= 200 && proof.status < 300 ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : (
                        <AlertTriangle className="h-3 w-3" />
                      )}
                      HTTP {proof.status}
                    </span>
                    <span className="rounded-full bg-slate-800 px-2 py-0.5 text-slate-300">{proof.latencyMs} ms</span>
                    <span className="rounded-full bg-slate-800 px-2 py-0.5 text-slate-300">
                      {proof.creditCost} cr
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 font-semibold uppercase ${
                        proof.mode === 'live'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-amber-500/20 text-amber-300'
                      }`}
                    >
                      {proof.mode}
                    </span>
                  </div>
                </div>
                <p className="mb-1 text-[11px] text-slate-500">
                  {proof.timestamp} · source: {proof.source}
                  {proof.cached ? ' · cached' : ''}
                </p>
                <p className="mb-2 break-all font-mono text-[10px] text-emerald-400/90">
                  sha256: {proof.receiptSha256}
                </p>
                <pre className="max-h-56 overflow-auto rounded-lg bg-slate-950 p-3 text-xs text-slate-300">
                  {JSON.stringify(proof.sanitizedPayload, null, 2)}
                </pre>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
