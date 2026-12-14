/**
 * The Web App JSON API (doPost). See @mailmind/shared for the full contract.
 *
 * Security:
 *  - Every request must carry the secret token (body field `token`); compared
 *    in constant time. The token lives only in Script Properties.
 *  - Responses contain gists, subjects and events. Never email bodies.
 *  - Errors return a short message; details go to the Apps Script log only.
 */
import {
  EDITABLE_SETTINGS,
  type ApiErrorCode,
  type ApiResponse,
  type EventEdits,
  type StatusDto,
  type SummaryRange,
  type TodayDto,
  type UserSettings,
  type WidgetDto,
} from '@mailmind/shared';
import { CONFIG, DEFAULT_SETTINGS } from '../config';
import { tokensEqual } from '../core/auth';
import { BadRequestError, NotFoundError } from '../core/errors';
import { mergeSettings } from '../core/settings';
import { toEmailLine } from '../core/summary';
import { getApiToken } from '../gas/auth';
import { listUpcomingEvents } from '../gas/calendar';
import { countUnreadImportant, getAccountEmail } from '../gas/gmail';
import { PROP, getJson, getSettings, setJson } from '../gas/props';
import { getAllRunStatus } from '../gas/runLog';
import { listEmailRecords } from '../gas/store';
import { PROCESS_HANDLER, describeTriggers } from '../gas/triggers';
import { getStartEpochSec } from './common';
import { getLatestDigest, getSummary } from './summaries';
import { approveSuggestion, listPendingSuggestions, rejectSuggestion } from './suggestions';

const fail = (code: ApiErrorCode, error: string): ApiResponse => ({ ok: false, code, error });
const ok = <T>(data: T): ApiResponse<T> => ({ ok: true, data });

type Req = Record<string, unknown>;

function str(req: Req, key: string, max = 200): string {
  const v = req[key];
  if (typeof v !== 'string' || !v.trim() || v.length > max) throw new BadRequestError(`"${key}" must be a non-empty string`);
  return v.trim();
}

/** Handles one POST body. Never throws. */
export function handleApiRequest(body: string): ApiResponse {
  let req: Req;
  try {
    const parsed: unknown = JSON.parse(body || '');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error();
    req = parsed as Req;
  } catch {
    return fail('bad_request', 'Body must be a JSON object');
  }

  const expected = getApiToken();
  if (!expected) return fail('server_error', 'API not set up yet: run setupApi in the Apps Script editor');
  if (!tokensEqual(req.token, expected)) return fail('unauthorized', 'Wrong or missing token');

  try {
    return ok(route(req));
  } catch (err) {
    if (err instanceof BadRequestError) return fail('bad_request', err.message);
    if (err instanceof NotFoundError) return fail('not_found', err.message);
    console.error(`[api] ${String(req.action)} failed: ${err instanceof Error ? err.stack || err.message : String(err)}`);
    return fail('server_error', 'Something went wrong. Details are in the Apps Script "Executions" log.');
  }
}

function route(req: Req): unknown {
  switch (req.action) {
    case 'status':
      return status();
    case 'today':
      return today();
    case 'widget':
      return widget();
    case 'summary':
      return getSummary(req.range as SummaryRange, { refresh: req.refresh === true });
    case 'events': {
      const days = req.days === undefined ? 14 : Number(req.days);
      if (!Number.isFinite(days) || days < 1 || days > CONFIG.api.maxEventDays) {
        throw new BadRequestError(`"days" must be 1-${CONFIG.api.maxEventDays}`);
      }
      return listUpcomingEvents(Math.round(days));
    }
    case 'suggestions':
      return listPendingSuggestions();
    case 'approve':
      return approveSuggestion(str(req, 'id'), parseEdits(req.edits));
    case 'reject': {
      const id = str(req, 'id');
      rejectSuggestion(id);
      return { rejected: id };
    }
    case 'getSettings':
      return getSettings();
    case 'saveSettings':
      return saveSettings(req.patch);
    default:
      throw new BadRequestError(`Unknown action "${String(req.action)}"`);
  }
}

function parseEdits(raw: unknown): EventEdits {
  if (raw === undefined || raw === null) return {};
  if (typeof raw !== 'object' || Array.isArray(raw)) throw new BadRequestError('"edits" must be an object');
  const e = raw as Record<string, unknown>;
  const out: EventEdits = {};
  for (const k of ['title', 'startIso', 'endIso', 'location'] as const) {
    if (e[k] === undefined) continue;
    if (typeof e[k] !== 'string' || (e[k] as string).length > 300) throw new BadRequestError(`edits.${k} must be a string`);
    out[k] = e[k] as string;
  }
  if (e.allDay !== undefined) {
    if (typeof e.allDay !== 'boolean') throw new BadRequestError('edits.allDay must be true or false');
    out.allDay = e.allDay;
  }
  return out;
}

/** Validates a settings patch (only editable keys) and saves it. Returns the new settings. */
function saveSettings(patch: unknown): UserSettings {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw new BadRequestError('"patch" must be an object');
  const p = patch as Record<string, unknown>;
  const unknownKeys = Object.keys(p).filter((k) => !(EDITABLE_SETTINGS as readonly string[]).includes(k));
  if (unknownKeys.length) throw new BadRequestError(`Not editable: ${unknownKeys.join(', ')}`);

  // Validate by merging onto the current settings; invalid values are dropped there.
  const stored = getJson<Record<string, unknown>>(PROP.SETTINGS, {});
  const merged = mergeSettings(mergeSettings(DEFAULT_SETTINGS, JSON.stringify(stored)), JSON.stringify(p));
  const next: Record<string, unknown> = { ...stored };
  for (const k of EDITABLE_SETTINGS) if (k in p) next[k] = merged[k];
  // Thresholds are linked (suggest ≤ auto-add); keep both consistent.
  next.autoAddConfidence = merged.autoAddConfidence;
  next.suggestConfidence = merged.suggestConfidence;
  setJson(PROP.SETTINGS, next);
  return getSettings();
}

function status(): StatusDto {
  const settings = getSettings();
  const triggers = describeTriggers();
  const p = CONFIG.ai.providers[CONFIG.ai.provider];
  return {
    mailbox: getAccountEmail(),
    live: !settings.dryRun && triggers.some((t) => t.startsWith(PROCESS_HANDLER)),
    dryRun: settings.dryRun,
    aiModel: `${CONFIG.ai.provider} / ${p.model}`,
    dataSinceIso: new Date(getStartEpochSec() * 1000).toISOString(),
    triggers,
    jobs: getAllRunStatus(),
  };
}

function today(): TodayDto {
  return {
    digest: getLatestDigest(),
    recent: getSummary({ kind: 'last24h' }, { withOverview: false }),
    upcoming: listUpcomingEvents(CONFIG.summary.todayEventDays),
    suggestionsCount: listPendingSuggestions().length,
    unreadImportant: countUnreadImportant(),
    generatedIso: new Date().toISOString(),
  };
}

function widget(): WidgetDto {
  const now = Date.now();
  const recent = listEmailRecords(now - CONFIG.summary.widgetActionDays * 86_400_000, now + 1)
    .filter((e) => e.needsAction)
    .sort((a, b) => b.receivedMs - a.receivedMs)
    .slice(0, CONFIG.summary.widgetMaxActions)
    .map(toEmailLine);
  const last = getAllRunStatus()[PROCESS_HANDLER];
  return {
    next: listUpcomingEvents(CONFIG.summary.todayEventDays, CONFIG.summary.widgetEvents),
    needsAction: recent,
    unreadImportant: countUnreadImportant(),
    suggestionsCount: listPendingSuggestions().length,
    lastRunOk: !last || last.ok,
    generatedIso: new Date(now).toISOString(),
  };
}
