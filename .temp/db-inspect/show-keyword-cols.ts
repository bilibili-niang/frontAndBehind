/** 临时自测脚本：查看 pan_crawl_keyword 实际列名 */
import fs from 'fs'
import path from 'path'

const envPath = path.resolve(__dirname, '../backend/apps/crossPlatformBackend/.env.development')
for (const line of fs.readFileSync(envPath, 'utf-8').split('\n')) {
  const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/)
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '')
}

async function main() {
  const seq = (await import('../../backend/apps/crossPlatformBackend/src/config/db')).default
  const [cols] = await seq.query('SHOW COLUMNS FROM pan_crawl_keyword')
  console.log('COLUMNS:', (cols as any[]).map(c => c.Field).join(', '))
  await seq.close()
}

main().catch(err => {
  console.error('❌ 失败:', err?.message || err)
  process.exit(1)
})
