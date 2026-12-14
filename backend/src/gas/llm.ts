/**
 * The ONLY place that talks to an AI provider. Everything else calls
 * `generateJson()`. To switch provider, change CONFIG.ai.provider in config.ts
 * and add that provider's key in Script Properties. No other code changes.
 */
import { CONFIG } from '../config';
import { extractChatCompletionText, extractGeminiText, retryAfterMs, type ProviderText } from '../core/llmResponse';
import { getProp } from './props';

/** Free-tier quota exhausted even after retries: stop this run, try again next run. */
export class RateLimitError extends Error {}
/** Missing key or similar setup problem: retrying won't help. */
export class AiSetupError extends Error {}

export interface JsonRequest {
  system: string;
  user: string;
  /** JSON Schema the answer must follow. */
  schema: object;
}

export interface JsonResponse {
  text: string;
  status: string;
  /** Raw HTTP body (for diagnostics; never contains the API key). */
  raw: string;
  provider: string;
  model: string;
}

interface HttpCall {
  url: string;
  headers: Record<string, string>;
  body: object;
  parse: (json: unknown) => ProviderText;
}

function geminiCall(req: JsonRequest, key: string, model: string): HttpCall {
  const p = CONFIG.ai.providers.gemini;
  return {
    url: p.endpoint,
    headers: { 'x-goog-api-key': key, 'Api-Revision': p.apiRevision },
    body: {
      model,
      system_instruction: req.system,
      input: req.user,
      // Don't keep a copy of the request on Google's servers.
      store: false,
      response_format: { type: 'text', mime_type: 'application/json', schema: req.schema },
      generation_config: { thinking_level: p.thinkingLevel, max_output_tokens: CONFIG.ai.maxOutputTokens },
    },
    parse: extractGeminiText,
  };
}

function groqCall(req: JsonRequest, key: string, model: string): HttpCall {
  return {
    url: CONFIG.ai.providers.groq.endpoint,
    headers: { Authorization: `Bearer ${key}` },
    body: {
      model,
      messages: [
        { role: 'system', content: `${req.system}\n\nReply with JSON only, matching this JSON Schema:\n${JSON.stringify(req.schema)}` },
        { role: 'user', content: req.user },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.1,
      max_tokens: CONFIG.ai.maxOutputTokens,
    },
    parse: extractChatCompletionText,
  };
}

/** Models to try, in order: the main one, then any fallbacks. */
function modelsToTry(): string[] {
  const p = CONFIG.ai.providers[CONFIG.ai.provider] as { model: string; fallbackModels?: string[] };
  return [p.model, ...(p.fallbackModels || [])];
}

/** An overloaded/quota-exhausted model: the next model may still work. */
class ModelBusyError extends Error {
  constructor(message: string, readonly code: number) {
    super(message);
  }
}

/**
 * Sends the request, retrying with exponential backoff on 429 / 5xx. If the
 * main model is still busy after its retries, tries each fallback model.
 */
export function generateJson(req: JsonRequest): JsonResponse {
  const provider = CONFIG.ai.provider;
  const p = CONFIG.ai.providers[provider];
  const key = getProp(p.keyProperty);
  if (!key) {
    throw new AiSetupError(`No AI key. In the Apps Script editor: Project Settings → Script Properties → add ${p.keyProperty}.`);
  }
  const models = modelsToTry();
  const busy: string[] = [];
  for (const model of models) {
    try {
      return callModel(req, provider, key, model);
    } catch (err) {
      if (!(err instanceof ModelBusyError)) throw err;
      busy.push(`${model}: ${err.message}`);
      if (busy.length === models.length) {
        const msg = `AI busy on every model (${busy.join(' | ')})`;
        throw err.code === 429 ? new RateLimitError(msg) : new Error(msg);
      }
    }
  }
  throw new Error('no AI model configured');
}

function callModel(req: JsonRequest, provider: string, key: string, model: string): JsonResponse {
  const call = provider === 'gemini' ? geminiCall(req, key, model) : groqCall(req, key, model);

  for (let attempt = 0; ; attempt++) {
    const res = UrlFetchApp.fetch(call.url, {
      method: 'post',
      contentType: 'application/json',
      headers: call.headers,
      payload: JSON.stringify(call.body),
      muteHttpExceptions: true,
    });
    const code = res.getResponseCode();
    const raw = res.getContentText();

    if (code >= 200 && code < 300) {
      let json: unknown;
      try {
        json = JSON.parse(raw);
      } catch {
        throw new Error(`AI returned non-JSON HTTP body: ${raw.slice(0, 200)}`);
      }
      const out = call.parse(json);
      return { ...out, raw, provider, model };
    }

    const retryable = code === 429 || code >= 500;
    if (retryable && attempt < CONFIG.ai.maxRetries) {
      const headers = res.getHeaders() as Record<string, string>;
      const hinted = retryAfterMs(headers['Retry-After'] || headers['retry-after'], Date.now());
      Utilities.sleep(Math.max(hinted, CONFIG.ai.backoffBaseMs * 2 ** attempt));
      continue;
    }
    const detail = raw.slice(0, 300);
    if (retryable) throw new ModelBusyError(`HTTP ${code} after ${attempt + 1} tries: ${detail}`, code);
    if (code === 400 || code === 401 || code === 403) throw new AiSetupError(`AI HTTP ${code}: ${detail}`);
    throw new Error(`AI HTTP ${code}: ${detail}`);
  }
}
