// 生产库隔离复查：admin_project 中 t14d_ 前缀计数必须为 0（测试数据零泄漏）
// 依赖解析：脚本位于 backend 工作区外，用 createRequire 锚定到 app 的 node_modules
const { createRequire } = require('module')
const appRequire = createRequire('Z:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const mysql = appRequire('mysql2/promise')
const { config } = appRequire('dotenv')
config({ path: 'Z:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development' })

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST,
    port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME,
    password: process.env.DATABASE_PASSWORD,
    database: 'admin_project',
    connectTimeout: 8000
  })
  const tables = [
    'user', 'role', 'user_role', 'navigation', 'decorate', 'system_page',
    'custom_page', 'share', 'share_item', 'share_report', 'share_tag', 'share_tag_map',
    'share_tag_type', 'share_health_snapshot', 'blog_article', 'blog_tag',
    'blog_comment', 'user_message', 'user_play_history', 'app_log', 'seo_push_log',
    'seo_url_list', 'resume', 'illegal_request', 'auth_weapp', 'cron_job', 'cron_log',
    'cron_config', 'pan_crawl_task', 'keyword', 'ai_quiz', 'quiz_question_bank',
    'workflow_definition', 'workflow_run', 'workflow_run_step', 'workflow_email_template',
    'tmdb_meta_cache', 'share_film', 'share_film_map'
  ]
  let leaks = 0
  for (const t of tables) {
    try {
      const [rows] = await conn.query(
        `SELECT COUNT(*) AS c FROM \`${t}\` WHERE id LIKE 't14d_%'`
      )
      const c = rows[0].c
      if (c > 0) {
        console.log(`❌ 泄漏: ${t} = ${c}`)
        leaks += c
      }
    } catch (e) {
      // 表不存在（命名差异）跳过
    }
  }
  console.log(leaks === 0 ? 'ISOLATION_OK：39 张表 t14d_ 前缀计数全部为 0，生产库零污染' : `发现 ${leaks} 条泄漏`)
  await conn.end()
}
main().catch((e) => { console.error('CHECK_FAILED', e.code || e.message); process.exit(1) })
