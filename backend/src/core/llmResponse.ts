/**
 * Pulling the generated text out of each provider's HTTP response.
 * Pure: unit-tested in Node.
 */

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => !!v && typeof v === 'object' && !Array.isArray(v);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

function textParts(content: unknown): string {
  return arr(content)
    .filter((c) => isObj(c) && (c.type === undefined || c.type === 'text') && typeof c.text === 'string')
    .map((c) => (c as { text: string }).text)
    .join('');
}

export interface ProviderText {
  text: string;
  /** Provider-reported status ("completed", "incomplete", …) or "" if none. */
  status: string;
}

/**
 * Gemini Interactions API: text lives in steps[type=model_output].content[].text.
 * Also accepts `output_text` and the legacy generateContent shape, in case the
 * response format shifts.
 */
export function extractGeminiText(body: unknown): ProviderText {
  if (!isObj(body)) return { text: '', status: '' };
  const status = typeof body.status === 'string' ? body.status : '';
  if (typeof body.output_text === 'string' && body.output_text) return { text: body.output_text, status };

  const fromSteps = arr(body.steps)
    .filter((s) => isObj(s) && s.type === 'model_output')
    .map((s) => textParts((s as Json).content))
    .join('');
  if (fromSteps) return { text: fromSteps, status };

  const fromOutputs = arr(body.outputs)
    .filter((o) => isObj(o) && (o.type === undefined || o.type === 'text'))
    .map((o) => (typeof (o as Json).text === 'string' ? ((o as Json).text as string) : textParts((o as Json).content)))
    .join('');
  if (fromOutputs) return { text: fromOutputs, status };

  const cand = arr(body.candidates)[0];
  if (isObj(cand) && isObj(cand.content)) {
    return { text: textParts(cand.content.parts), status: String(cand.finishReason || status) };
  }
  return { text: '', status };
}

/** OpenAI-compatible chat completions (Groq). */
export function extractChatCompletionText(body: unknown): ProviderText {
  if (!isObj(body)) return { text: '', status: '' };
  const choice = arr(body.choices)[0];
  if (!isObj(choice) || !isObj(choice.message)) return { text: '', status: '' };
  const content = choice.message.content;
  return {
    text: typeof content === 'string' ? content : '',
    status: typeof choice.finish_reason === 'string' ? choice.finish_reason : '',
  };
}

/** Seconds from a Retry-After header ("12" or an HTTP date), capped. 0 if absent/invalid. */
export function retryAfterMs(header: string | undefined, nowMs: number, capMs = 30_000): number {
  if (!header) return 0;
  const secs = Number(header);
  if (Number.isFinite(secs) && secs >= 0) return Math.min(capMs, secs * 1000);
  const at = Date.parse(header);
  return Number.isFinite(at) ? Math.min(capMs, Math.max(0, at - nowMs)) : 0;
}
