/** seoCollectUrls 只读探针：带生产 .env 运行（仅 SELECT 查询），验证 PUBLIC_BASE_URL + 采集链路 */
import 'dotenv/config'
async function main() {
  const dbMod = await import('file:///P:/frontAndBehind/backend/apps/crossPlatformBackend/src/config/db')
  await (dbMod as any).default.authenticate()
  const mod = await import('file:///P:/frontAndBehind/backend/apps/crossPlatformBackend/src/service/SeoCronService/index')
  const urls = await (mod as any).seoCronService.collectUrls()
  if (urls.length > 1000 && urls[0].startsWith('http')) {
    console.log(`PASS collectUrls count=${urls.length} sample=${urls[0]}`)
  } else {
    console.log(`FAIL count=${urls.length} sample=${urls[0]}`)
    process.exit(1)
  }
}
main().catch(e => {
  console.log('FAIL', String(e).slice(0, 200))
  process.exit(1)
})
