// En liten R2 i minnet for testene: head, get, put, list (prefix, cursor) og delete.
export function fakeR2() {
  const m = new Map();
  return {
    map: m,
    head: async (k) => (m.has(k) ? { key: k } : null),
    get: async (k) => (m.has(k) ? { text: async () => m.get(k) } : null),
    put: async (k, v) => { m.set(k, typeof v === 'string' ? v : String(v)); },
    delete: async (ks) => { for (const k of [].concat(ks)) m.delete(k); },
    list: async ({ prefix = '' } = {}) => ({ objects: [...m.keys()].filter((k) => k.startsWith(prefix)).sort().map((key) => ({ key })), truncated: false }),
  };
}
