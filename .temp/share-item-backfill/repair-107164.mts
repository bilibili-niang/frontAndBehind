/** 数据修复：美国恐怖故事合集资源（14466e0a）的三处旧管线错误绑定 */
import { createRequire } from 'node:module'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env.development' })
const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const { shareItemService } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/ItemService/index.js')

const SHARE = '14466e0a17f9431ab48f537d20b625cb'
const DIR = '【S码获取更多资源】最全影视网盘资源/高分电影'

async function main() {
  // 1. 补漏 + 纠错：古堡守灵人（漏识别）与 闪电战（Blitz.2024，旧行错配 tmdb 592）
  //    交给刮削管线定 TMDB（enrichByTitle），证据用树内真实路径
  await shareItemService.syncShareItems(SHARE, null, [
    { title: '古堡守灵人', mediaType: 'movie', evidence: `${DIR}/G 古堡守灵人(2024) 1080P/1080.mkv` },
    { title: '闪电战', mediaType: 'movie', evidence: `${DIR}/闪电战/Blitz.2024.1080p.ATVP.WEBRip.DD5.1.x264-官中.mp4` },
  ] as any)

  // 2. 列出该资源现行条目，供人工核对错绑残留
  const rows = await shareItemService.listShareItems(SHARE)
  console.log('修复后条目：')
  for (const r of rows as any[]) {
    console.log(`  ${r.title} | ${r.kind} | ${r.externalSource}:${r.externalId} | 证据: ${JSON.stringify((r.evidence || {}).paths || []).slice(0, 90)}`)
  }
  await (db as any).close()
}
main().catch((e) => { console.error(e); process.exit(1) })
