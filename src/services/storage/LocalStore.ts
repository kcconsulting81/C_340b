import localforage from "localforage";

const store = localforage.createInstance({ name: "mc-340b" });

export const LocalStore = {
  async set<T>(collection: string, key: string, value: T) {
    return store.setItem(`${collection}:${key}`, value);
  },
  async get<T>(collection: string, key: string): Promise<T | null> {
    return store.getItem(`${collection}:${key}`);
  },
  async remove(collection: string, key: string) {
    return store.removeItem(`${collection}:${key}`);
  },
  async list<T>(collection: string): Promise<{ key: string; value: T }[]> {
    const results: { key: string; value: T }[] = [];
    await store.iterate<T, void>((value, key) => {
      if (key.startsWith(`${collection}:`)) {
        results.push({ key: key.replace(`${collection}:`, ""), value });
      }
    });
    return results;
  },
  async exportAll(): Promise<Record<string, unknown>> {
    const out: Record<string, unknown> = {};
    await store.iterate<unknown, void>((value, key) => {
      out[key] = value as unknown;
    });
    return out;
  },
  async importAll(data: Record<string, unknown>) {
    const entries = Object.entries(data);
    for (const [key, value] of entries) {
      await store.setItem(key, value);
    }
  },
  async clearAll() {
    await store.clear();
  },
};
