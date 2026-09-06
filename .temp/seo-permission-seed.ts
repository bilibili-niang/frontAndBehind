/**
 * 一次性幂等脚本：为恢复鉴权的 SEO 接口种子权限并授予拥有 share:manage 的角色
 * 用法：cd backend/apps/crossPlatformBackend && npx dotenv -e .env.development tsx R:/frontAndBehind/.temp/seo-permission-seed.ts
 * 自包含：直接按 .env.development 建连，不依赖应用内模块别名
 */
import { Sequelize } from 'sequelize'
import crypto from 'crypto'

const PERMS = [
  { name: 'seo:push', displayName: 'SEO手动推送', type: 'api', resource: 'seo', action: 'create' },
  { name: 'seo:log', displayName: 'SEO推送日志', type: 'api', resource: 'seo', action: 'view' },
  { name: 'seo:url:create', displayName: 'SEO URL写入', type: 'api', resource: 'seo', action: 'create' }
]

const id = () => crypto.randomBytes(16).toString('hex')
const now = () => new Date()

async function main() {
  const seq = new Sequelize(
    process.env.DATABASE_NAME as string,
    process.env.USER_NAME as string,
    process.env.DATABASE_PASSWORD as string,
    { host: process.env.DATABASE_HOST || '127.0.0.1', port: Number(process.env.DATABASE_PORT || 3306), dialect: 'mysql', logging: false }
  )
  await seq.authenticate()

  async function findPermId(name: string): Promise<string | null> {
    const [rows]: any[] = await seq.query('SELECT id FROM permissions WHERE name = :name LIMIT 1', { replacements: { name } })
    return rows.length ? rows[0].id : null
  }

  for (const p of PERMS) {
    if (await findPermId(p.name)) continue
    await seq.query('INSERT INTO permissions (id, name, displayName, type, resource, action, createdAt, updatedAt) VALUES (:id, :name, :displayName, :type, :resource, :action, :now, :now)', {
      replacements: { id: id(), name: p.name, displayName: p.displayName, type: p.type, resource: p.resource, action: p.action, now: now() }
    })
    console.log('permission created:', p.name)
  }

  const shareId = await findPermId('share:manage')
  if (!shareId) { console.log('未找到 share:manage，跳过授权'); return }
  const [rolePerms]: any[] = await seq.query('SELECT roleId FROM role_permissions WHERE permissionId = :pid', { replacements: { pid: shareId } })
  for (const rp of rolePerms) {
    for (const p of PERMS) {
      const pid = await findPermId(p.name)
      if (!pid) continue
      const [exist]: any[] = await seq.query('SELECT id FROM role_permissions WHERE roleId = :rid AND permissionId = :pid LIMIT 1', { replacements: { rid: rp.roleId, pid } })
      if (exist.length) continue
      await seq.query('INSERT INTO role_permissions (id, roleId, permissionId, createdAt, updatedAt) VALUES (:id, :rid, :pid, :now, :now)', {
        replacements: { id: id(), rid: rp.roleId, pid, now: now() }
      })
      console.log(`granted ${p.name} -> role ${rp.roleId}`)
    }
  }
  console.log('done')
  await seq.close()
}

main().catch(e => { console.error(e); process.exit(1) })
