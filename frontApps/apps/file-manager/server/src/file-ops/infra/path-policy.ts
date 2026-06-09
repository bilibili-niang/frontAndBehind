import path from 'path';

export function normalizeAndResolvePath(input: string): string {
  return path.resolve(String(input || '').trim());
}

export function isPathInside(parentPath: string, targetPath: string): boolean {
  const normalizedParent = normalizeAndResolvePath(parentPath).toLowerCase();
  const normalizedTarget = normalizeAndResolvePath(targetPath).toLowerCase();
  return normalizedTarget === normalizedParent || normalizedTarget.startsWith(`${normalizedParent}${path.sep.toLowerCase()}`);
}
