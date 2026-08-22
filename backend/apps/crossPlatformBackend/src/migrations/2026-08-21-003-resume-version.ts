/**
 * 新增 resume_version 表（ENG-102）
 *
 * 来源：.docs/08-21/12-Resume-Share-P1交付包.md §3.2
 */

import { QueryInterface, DataTypes } from 'sequelize'

export default {
  async up(queryInterface: QueryInterface, Sequelize: typeof DataTypes): Promise<void> {
    const exists = await queryInterface.describeTable('resume_version').catch(() => null)
    if (exists) {
      console.info('[migration 2026-08-21-003] resume_version 已存在，跳过')
      return
    }

    await queryInterface.createTable('resume_version', {
      id: { type: Sequelize.CHAR(32), primaryKey: true, allowNull: false },
      resumeId: { type: Sequelize.CHAR(32), allowNull: false },
      snapshot: { type: Sequelize.JSON, allowNull: false },
      version: { type: Sequelize.INTEGER.UNSIGNED, allowNull: false },
      operatorId: { type: Sequelize.CHAR(32), allowNull: true },
      changeNote: { type: Sequelize.STRING(200), allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true }
    })

    await queryInterface.addIndex('resume_version', ['resumeId'], {
      name: 'idx_resume_version_resumeId'
    })
    await queryInterface.addIndex('resume_version', ['resumeId', 'version'], {
      name: 'idx_resume_version_resumeId_version',
      unique: true
    })

    console.info('[migration 2026-08-21-003] resume_version 表创建完成')
  },

  async down(queryInterface: QueryInterface): Promise<void> {
    const exists = await queryInterface.describeTable('resume_version').catch(() => null)
    if (!exists) return
    await queryInterface.dropTable('resume_version')
  }
}