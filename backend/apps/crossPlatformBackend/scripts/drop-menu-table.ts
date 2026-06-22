/**
 * 菜单管理功能下线迁移脚本
 *
 * 作用：
 *   1) 删除 role_permissions 中指向 name LIKE 'menu:%' 的关联记录
 *   2) 删除 permissions 表中所有 name LIKE 'menu:%' 的权限
 *   3) DROP TABLE IF EXISTS menus
 *
 * 特点：
 *   - 幂等：可重复执行，不会报错
 *   - 顺序：先清关联、再清权限、最后 DROP 表（避免外键依赖问题）
 *   - 不依赖事务：MySQL DDL 隐式提交，DROP TABLE 不能在同一事务中原子化
 *
 * 使用：
 *   cross-env NODE_ENV=local dotenv -e .env ts-node ./scripts/drop-menu-table.ts
 */

import { addAliases } from 'module-alias'
import path from 'path'

addAliases({
  '@': path.join(__dirname, '../src')
})

import sequelize from '../src/config/db'
import { info, error } from '../src/config/log4j'

async function dropMenuTable() {
  try {
    info('开始清理菜单管理相关数据...')

    // 1. 删除 role_permissions 中指向 menu:% 权限的关联
    const [delRolePermResult]: any = await sequelize.query(
      `DELETE FROM role_permissions
        WHERE permissionId IN (SELECT id FROM permissions WHERE name LIKE 'menu:%')`
    )
    info(`✅ role_permissions 中 menu:% 关联清理完成 (affectedRows=${delRolePermResult?.affectedRows ?? 'unknown'})`)

    // 2. 删除 permissions 表中所有 name LIKE 'menu:%' 的权限
    const [delPermResult]: any = await sequelize.query(
      `DELETE FROM permissions WHERE name LIKE 'menu:%'`
    )
    info(`✅ permissions 中 menu:% 清理完成 (affectedRows=${delPermResult?.affectedRows ?? 'unknown'})`)

    // 3. DROP TABLE menus（幂等）
    await sequelize.query(`DROP TABLE IF EXISTS menus`)
    info('✅ menus 表已删除（若不存在则跳过）')

    info('🎉 菜单管理迁移完成！')
    process.exit(0)
  } catch (err) {
    error('菜单管理迁移失败:', err)
    process.exit(1)
  }
}

dropMenuTable()
