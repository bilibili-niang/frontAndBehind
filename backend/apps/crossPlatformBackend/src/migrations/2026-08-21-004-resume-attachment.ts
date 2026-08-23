/**
 * 新增 resume_attachment 表（ENG-103）
 *
 * 来源：.docs/08-21/12-Resume-Share-P1交付包.md §3.3
 */

import { QueryInterface, DataTypes } from 'sequelize'

export default {
  async up(queryInterface: QueryInterface, Sequelize: typeof DataTypes): Promise<void> {
    const exists = await queryInterface.describeTable('resume_attachment').catch(() => null)
    if (exists) {
      console.info('[migration 2026-08-21-004] resume_attachment 已存在，跳过')
      return
    }

    await queryInterface.createTable('resume_attachment', {
      id: { type: Sequelize.CHAR(32), primaryKey: true, allowNull: false },
      resumeId: { type: Sequelize.CHAR(32), allowNull: false },
      fileName: { type: Sequelize.STRING(200), allowNull: false },
      fileUrl: { type: Sequelize.STRING(500), allowNull: false },
      mimeType: { type: Sequelize.STRING(50), allowNull: false },
      size: { type: Sequelize.INTEGER.UNSIGNED, allowNull: false },
      uploadedBy: { type: Sequelize.CHAR(32), allowNull: false },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true }
    })

    await queryInterface.addIndex('resume_attachment', ['resumeId'], {
      name: 'idx_resume_attachment_resumeId'
    })

    console.info('[migration 2026-08-21-004] resume_attachment 表创建完成')
  },

  async down(queryInterface: QueryInterface): Promise<void> {
    const exists = await queryInterface.describeTable('resume_attachment').catch(() => null)
    if (!exists) return
    await queryInterface.dropTable('resume_attachment')
  }
}