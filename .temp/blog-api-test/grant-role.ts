/**
 * Grant/revoke the editor role for a user (direct DB on user_roles). ASCII-only.
 * Usage:
 *   tsx grant-role.ts <userId>            # grant
 *   tsx grant-role.ts <userId> --revoke   # revoke
 */
import { createRequire } from 'node:module'
import path from 'path'

const appRequire = createRequire(path.resolve(process.cwd(), 'package.json'))
const { addAliases } = appRequire('module-alias')
const dotenv = appRequire('dotenv')

addAliases({ '@': path.resolve(process.cwd(), 'src') })
dotenv.config({ path: path.resolve(process.cwd(), '.env.development') })
process.env.NODE_ENV = 'development'

async function main() {
  const args = process.argv.slice(2)
  const userId = args[0]
  const revoke = args.indexOf('--revoke') > -1
  if (!userId) throw new Error('missing userId')

  const dbModule = await import('@/config/db')
  const sequelize = dbModule.default
  const roleModule = await import('@/schema/role')
  const Role = roleModule.default
  const userRoleModule = await import('@/schema/userRole')
  const UserRole = userRoleModule.default

  const editorRole = await Role.findOne({ where: { name: 'editor' } })
  if (!editorRole) throw new Error('editor role not found (seed not run?)')

  if (revoke) {
    const n = await UserRole.destroy({ where: { userId: userId, roleId: editorRole.id }, force: true })
    console.log('revoke editor from ' + userId + ' (' + n + ' rows)')
  } else {
    const existing = await UserRole.findOne({ where: { userId: userId, roleId: editorRole.id } })
    if (existing) {
      console.log('already granted: ' + userId)
    } else {
      await UserRole.create({ userId: userId, roleId: editorRole.id })
      console.log('granted editor to ' + userId)
    }
  }
  await sequelize.close()
}

void main()
