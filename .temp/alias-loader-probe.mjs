export async function resolve(specifier, context, next) {
  console.error('[probe]', specifier.slice(0, 60), (context.parentURL||'').slice(-60))
  return next(specifier, context)
}
