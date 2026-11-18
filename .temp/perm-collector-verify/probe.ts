/** 探 apiRouter.stack 结构定位收集器扫空原因 */
import apiRouter from '@/router/api-index'

const stack: any[] = (apiRouter as any).stack || []
console.log('stack length:', stack.length)
const withPerm: any[] = []
for (const layer of stack) {
  const mws: any[] = layer.stack || layer.middleware || []
  for (const m of mws) {
    if (m && typeof m === 'function' && (m as any).permCode !== undefined) {
      withPerm.push({ path: layer.path, methods: layer.methods, code: m.permCode })
    }
  }
}
console.log('with permCode:', withPerm.length)
console.log(JSON.stringify(withPerm.slice(0, 5), null, 2))
// 看 permission 路由 layer 的 middleware 形态
const permLayers = stack.filter(l => String(l.path).includes('/permission'))
console.log('permission layers:', permLayers.map(l => ({ path: l.path, methods: l.methods, mwCount: (l.middleware||[]).length })))
if (permLayers[0]) {
  console.log('first perm layer middleware:', (permLayers[0].middleware||[]).map((m:any)=> typeof m === 'function' ? (m.name||'anon')+(m.permCode?`[${m.permCode}]`:'') : typeof m))
}
