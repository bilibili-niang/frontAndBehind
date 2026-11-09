/**
 * 清理 workflow_definition 中 llm 节点画布硬编码的 config.provider（定义 40/41 两个市场 workflow）
 * 背景：2026-11-09 LLM 供应商迁 DB 配置（cron_config），节点 provider 空值=跟随默认供应商；
 *       画布旧值 'glm' 会继续覆盖默认，需置空让「AI 供应商」页的默认切换真正生效。
 * 用法：cd backend/apps/crossPlatformBackend && node ../../../.temp/llm-node-provider-cleanup/clear-llm-provider.mts
 * 说明：静态 Model.update 写 JSON 列（实例 row.update() 两次未持久化的历史坑）；只改 type==='llm' 且 provider 非空的节点。
 */
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const appDir = resolve(import.meta.dirname, '../../backend/apps/crossPlatformBackend')
const require = createRequire(resolve(appDir, 'package.json'))

// 读 app .env.development 拿 DB 连接（脚本在 app 目录外解析不到 pnpm 依赖，createRequire 挂到 app）
const envText = readFileSync(resolve(appDir, '.env.development'), 'utf-8')
const env = Object.fromEntries(
  envText.split(/\r?\n/).filter((l) => l.includes('=') && !l.trim().startsWith('#')).map((l) => {
    const i = l.indexOf('=')
    return [l.slice(0, i).trim(), l.slice(i + 1).trim()]
  })
)

const { Sequelize, QueryTypes } = require('sequelize')
const sequelize = new Sequelize(env.DATABASE_NAME, env.DATABASE_USER || 'root', env.DATABASE_PASSWORD, {
  host: env.DATABASE_HOST,
  port: Number(env.DATABASE_PORT),
  dialect: 'mysql',
  logging: false
})

const DEFINITION_IDS = [40, 41]

async function main() {
  const rows: any[] = await sequelize.query(
    'SELECT id, name, nodes FROM workflow_definition WHERE id IN (:ids)',
    { replacements: { ids: DEFINITION_IDS }, type: QueryTypes.SELECT }
  )
  for (const row of rows) {
    const nodes = typeof row.nodes === 'string' ? JSON.parse(row.nodes) : row.nodes
    let dirty = false
    for (const node of nodes) {
      if (node?.type === 'llm' && node?.config?.provider) {
        console.log(`[def ${row.id} ${row.name}] 节点 ${node.id}(${node.name}) provider "${node.config.provider}" → 置空（跟随默认）`)
        node.config.provider = ''
        dirty = true
      }
    }
    if (dirty) {
      await sequelize.query('UPDATE workflow_definition SET nodes = :nodes WHERE id = :id', {
        replacements: { nodes: JSON.stringify(nodes), id: row.id }
      })
      console.log(`[def ${row.id}] 已写回`)
    } else {
      console.log(`[def ${row.id} ${row.name}] 无 llm 节点 provider 硬编码，跳过`)
    }
  }
  await sequelize.close()
  console.log('完成')
}

main().catch((e) => {
  console.error('失败:', e)
  process.exit(1)
})
