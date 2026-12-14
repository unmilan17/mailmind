/**
 * Sends a batch of cleaned emails to the AI and returns validated analyses.
 * Retries once on an unusable reply, and once more for emails the AI skipped.
 */
import { BadAiResponseError, parseAnalysisResponse } from '../core/extraction';
import { RESPONSE_SCHEMA, buildSystemPrompt, buildUserPrompt, type PromptEmail } from '../core/prompt';
import type { EmailAnalysis } from '../core/types';
import { generateJson } from '../gas/llm';
import type { RunLog } from '../gas/runLog';

function callOnce(emails: PromptEmail[], readerNames: string[], log: RunLog) {
  const res = generateJson({ system: buildSystemPrompt(readerNames), user: buildUserPrompt(emails), schema: RESPONSE_SCHEMA });
  log.count('ai_calls');
  if (res.status && !/^(completed|stop|STOP)$/.test(res.status)) log.warn(`AI status "${res.status}"`);
  return parseAnalysisResponse(res.text, emails.map((e) => e.id));
}

/** Returns analyses keyed by email id. Emails still missing after retries are absent from the map. */
export function analyzeBatch(emails: PromptEmail[], readerNames: string[], log: RunLog): Map<string, EmailAnalysis> {
  const out = new Map<string, EmailAnalysis>();
  let pending = emails;

  for (let attempt = 1; attempt <= 2 && pending.length; attempt++) {
    try {
      const result = callOnce(pending, readerNames, log);
      result.warnings.forEach((w) => log.warn(w));
      result.analyses.forEach((a) => out.set(a.emailId, a));
      pending = pending.filter((e) => !out.has(e.id));
      if (pending.length && attempt === 1) log.warn(`AI skipped ${pending.length} email(s); asking again`);
    } catch (err) {
      // Only a bad/invalid reply is worth one retry; HTTP and setup errors propagate.
      if (!(err instanceof BadAiResponseError)) throw err;
      log.warn(`attempt ${attempt}: ${err.message}${attempt === 1 ? '; retrying once' : ''}`);
      log.count('ai_bad_json');
    }
  }
  return out;
}
