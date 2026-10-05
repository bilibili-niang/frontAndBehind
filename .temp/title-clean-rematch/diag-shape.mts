/** 诊断：metaMatchService.searchAll 原始输出形状（2026-10-05） */
import { createRequire } from 'node:module'

const req = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
req('dotenv').config({ path: 'R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', override: true })

async function main() {
  const { metaMatchService } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/MetaMatchService')
  const result = await metaMatchService.searchAll('复仇者联盟')
  for (const [src, outcome] of Object.entries(result.sources)) {
    const o = outcome as any
    console.log(`${src}: ok=${o?.ok} results=${o?.results?.length ?? '无字段'} type=${typeof o} keys=${o ? Object.keys(o).slice(0, 6).join(',') : 'null'}`)
  }
  process.exit(0)
}

void main()
