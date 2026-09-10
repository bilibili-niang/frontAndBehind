/**
 * 临时脚本：为 share 表添加 manualMatch 列
 *
 * 运行方式：cd backend/apps/crossPlatformBackend && npx tsx ../../.temp/add-manual-match-column.ts
 */

import { Sequelize } from 'sequelize'

const sequelize = new Sequelize({
  database: 'admin_project',
  username: 'root',
  password: '123456',
  host: 'localhost',
  dialect: 'mysql',
  logging: console.log
})

async function main() {
  try {
    // 检查列是否存在
    const [results] = await sequelize.query(
      "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = 'admin_project' AND TABLE_NAME = 'share' AND COLUMN_NAME = 'manualMatch'"
    )

    if ((results as any[]).length > 0) {
      console.log('✅ manualMatch 列已存在，跳过')
      return
    }

    // 添加列
    await sequelize.query(
      "ALTER TABLE share ADD COLUMN manualMatch BOOLEAN NOT NULL DEFAULT FALSE COMMENT '是否手动匹配 TMDB'"
    )
    console.log('✅ manualMatch 列添加成功')
  } catch (e: any) {
    console.error('❌ 失败:', e.message)
  } finally {
    await sequelize.close()
  }
}

main()
