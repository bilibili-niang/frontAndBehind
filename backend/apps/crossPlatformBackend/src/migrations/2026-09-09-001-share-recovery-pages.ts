/**
 * Share 表新增 recoveryPages 列（提取码找回命中页沉淀）
 *
 * 背景：FR-2（2026-09-09 资源首页质量与列表体验需求）——百度缺码资源执行找回时，
 * 反搜命中的第三方收录页 URL/候选码/验证结论此前仅存于任务内存，用完即弃；
 * 本列把证据沉淀下来，供管理端查看与二次人工访问。
 * 结构：RecoveryPageRecord[]（每命中页一条 + no-candidate 摘要一条），见 schema/share/Share.ts。
 *
 * 注意：initDatabase() 的 sequelize.sync() 不建新列（只建新表），
 * 本文件需手动执行（幂等，可重复跑）：
 *   cd backend/apps/crossPlatformBackend
 *   npx tsx --tsconfig tsconfig.json -e "..." （或经 .temp runner 调用 up）
 */

import { QueryInterface, DataTypes } from 'sequelize'

export default {
  async up(queryInterface: QueryInterface, Sequelize: typeof DataTypes): Promise<void> {
    const tableDesc = await queryInterface.describeTable('share').catch(() => null)
    if (!tableDesc) {
      console.warn('[migration 2026-09-09-001] 表 share 不存在，跳过')
      return
    }

    if (!tableDesc['recoveryPages']) {
      await queryInterface.addColumn('share', 'recoveryPages', {
        type: Sequelize.JSON,
        allowNull: true,
        comment: '提取码找回命中页沉淀：[{jobId,pageUrl,pageTitle,matchedUrl,candidates,outcome,checkedAt}]'
      })
      console.info('[migration 2026-09-09-001] share.recoveryPages 添加完成')
    } else {
      console.info('[migration 2026-09-09-001] share.recoveryPages 已存在，跳过')
    }
  },

  async down(queryInterface: QueryInterface): Promise<void> {
    const tableDesc = await queryInterface.describeTable('share').catch(() => null)
    if (!tableDesc) return

    if (tableDesc['recoveryPages']) {
      await queryInterface.removeColumn('share', 'recoveryPages')
      console.info('[migration 2026-09-09-001] share.recoveryPages 已删除')
    }
  }
}
