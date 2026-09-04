/**
 * 数据库自检和初始化工具
 * 在应用启动时自动运行，确保数据库和基础数据已就绪
 */

import sequelize from '@/config/db'
import { info, error } from '@/config/log4j'
import { setAdminUser, setDefaultNavigation, setDefaultSystemPages, setDefaultRoles } from '@/utils/initialize'
import { seedUserRoles } from '../../scripts/seed-user-roles'
import { seedPermissionData } from '../../scripts/seed-permission-data'

/**
 * 检查数据库连接
 */
async function checkDatabaseConnection() {
  try {
    info('检查数据库连接...')
    await sequelize.authenticate()
    info('✅ 数据库连接成功')
  } catch (err) {
    error('❌ 数据库连接失败:', err)
    throw new Error('无法连接到数据库，请检查数据库配置')
  }
}

/**
 * 同步表结构
 */
async function syncDatabaseTables() {
  try {
    info('同步数据库表结构...')
    // 不用 alter:true：alter 会按模型定义隐式改列/删列，与 src/migrations 手写迁移冲突。
    // 结构变更一律走手写迁移；sync 只负责创建缺失的新表
    await sequelize.sync()
    info('✅ 表结构同步完成')
  } catch (err) {
    error('❌ 表结构同步失败:', err)
    throw new Error('数据库表结构同步失败')
  }
}

/**
 * 初始化基础数据
 */
async function initializeBaseData() {
  try {
    info('初始化基础数据...')
    await setAdminUser()
    await setDefaultRoles()
    await setDefaultNavigation()
    await setDefaultSystemPages()
    await seedUserRoles()
    await seedPermissionData()
    info('✅ 基础数据初始化完成')
  } catch (err) {
    error('❌ 基础数据初始化失败:', err)
    throw new Error('基础数据初始化失败')
  }
}

/**
 * 清理未注册表：库内存在但 db.ts models 未注册的表
 *
 * 安全阀（防止"模型漏注册"事故被放大为数据删除）：
 *   1. DB_DROP_UNREGISTERED=false 可整体关停（默认开启）
 *   2. 空表直接 DROP；非空表默认跳过并打 ERROR 告警，
 *      仅当 DB_DROP_UNREGISTERED_FORCE=true 时才删除非空表
 *   3. DB_TABLE_KEEP_LIST=表1,表2 保护名单内的表永不删除（手工运维表兜底）
 */
async function dropUnregisteredTables() {
  try {
    if (process.env.DB_DROP_UNREGISTERED === 'false') {
      info('未注册表清理：已通过 DB_DROP_UNREGISTERED=false 关闭')
      return
    }
    const force = process.env.DB_DROP_UNREGISTERED_FORCE === 'true'
    const keepList = (process.env.DB_TABLE_KEEP_LIST || '')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean)

    const allTables = (await sequelize.getQueryInterface().showAllTables()) as string[]
    // MySQL lower_case_table_names=1 时库内表名统一小写，模型 tableName 可能是驼峰，统一小写比较
    const registered = new Set(
      Object.values(sequelize.models).map(m => {
        const name = m.getTableName()
        const tableName = typeof name === 'string' ? name : (name as { tableName: string }).tableName
        return tableName.toLowerCase()
      })
    )
    const orphans = allTables.filter(t => !registered.has(t.toLowerCase()) && !keepList.map(k => k.toLowerCase()).includes(t.toLowerCase()))
    if (orphans.length === 0) {
      info('未注册表清理：无孤儿表')
      return
    }

    for (const table of orphans) {
      const [rows] = await sequelize.query(`SELECT COUNT(*) AS c FROM \`${table}\``)
      const count = Number((rows as Array<{ c: number }>)[0]?.c ?? 0)
      if (count > 0 && !force) {
        error(`未注册表清理：表 \`${table}\` 有 ${count} 行数据，已跳过（需删除请人工确认后开启 DB_DROP_UNREGISTERED_FORCE）`)
        continue
      }
      await sequelize.getQueryInterface().dropTable(table)
      info(`未注册表清理：已删除孤儿表 \`${table}\`（原 ${count} 行）`)
    }
  } catch (err) {
    error('未注册表清理失败:', err)
    throw new Error('未注册表清理失败')
  }
}

/**
 * 数据库自检和初始化主函数
 * 按顺序运行：连接检查 -> 表结构同步 -> 未注册表清理 -> 数据初始化
 */
export async function initDatabase() {
  try {
    // 1. 检查数据库连接
    await checkDatabaseConnection()
    
    // 2. 同步表结构
    await syncDatabaseTables()

    // 3. 清理未注册表（在 sync 之后：先建后清，确保新注册表不被误删）
    await dropUnregisteredTables()
    
    // 4. 初始化基础数据
    await initializeBaseData()
    
    info('🎉 数据库自检和初始化全部完成')
  } catch (err) {
    error('数据库自检过程中断:', err)
    throw err
  }
}
