/**
 * 菜单收敛浏览器活体补验 —— 前置脚本
 * 1. 连远程库（.env.development 的 DATABASE_*）核对 operator_test 用户仍在
 * 2. 重置 operator_test 密码为 bcrypt("operator123")（走查临时脚本已删，密码未知）
 * 3. 核对 panCrawl 任务 enabled 状态（dev 后端安全启动前提：enabled=0）
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx ../../.temp/perm-menu-verify/reset-operator-test.mts
 */
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const backendRoot = path.resolve(__dirname, '../../backend')
const requireFromBackend = createRequire(path.join(backendRoot, 'apps/crossPlatformBackend/package.json'))

// 读 .env.development
const envPath = path.join(backendRoot, 'apps/crossPlatformBackend/.env.development')
const env = readFileSync(envPath, 'utf-8')
const getEnv = (k: string) => {
  const m = env.match(new RegExp(`^${k}=(.*)$`, 'm'))
  return m ? m[1].trim() : ''
}

const mysql2 = requireFromBackend('mysql2/promise')
const bcrypt = requireFromBackend('bcryptjs')

const conn = await mysql2.createConnection({
  host: getEnv('DATABASE_HOST'),
  port: Number(getEnv('DATABASE_PORT')),
  user: getEnv('USER_NAME'),
  password: getEnv('DATABASE_PASSWORD'),
  database: getEnv('DATABASE_NAME'),
})

console.log('=== 1. operator_test 用户核对 ===')
const [users] = await conn.query(
  `SELECT id, userName, status FROM user WHERE userName = ?`,
  ['operator_test']
)
console.log(JSON.stringify(users, null, 2))
if (users.length === 0) {
  console.log('!! operator_test 不存在——走查数据可能已被清理，需重建')
  process.exit(1)
}

console.log('\n=== 2. 重置 operator_test 密码为 bcrypt("operator123") ===')
const hash = await bcrypt.hash('operator123', 10)
await conn.query(`UPDATE user SET password = ? WHERE userName = ?`, [hash, 'operator_test'])
console.log('已重置，新密码：operator123')

console.log('\n=== 3. panCrawl 任务 enabled 状态（dev 安全启动前提 enabled=0） ===')
const [jobs] = await conn.query(
  `SELECT id, name, type, enabled, status FROM cron_job WHERE type = 'panCrawl'`
)
console.log(JSON.stringify(jobs, null, 2))
const enabledJobs = (jobs as any[]).filter((j) => j.enabled)
if (enabledJobs.length > 0) {
  console.log(`!! ${enabledJobs.length} 个 panCrawl 任务仍启用——dev 后端启动会触发爬取，建议先停用`)
} else {
  console.log('OK: panCrawl 任务全部停用，dev 后端可安全启动')
}

await conn.end()
console.log('\n完成。')
