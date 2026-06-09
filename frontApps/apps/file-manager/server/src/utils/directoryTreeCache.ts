type CacheEntry<T> = {
  value: T;
  expiresAt: number;
};

export class DirectoryTreeCache {
  private cache = new Map<string, CacheEntry<any>>();
  private readonly ttlMs: number;
  private readonly maxSize: number;

  constructor(ttlMs = 30000, maxSize = 300) {
    this.ttlMs = ttlMs;
    this.maxSize = maxSize;
  }

  get<T>(key: string): T | null {
    const entry = this.cache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key);
      return null;
    }
    return entry.value as T;
  }

  set<T>(key: string, value: T): void {
    if (this.cache.size >= this.maxSize) {
      const firstKey = this.cache.keys().next().value;
      if (firstKey) this.cache.delete(firstKey);
    }
    this.cache.set(key, { value, expiresAt: Date.now() + this.ttlMs });
  }
}
