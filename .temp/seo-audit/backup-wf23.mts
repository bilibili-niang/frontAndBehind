/**
 * 备份生产 workflow_definition id=23 节点 JSON（2026-11-20 双域名改造前）
 *
 * 目的：改 seoPushEngines 节点入参（urls → siteGroups）前，先把原节点 JSON 落盘，
 * 误改可原样写回（沿用 11-13 SEO推送修复先例）。
 * 只读 + 写本地备份文件，不改库。
 *
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/seo-audit/backup-wf23.mts
 */
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import path from 'node:path'

const appDir = path.resolve(process.cwd())
const req = createRequire(path.join(appDir, 'package.json'))
const { Sequelize } = req('sequelize')

const envText = readFileSync(path.join(appDir, '.env.development'), 'utf8')
const env: Record<string, string> = {}
for (const line of envText.split(/\r?\n/)) {
  if (/^[A-Za-z_]+=/.test(line)) {
    const i = line.indexOf('=')
    env[line.slice(0, i).trim()] = line.slice(i + 1).trim()
  }
}

const sequelize = new Sequelize(env.DATABASE_NAME, env.USER_NAME, env.DATABASE_PASSWORD, {
  dialect: 'mysql',
  host: env.DATABASE_HOST,
  port: Number(env.DATABASE_PORT),
  logging: false
})

async function main() {
  const [rows] = await sequelize.query(
    'SELECT id, name, nodes, edges, settings FROM workflow_definition WHERE id = 23'
  )
  const wf = (rows as any[])[0]
  if (!wf) throw new Error('workflow_definition id=23 不存在')

  const outDir = path.resolve(appDir, '../../../.temp/seo-audit')
  mkdirSync(outDir, { recursive: true })
  const out = path.join(outDir, 'workflow-23-backup.json')
  writeFileSync(
    out,
    JSON.stringify(
      { id: wf.id, name: wf.name, nodes: wf.nodes, edges: wf.edges, settings: wf.settings },
      null,
      2
    ),
    'utf8'
  )
  console.log(`已备份 → ${out}`)
  console.log(`名称: ${wf.name}`)
  console.log(`节点数: ${Array.isArray(wf.nodes) ? wf.nodes.length : 'n/a'}`)
  await sequelize.close()
}

main().catch((e) => {
  console.error('备份失败:', e.message)
  process.exit(1)
})
