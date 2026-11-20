/**
 * 迁移：workflow_definition id=23 的 seoPushEngines 节点入参 urls → siteGroups（2026-11-20 双域名改造）
 *
 * 背景：seoCollectUrls 节点输出由平铺 urls 改为按站点分组 siteGroups，
 *       seoPushEngines 的 config key 同步改为 siteGroups（引用 {{a.siteGroups}}）。
 *
 * 安全：
 *  - 先 SELECT 备份（backup-wf23.mts 已落 .temp/seo-audit/workflow-23-backup.json）
 *  - 单行 UPDATE，只改 nodes JSON 里 type=seoPushEngines 的 config
 *  - 幂等：已是 siteGroups 则跳过
 *
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/seo-audit/migrate-wf23-sitegroups.mts
 * 回滚：把 nodes 写回 backup 里的原值
 */
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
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
  const [rows] = await sequelize.query('SELECT nodes FROM workflow_definition WHERE id = 23')
  const wf = (rows as any[])[0]
  if (!wf) throw new Error('workflow_definition id=23 不存在')

  const nodes: any[] = Array.isArray(wf.nodes) ? wf.nodes : JSON.parse(wf.nodes)
  const node = nodes.find((n) => n.type === 'seoPushEngines')
  if (!node) throw new Error('未找到 seoPushEngines 节点')

  if (node.config?.siteGroups !== undefined) {
    console.log('已是 siteGroups 形态，跳过（幂等）')
    await sequelize.close()
    return
  }

  const oldUrls = node.config?.urls
  console.log('改前 config.urls =', JSON.stringify(oldUrls))

  node.config = {
    ...node.config,
    siteGroups: '{{a.siteGroups}}',
    engines: 'indexnow,baidu'
  }
  delete node.config.urls

  console.log('改后 config =', JSON.stringify(node.config))

  await sequelize.query('UPDATE workflow_definition SET nodes = :nodes WHERE id = 23', {
    replacements: { nodes: JSON.stringify(nodes) }
  })

  // 回读确认
  const [verify] = await sequelize.query('SELECT nodes FROM workflow_definition WHERE id = 23')
  const after = (verify as any[])[0].nodes
  const afterNodes: any[] = Array.isArray(after) ? after : JSON.parse(after)
  const afterNode = afterNodes.find((n) => n.type === 'seoPushEngines')
  console.log('回读确认 config =', JSON.stringify(afterNode.config))

  await sequelize.close()
  console.log('迁移完成')
}

main().catch((e) => {
  console.error('迁移失败:', e.message)
  process.exit(1)
})
