export async function resolve(specifier, context, next) {
  const r = await next(specifier, context)
  return r
}
