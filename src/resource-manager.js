// Shared resource coordination: request deduplication with independent subscriber
// cancellation, bounded LRU caches with disposal hooks, idempotent stylesheet loading,
// and screen-transition cancellation tokens.

function abortError() {
  return new DOMException('aborted', 'AbortError');
}

export function createBoundedCache(limit, { onEvict } = {}) {
  const map = new Map();
  const maxEntries = Math.max(1, limit | 0);
  return {
    get size() { return map.size; },
    has(key) { return map.has(key); },
    get(key) {
      if (!map.has(key)) return undefined;
      const value = map.get(key);
      map.delete(key);
      map.set(key, value);
      return value;
    },
    peek(key) { return map.get(key); },
    set(key, value) {
      if (map.has(key)) map.delete(key);
      map.set(key, value);
      while (map.size > maxEntries) {
        const oldestKey = map.keys().next().value;
        const oldestValue = map.get(oldestKey);
        map.delete(oldestKey);
        onEvict?.(oldestValue, oldestKey);
      }
      return value;
    },
    delete(key) {
      if (!map.has(key)) return false;
      const value = map.get(key);
      map.delete(key);
      onEvict?.(value, key);
      return true;
    },
    take(key) {
      if (!map.has(key)) return undefined;
      const value = map.get(key);
      map.delete(key);
      return value;
    },
    clear() {
      for (const [key, value] of [...map.entries()]) {
        map.delete(key);
        onEvict?.(value, key);
      }
    },
  };
}

export function createResourceManager() {
  const inflight = new Map();
  const cached = new Map();
  const styles = new Map();

  function acquire(key, loader, { signal = null, cache = false } = {}) {
    if (signal?.aborted) return Promise.reject(abortError());
    if (cache && cached.has(key)) return Promise.resolve(cached.get(key));

    let entry = inflight.get(key);
    if (!entry) {
      const controller = new AbortController();
      const subscribers = new Set();
      let started;
      try { started = Promise.resolve(loader(controller.signal)); }
      catch (error) { started = Promise.reject(error); }
      const promise = started.finally(() => {
        if (inflight.get(key) === entry) inflight.delete(key);
      });
      entry = { controller, subscribers, promise };
      inflight.set(key, entry);
    }

    return new Promise((resolve, reject) => {
      const sub = {};
      let settled = false;
      const cleanup = () => {
        entry.subscribers.delete(sub);
        if (signal && sub.onAbort) signal.removeEventListener('abort', sub.onAbort);
      };
      if (signal) {
        sub.onAbort = () => {
          if (settled) return;
          settled = true;
          cleanup();
          if (entry.subscribers.size === 0) {
            if (inflight.get(key) === entry) inflight.delete(key);
            entry.controller.abort();
          }
          reject(abortError());
        };
        if (signal.aborted) return sub.onAbort();
        signal.addEventListener('abort', sub.onAbort, { once: true });
      }
      entry.subscribers.add(sub);
      entry.promise.then(
        value => {
          if (settled) return;
          settled = true;
          cleanup();
          if (cache && !entry.controller.signal.aborted) cached.set(key, value);
          resolve(value);
        },
        error => { if (!settled) { settled = true; cleanup(); reject(error); } },
      );
    });
  }

  function ensureStylesheet(href) {
    if (!href || typeof document === 'undefined') return Promise.resolve();
    const resolved = new URL(href, document.baseURI).href;
    if (styles.has(resolved)) return styles.get(resolved);
    const existing = [...document.querySelectorAll('link[rel="stylesheet"]')]
      .find(link => link.href === resolved);
    if (existing) {
      const done = Promise.resolve();
      styles.set(resolved, done);
      return done;
    }
    const promise = new Promise((resolve, reject) => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = resolved;
      link.onload = () => resolve();
      link.onerror = () => {
        styles.delete(resolved);
        link.remove();
        reject(new Error(`Stylesheet failed to load: ${href}`));
      };
      document.head.append(link);
    });
    styles.set(resolved, promise);
    return promise;
  }

  function ensureFeatureStyles(name) {
    if (typeof __PD_CSS__ === 'undefined' || !__PD_CSS__?.[name]) return Promise.resolve();
    return ensureStylesheet(__PD_CSS__[name]);
  }

  return {
    acquire,
    ensureStylesheet,
    ensureFeatureStyles,
    get(key) { return cached.get(key); },
    set(key, value) { cached.set(key, value); return value; },
    has(key) { return cached.has(key) || inflight.has(key); },
    take(key) {
      const value = cached.get(key);
      cached.delete(key);
      return value;
    },
    peekInflight(key) { return inflight.get(key)?.promise ?? null; },
    delete(key) {
      cached.delete(key);
      const entry = inflight.get(key);
      if (entry && entry.subscribers.size === 0) {
        entry.controller.abort();
        inflight.delete(key);
      }
    },
    abortAll() {
      for (const [key, entry] of [...inflight.entries()]) {
        entry.controller.abort();
        inflight.delete(key);
      }
    },
  };
}

export function createScreenGate() {
  let token = 0;
  let controller = null;
  return {
    begin() {
      controller?.abort();
      controller = new AbortController();
      const id = ++token;
      return { id, signal: controller.signal, isCurrent: () => id === token && !controller.signal.aborted };
    },
    cancel() {
      token++;
      controller?.abort();
      controller = null;
    },
    current() { return token; },
  };
}

export const sharedResources = globalThis.__pdResources ??= createResourceManager();
