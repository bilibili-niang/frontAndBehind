/** 临时自测脚本：清理测试数据 */
import fs from 'fs'
import path from 'path'

const envPath = path.resolve(__dirname, '../backend/apps/crossPlatformBackend/.env.development')
for (const line of fs.readFileSync(envPath, 'utf-8').split('\n')) {
  const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/)
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '')
}

async function main() {
  const seq = (await import('../../backend/apps/crossPlatformBackend/src/config/db')).default
  const [result] = await seq.query("DELETE FROM pan_crawl_keyword WHERE keyword = '自测临时关键词XYZ'")
  console.log('清理测试数据完成, affected:', (result as any).affectedRows)
  await seq.close()
}

main().catch(err => {
  console.error('❌ 失败:', err?.message || err)
  process.exit(1)
})
