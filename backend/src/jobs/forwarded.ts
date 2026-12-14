/**
 * Labels mail that arrived through auto-forwarding (e.g. from the college
 * account) with settings.forwardedLabel, so it can be found or deleted in one go.
 *
 * Two ways to spot it:
 *  1. a Gmail search on `deliveredto:` (cheap: no message is downloaded; also
 *     covers promotions/social mail MailMind otherwise never looks at), and
 *  2. the headers of messages MailMind reads anyway (pipeline → forwardedIds),
 *     in case the search misses some.
 */
import type { Settings } from '../config';
import { buildForwardedQuery } from '../core/gmailQuery';
import { ensureLabel, listMessageIds, modifyLabel } from '../gas/gmail';
import type { RunLog } from '../gas/runLog';

export function labelForwarded(settings: Settings, log: RunLog, extraIds: string[] = [], max = 500): number {
  if (!settings.forwardedFrom.length) return 0;
  const query = buildForwardedQuery(settings.forwardedFrom, settings.forwardedLabel);
  const ids = new Set(extraIds);
  if (query) listMessageIds({ query, max }).forEach((id) => ids.add(id));
  if (!ids.size) return 0;
  if (settings.dryRun) {
    log.info(`DRY RUN: would label ${ids.size} forwarded message(s) "${settings.forwardedLabel}"`);
    return 0;
  }
  modifyLabel([...ids], ensureLabel(settings.forwardedLabel), 'add');
  log.count('forwarded_labeled', ids.size);
  return ids.size;
}
