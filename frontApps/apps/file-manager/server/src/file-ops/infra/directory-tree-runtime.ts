export type DirectoryTreeStats = {
  cacheHit: number;
  cacheMiss: number;
  negativeHit: number;
};

const DIRECTORY_TREE_NEGATIVE_CACHE_TTL_MS = 15000;
const negativeCache = new Map<string, number>();

let cacheHit = 0;
let cacheMiss = 0;
let negativeHit = 0;

export function getDirectoryTreeStats(): DirectoryTreeStats {
  return { cacheHit, cacheMiss, negativeHit };
}

export function markDirectoryTreeCacheHit(): void {
  cacheHit += 1;
}

export function markDirectoryTreeCacheMiss(): void {
  cacheMiss += 1;
}

export function markDirectoryTreeNegativeHit(): void {
  negativeHit += 1;
}

export function hasNegativeCache(key: string): boolean {
  const at = negativeCache.get(key);
  return Boolean(at && Date.now() - at < DIRECTORY_TREE_NEGATIVE_CACHE_TTL_MS);
}

export function setNegativeCache(key: string): void {
  negativeCache.set(key, Date.now());
}
