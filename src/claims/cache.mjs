// A small TTL cache. plan.md risk: claims-core rate-limits at 50 rps, so the
// status panel must not call it once per page view.

export function createTtlCache({ ttlMs, maxEntries = 10_000, clock = () => Date.now() }) {
  const entries = new Map();
  return {
    get(key) {
      const hit = entries.get(key);
      if (!hit) return undefined;
      if (hit.expiresAt <= clock()) {
        entries.delete(key);
        return undefined;
      }
      return hit.value;
    },
    set(key, value) {
      if (entries.size >= maxEntries) {
        entries.delete(entries.keys().next().value);
      }
      entries.set(key, { value, expiresAt: clock() + ttlMs });
    },
    size: () => entries.size,
  };
}
