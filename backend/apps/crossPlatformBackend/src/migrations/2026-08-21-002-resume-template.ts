/**
 * 新增 resume_template 表（ENG-101）
 *
 * 来源：.docs/08-21/12-Resume-Share-P1交付包.md §3.1
 *
 * 变更：
 *   - 新建表 resume_template
 *   - name UNIQUE 索引
 *   - isActive 普通索引（前端选择器筛启用模板）
 *
 * 兼容性：
 *   - init-db.ts 用 seq.sync({ alter: true }) 会自动建表；本迁移为手动物Ops 提供
 */

import { QueryInterface, DataTypes } from 'sequelize'

export default {
  async up(queryInterface: QueryInterface, Sequelize: typeof DataTypes): Promise<void> {
    const exists = await queryInterface.describeTable('resume_template').catch(() => null)
    if (exists) {
      console.info('[migration 2026-08-21-002] resume_template 已存在，跳过')
      return
    }

    await queryInterface.createTable('resume_template', {
      id: { type: Sequelize.CHAR(32), primaryKey: true, allowNull: false },
      name: { type: Sequelize.STRING(50), allowNull: false },
      layout: { type: Sequelize.JSON, allowNull: true },
      thumbnail: { type: Sequelize.STRING(500), allowNull: true },
      description: { type: Sequelize.STRING(200), allowNull: true },
      isActive: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 1 },
      createdBy: { type: Sequelize.CHAR(32), allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true }
    })

    await queryInterface.addIndex('resume_template', ['name'], {
      name: 'idx_resume_template_name',
      unique: true
    })
    await queryInterface.addIndex('resume_template', ['isActive'], {
      name: 'idx_resume_template_isActive'
    })

    console.info('[migration 2026-08-21-002] resume_template 表创建完成')
  },

  async down(queryInterface: QueryInterface): Promise<void> {
    const exists = await queryInterface.describeTable('resume_template').catch(() => null)
    if (!exists) return
    await queryInterface.dropTable('resume_template')
  }
}