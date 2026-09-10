import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const BASE = 'file:///R:/frontAndBehind/backend/apps/crossPlatformBackend/src/'
export async function resolve(specifier, context, next) {
  if (specifier.startsWith('@/')) return next(BASE + specifier.slice(2), context)
  const parent = context.parentURL || ''
  const isRel = specifier.startsWith('./') || specifier.startsWith('../')
  if (isRel && parent.includes('crossPlatformBackend')) {
    const resolved = new URL(specifier, parent)
    const p = fileURLToPath(resolved)
    const noExt = !/[.][a-z]+$/.test(p)
    if (existsSync(p) && noExt) {
      console.error('[loader] dir->index:', p)
      return next(resolved.href.replace(/[/]$/, '/index.ts'), context)
    }
  }
  return next(specifier, context)
}
