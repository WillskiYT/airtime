// Tiny synchronous event bus. Event names and payloads are listed in CONTRACT.md.
export function createBus() {
  const map = new Map();
  return {
    on(type, fn) {
      if (!map.has(type)) map.set(type, new Set());
      map.get(type).add(fn);
      return () => map.get(type)?.delete(fn);
    },
    emit(type, payload = {}) {
      for (const key of [type, '*']) {
        const fns = map.get(key);
        if (!fns) continue;
        for (const fn of [...fns]) {
          try { key === '*' ? fn(type, payload) : fn(payload); }
          catch (err) { console.error(`[bus] listener for "${type}" failed`, err); }
        }
      }
    },
  };
}
