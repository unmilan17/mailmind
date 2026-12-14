/**
 * Logging + "last run status" for each job. Logs go to the Apps Script
 * execution log; the status summary is saved in Script Properties so the app
 * can show it later (Phase 3/4).
 */
import { CONFIG } from '../config';
import type { RunStatus } from '../core/types';
import { PROP, getJson, setJson } from './props';

export class RunLog {
  private readonly started = Date.now();
  private readonly counts: Record<string, number> = {};
  private readonly errors: string[] = [];
  hasMore = false;
  note = '';

  constructor(readonly job: string, readonly dryRun: boolean) {
    this.info(`start${dryRun ? ' (DRY RUN: nothing will be written)' : ''}`);
  }

  info(msg: string): void {
    console.log(`[${this.job}] ${msg}`);
  }

  warn(msg: string): void {
    console.warn(`[${this.job}] ${msg}`);
  }

  error(context: string, err: unknown): void {
    const msg = `${context}: ${err instanceof Error ? err.message : String(err)}`;
    console.error(`[${this.job}] ${msg}`);
    if (this.errors.length < CONFIG.runtime.maxStoredErrors) this.errors.push(msg);
  }

  count(key: string, by = 1): void {
    this.counts[key] = (this.counts[key] || 0) + by;
  }

  elapsedMs(): number {
    return Date.now() - this.started;
  }

  /** Saves the status and logs a one-line summary. */
  finish(ok = this.errors.length === 0): RunStatus {
    const status: RunStatus = {
      job: this.job,
      ok,
      dryRun: this.dryRun,
      startedAt: new Date(this.started).toISOString(),
      finishedAt: new Date().toISOString(),
      durationMs: this.elapsedMs(),
      counts: this.counts,
      hasMore: this.hasMore,
      errors: this.errors,
      note: this.note,
    };
    const all = getJson<Record<string, RunStatus>>(PROP.RUN_STATUS, {});
    all[this.job] = status;
    setJson(PROP.RUN_STATUS, all);
    this.info(
      `done in ${(status.durationMs / 1000).toFixed(1)}s ok=${ok} counts=${JSON.stringify(this.counts)}` +
        (this.hasMore ? ' (more mail waiting: next run continues)' : '') +
        (this.note ? ` note="${this.note}"` : ''),
    );
    return status;
  }
}

export function getAllRunStatus(): Record<string, RunStatus> {
  return getJson<Record<string, RunStatus>>(PROP.RUN_STATUS, {});
}
