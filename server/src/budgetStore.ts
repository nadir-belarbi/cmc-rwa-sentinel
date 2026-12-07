import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export interface PersistedBudget {
  month: string;
  used: number;
  lastUpdated: string;
}

function currentMonthKey(): string {
  return new Date().toISOString().slice(0, 7);
}

export class BudgetStore {
  private readonly filePath: string | null;

  constructor(filePath?: string | null) {
    this.filePath = filePath ?? null;
  }

  public loadUsed(): number {
    if (!this.filePath) return 0;
    try {
      if (!existsSync(this.filePath)) return 0;
      const raw = readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedBudget>;
      if (parsed.month !== currentMonthKey()) return 0;
      return typeof parsed.used === 'number' && Number.isFinite(parsed.used) && parsed.used >= 0
        ? Math.floor(parsed.used)
        : 0;
    } catch {
      return 0;
    }
  }

  public saveUsed(used: number): boolean {
    if (!this.filePath) return false;
    try {
      const dir = dirname(this.filePath);
      if (!existsSync(dir)) {
        mkdirSync(dir, { recursive: true });
      }
      const payload: PersistedBudget = {
        month: currentMonthKey(),
        used: Math.max(0, Math.floor(used)),
        lastUpdated: new Date().toISOString()
      };
      writeFileSync(this.filePath, JSON.stringify(payload, null, 2), 'utf8');
      return true;
    } catch {
      // Graceful fallback when filesystem is read-only or unavailable
      return false;
    }
  }
}
