/** 临时自测脚本：对比现有表的列名风格 */
import fs from 'fs'
import path from 'path'

const envPath = path.resolve(__dirname, '../backend/apps/crossPlatformBackend/.env.development')
for (const line of fs.readFileSync(envPath, 'utf-8').split('\n')) {
  const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/)
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '')
}

async function main() {
  const seq = (await import('../../backend/apps/crossPlatformBackend/src/config/db')).default
  for (const table of ['pan_crawl_task', 'share']) {
    const [cols] = await seq.query(`SHOW COLUMNS FROM ${table}`)
    console.log(`${table}:`, (cols as any[]).map(c => c.Field).slice(0, 12).join(', '))
  }
  await seq.close()
}

main().catch(err => {
  console.error('❌ 失败:', err?.message || err)
  process.exit(1)
})
