// Tiny synchronous event bus. Event names and payloads are listed in CONTRACT.md.
export function createBus() {
  const map = new Map();
  const bus = {
    // Co-op hooks: `tap` sees every event first; when it returns false the event is someone else's and nobody here hears it.
    tap: null,
    on(type, fn) {
      if (!map.has(type)) map.set(type, new Set());
      map.get(type).add(fn);
      return () => map.get(type)?.delete(fn);
    },
    emit(type, payload = {}) {
      if (bus.tap && bus.tap(type, payload) === false) return;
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
  return bus;
}
