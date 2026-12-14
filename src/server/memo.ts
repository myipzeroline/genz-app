/**
 * Small in-process memory for hot reads. Each Node process keeps its own; nothing here is shared between
 * processes, so only use it where a few seconds of staleness is fine.
 */

/**
 * One answer for everyone for `ttlMs`, loaded once at a time: callers arriving while it loads share that
 * load. A failed load keeps nothing, so the next caller tries again.
 */
export function shortLived<T>(ttlMs: number, load: () => Promise<T>): () => Promise<T> {
  let kept: { at: number; value: T } | null = null;
  let loading: Promise<T> | null = null;
  return () => {
    if (kept && Date.now() - kept.at < ttlMs) return Promise.resolve(kept.value);
    loading ??= load()
      .then((value) => {
        kept = { at: Date.now(), value };
        return value;
      })
      .finally(() => {
        loading = null;
      });
    return loading;
  };
}

/**
 * Calls with the same key while one is running share its result (a member's second tab, a burst of
 * refreshes). Nothing is kept once it settles, so the next call reads afresh.
 */
export function singleFlight<T>(): (key: string | number, load: () => Promise<T>) => Promise<T> {
  const running = new Map<string | number, Promise<T>>();
  return (key, load) => {
    const current = running.get(key);
    if (current) return current;
    const started = load().finally(() => running.delete(key));
    running.set(key, started);
    return started;
  };
}
