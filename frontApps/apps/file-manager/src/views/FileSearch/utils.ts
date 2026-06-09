import type { FileItem } from './types'

export function resolveFullPath(file: FileItem): string {
  const rawPath = String(file.path || '').trim()
  const name = String(file.name || '').trim()
  if (!rawPath) return ''
  if (!name) return rawPath
  const normalizedPath = rawPath.replace(/[/\\]+/g, '\\').toLowerCase()
  const normalizedName = name.replace(/[/\\]+/g, '\\').toLowerCase()
  if (normalizedPath.endsWith(`\\${normalizedName}`) || normalizedPath === normalizedName) {
    return rawPath
  }
  return `${rawPath}\\${name}`
}
