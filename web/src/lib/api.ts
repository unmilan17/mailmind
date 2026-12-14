/**
 * React glue for the MailMind API: a connection context and a `useApi` hook
 * that shows the cached answer at once, then refreshes it from the server.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ApiError, callApi, type ActionArgs, type ActionName, type Connection } from '@mailmind/shared/client';
import type { ApiResults } from '@mailmind/shared';
import { readCache, writeCache } from './storage';

export interface Session {
  conn: Connection;
  /** Called when the server rejects the token: send the user back to Connect. */
  onUnauthorized: () => void;
}

export const SessionContext = createContext<Session | null>(null);

export function useSession(): Session {
  const s = useContext(SessionContext);
  if (!s) throw new Error('useSession outside SessionContext');
  return s;
}

/** Calls an action once (for buttons: approve, reject, save…). */
export function useAction() {
  const { conn, onUnauthorized } = useSession();
  return useCallback(
    async <A extends ActionName>(action: A, args?: ActionArgs<A>): Promise<ApiResults[A]> => {
      try {
        return await callApi(conn, action, args);
      } catch (err) {
        if (err instanceof ApiError && err.code === 'unauthorized') onUnauthorized();
        throw err;
      }
    },
    [conn, onUnauthorized],
  );
}

export interface ApiState<T> {
  data: T | null;
  /** When `data` was fetched (ms). */
  at: number | null;
  error: ApiError | null;
  loading: boolean;
  /** Fetch again; `extra` is merged into the request (e.g. {refresh: true}). */
  reload: (extra?: object) => void;
}

/** Fetches `action` (cached under action+args) and keeps it fresh. */
export function useApi<A extends ActionName>(action: A, args?: ActionArgs<A>): ApiState<ApiResults[A]> {
  const call = useAction();
  const argsJson = JSON.stringify(args ?? {});
  const key = `${action}:${argsJson}`;
  const [state, setState] = useState(() => {
    const c = readCache<ApiResults[A]>(key);
    return { data: c?.data ?? null, at: c?.at ?? null, error: null as ApiError | null, loading: true };
  });
  const seq = useRef(0);

  const load = useCallback(
    (extra?: object) => {
      const n = ++seq.current;
      setState((s) => ({ ...s, loading: true, error: null }));
      const body = { ...JSON.parse(argsJson), ...extra } as ActionArgs<A>;
      call(action, body).then(
        (data) => {
          if (n !== seq.current) return;
          writeCache(key, data);
          setState({ data, at: Date.now(), error: null, loading: false });
        },
        (err: unknown) => {
          if (n !== seq.current) return;
          const e = err instanceof ApiError ? err : new ApiError(String(err), 'server_error');
          setState((s) => ({ ...s, error: e, loading: false }));
        },
      );
    },
    [action, argsJson, call, key],
  );

  // New key (e.g. another date range): show its cache, then fetch.
  useEffect(() => {
    const c = readCache<ApiResults[A]>(key);
    setState({ data: c?.data ?? null, at: c?.at ?? null, error: null, loading: true });
    load();
  }, [key, load]);

  // Refresh when the app comes back to the foreground after a while.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - (state.at ?? 0) > 5 * 60_000) load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [load, state.at]);

  return { ...state, reload: load };
}
