/**
 * Share 业务域 - 7 张表 + 9 条索引
 *
 * 来源：.docs/07-17/admin网盘资源分享数据库迁移初稿.md §3
 * Story: 1.1-db-migration (AC #1, #2, #3, #4, #5, #6, #7)
 *
 * 包含表：shareCategory / shareTag / share / shareFavorite / shareLike / shareComment / shareReport
 * 字符集：utf8mb4 / utf8mb4_unicode_ci / InnoDB
 * 主键：CHAR(32) UUID（继承 BaseModel）
 */

import { QueryInterface, DataTypes } from 'sequelize'

export default {
  async up(queryInterface: QueryInterface, Sequelize: typeof DataTypes): Promise<void> {
    // 1. shareCategory（无依赖）
    await queryInterface.createTable('shareCategory', {
      id: { type: Sequelize.CHAR(32), primaryKey: true, allowNull: false },
      name: { type: Sequelize.STRING(50), allowNull: false },
      slug: { type: Sequelize.STRING(50), allowNull: false, unique: true },
      icon: { type: Sequelize.STRING(100), allowNull: false },
      order: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      description: { type: Sequelize.STRING(500), allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true }
    })
    await queryInterface.addIndex('shareCategory', ['order'], { name: 'idx_shareCategory_order' })

    // 2. shareTag（无依赖）
    await queryInterface.createTable('shareTag', {
      id: { type: Sequelize.CHAR(32), primaryKey: true, allowNull: false },
      name: { type: Sequelize.STRING(50), allowNull: false },
      slug: { type: Sequelize.STRING(50), allowNull: false, unique: true },
      useCount: { type: Sequelize.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true }
    })
    await queryInterface.addIndex('shareTag', { fields: ['useCount'], order: [['useCount', 'DESC']], name: 'idx_shareTag_useCount' })

    // 3. share（依赖 shareCategory）
    await queryInterface.createTable('share', {
      id: { type: Sequelize.CHAR(32), primaryKey: true, allowNull: false },
      userId: { type: Sequelize.CHAR(32), allowNull: false },
      title: { type: Sequelize.STRING(200), allowNull: false },
      url: { type: Sequelize.STRING(500), allowNull: false },
      platform: { type: Sequelize.STRING(20), allowNull: false },
      categoryId: { type: Sequelize.CHAR(32), allowNull: false },
      description: { type: Sequelize.TEXT, allowNull: true },
      coverImage: { type: Sequelize.STRING(500), allowNull: true },
      extractCode: { type: Sequelize.STRING(50), allowNull: true },
      scrapedData: { type: Sequelize.JSON, allowNull: true },
      status: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 0 },
      likeCount: { type: Sequelize.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
      favoriteCount: { type: Sequelize.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
      commentCount: { type: Sequelize.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
      viewCount: { type: Sequelize.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
      reportCount: { type: Sequelize.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true }
    })
    await queryInterface.addIndex('share', ['userId'], { name: 'idx_share_userId' })
    await queryInterface.addIndex('share', ['categoryId'], { name: 'idx_share_categoryId' })
    await queryInterface.addIndex('share', ['platform'], { name: 'idx_share_platform' })
    await queryInterface.addIndex('share', { fields: ['status', 'createdAt'], order: [['createdAt', 'DESC']], name: 'idx_share_status_createdAt' })
    await queryInterface.addIndex('share', { fields: ['title'], name: 'idx_share_title', length: 50 })

    // 4. shareFavorite（依赖 share）
    await queryInterface.createTable('shareFavorite', {
      id: { type: Sequelize.CHAR(32), primaryKey: true, allowNull: false },
      userId: { type: Sequelize.CHAR(32), allowNull: false },
      shareId: { type: Sequelize.CHAR(32), allowNull: false },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true }
    })
    await queryInterface.addIndex('shareFavorite', ['userId', 'shareId'], { unique: true, name: 'uk_shareFavorite_userId_shareId' })
    await queryInterface.addIndex('shareFavorite', ['shareId'], { name: 'idx_shareFavorite_shareId' })

    // 5. shareLike（依赖 share）
    await queryInterface.createTable('shareLike', {
      id: { type: Sequelize.CHAR(32), primaryKey: true, allowNull: false },
      userId: { type: Sequelize.CHAR(32), allowNull: false },
      shareId: { type: Sequelize.CHAR(32), allowNull: false },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true }
    })
    await queryInterface.addIndex('shareLike', ['userId', 'shareId'], { unique: true, name: 'uk_shareLike_userId_shareId' })
    await queryInterface.addIndex('shareLike', ['shareId'], { name: 'idx_shareLike_shareId' })

    // 6. shareComment（依赖 share）
    await queryInterface.createTable('shareComment', {
      id: { type: Sequelize.CHAR(32), primaryKey: true, allowNull: false },
      shareId: { type: Sequelize.CHAR(32), allowNull: false },
      userId: { type: Sequelize.CHAR(32), allowNull: false },
      content: { type: Sequelize.STRING(1000), allowNull: false },
      parentId: { type: Sequelize.CHAR(32), allowNull: true },
      status: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 0 },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true }
    })
    await queryInterface.addIndex('shareComment', { fields: ['shareId', 'createdAt'], order: [['createdAt', 'DESC']], name: 'idx_shareComment_shareId_createdAt' })
    await queryInterface.addIndex('shareComment', ['userId'], { name: 'idx_shareComment_userId' })
    await queryInterface.addIndex('shareComment', ['parentId'], { name: 'idx_shareComment_parentId' })

    // 7. shareReport（依赖 share）
    await queryInterface.createTable('shareReport', {
      id: { type: Sequelize.CHAR(32), primaryKey: true, allowNull: false },
      shareId: { type: Sequelize.CHAR(32), allowNull: false },
      userId: { type: Sequelize.CHAR(32), allowNull: false },
      reason: { type: Sequelize.TINYINT, allowNull: false },
      description: { type: Sequelize.STRING(500), allowNull: true },
      status: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 0 },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true }
    })
    await queryInterface.addIndex('shareReport', ['shareId'], { name: 'idx_shareReport_shareId' })
    await queryInterface.addIndex('shareReport', { fields: ['status', 'createdAt'], order: [['createdAt', 'DESC']], name: 'idx_shareReport_status_createdAt' })
  },

  async down(queryInterface: QueryInterface): Promise<void> {
    // 依赖反序 drop
    await queryInterface.dropTable('shareReport')
    await queryInterface.dropTable('shareComment')
    await queryInterface.dropTable('shareLike')
    await queryInterface.dropTable('shareFavorite')
    await queryInterface.dropTable('share')
    await queryInterface.dropTable('shareTag')
    await queryInterface.dropTable('shareCategory')
  }
}