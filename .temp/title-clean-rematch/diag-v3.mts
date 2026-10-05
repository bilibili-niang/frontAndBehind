/** 诊断 v3：独立进程调 ItemAutoMatchService.searchAll（金丝雀同路径）+ matchOne 单条 */
import { createRequire } from 'node:module'

const req = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
req('dotenv').config({ path: 'R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', override: true })

async function main() {
  const { itemAutoMatchService } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/ItemAutoMatchService')
  const svc = itemAutoMatchService as any

  console.log('== 金丝雀同款 searchAll ==')
  const t0 = Date.now()
  try {
    const res = await svc.searchAll('复仇者联盟')
    for (const [src, o] of Object.entries(res)) {
      const oo = o as any
      console.log(`  ${src}: ok=${oo?.ok} results=${oo?.results?.length ?? '?'}${oo?.error ? ' err=' + String(oo.error).slice(0, 60) : ''}`)
    }
    const anyOk = Object.values(res).some((o: any) => o?.ok === true)
    console.log(`  => anyOk=${anyOk}（耗时 ${Date.now() - t0}ms）`)
  } catch (e) {
    console.log(`  searchAll 抛错(${Date.now() - t0}ms):`, (e as Error).message.slice(0, 150))
  }
  process.exit(0)
}

void main()
