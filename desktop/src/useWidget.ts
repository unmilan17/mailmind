/** Fetches the widget data: on start, every 15 minutes, on "Refresh", and when it's been a while. */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { WidgetDto } from '@mailmind/shared';
import { ApiError, callApi, isWidgetData, type Connection } from '@mailmind/shared/client';
import { onRefresh } from './native';

export const REFRESH_MS = 15 * 60_000;
const STALE_MS = 5 * 60_000;
export const CACHE = 'mailmind.widget.v1';

interface Cached {
  data: WidgetDto;
  at: number;
}

/** The saved copy, if it's real widget data (a bad copy once blanked the widget). */
function readCache(): Cached | null {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE) || 'null') as Partial<Cached> | null;
    if (c && isWidgetData(c.data) && typeof c.at === 'number') return c as Cached;
  } catch {
    // unreadable: drop it below
  }
  localStorage.removeItem(CACHE);
  return null;
}

export function useWidget(conn: Connection, onUnauthorized: () => void) {
  const [cached, setCached] = useState<Cached | null>(readCache);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const busy = useRef(false);
  const lastAt = useRef(cached?.at ?? 0);

  const load = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setLoading(true);
    try {
      const data = await callApi(conn, 'widget', {}, { timeoutMs: 45_000 });
      if (!isWidgetData(data)) throw new ApiError('MailMind gave an unexpected answer. Try again in a moment.', 'bad_response');
      const next = { data, at: Date.now() };
      localStorage.setItem(CACHE, JSON.stringify(next));
      lastAt.current = next.at;
      setCached(next);
      setError('');
    } catch (err) {
      if (err instanceof ApiError && err.code === 'unauthorized') return onUnauthorized();
      setError(err instanceof Error ? err.message : 'MailMind could not be reached.');
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }, [conn, onUnauthorized]);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), REFRESH_MS);
    // After sleep or a long time hidden, refresh as soon as the widget is looked at.
    const onFocus = () => {
      if (Date.now() - lastAt.current > STALE_MS) void load();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    const unlisten = onRefresh(() => void load());
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
      void unlisten.then((f) => f());
    };
  }, [load]);

  return { data: cached?.data ?? null, at: cached?.at ?? null, error, loading, reload: load };
}
