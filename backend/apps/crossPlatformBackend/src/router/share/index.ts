/**
 * Share Router - 装载 Share Controller（核心 CRUD + 分类 + 链接健康检测 + 提码找回 + 条目管理）
 *
 * Story: 1.5-controller-and-router
 */

import { SwaggerRouter } from 'koa-swagger-decorator'
import { swaggerSpec } from '@/config/swagger'
import { ShareController } from '@/controller/Share/ShareController'
import { ShareCategoryController } from '@/controller/Share/ShareCategoryController'
import { ShareLinkCheckController } from '@/controller/Share/ShareLinkCheckController'
import SharePasscodeRecoveryController from '@/controller/Share/SharePasscodeRecoveryController'
import { ShareTagController } from '@/controller/Share/ShareTagController'
import ShareHealthController from '@/controller/Share/ShareHealthController'
import SeoSitemapController from '@/controller/Share/SeoSitemapController'
import { ShareFileTreeController } from '@/controller/Share/ShareFileTreeController'
import ShareReportController from '@/controller/Share/ShareReportController'
import { ShareItemController } from '@/controller/Share/ShareItemController'
import { ShareExcelImportController } from '@/controller/Share/ShareExcelImportController'


const router = new SwaggerRouter({
  spec: swaggerSpec
})

router.swagger()

router.applyRoute(ShareController)
router.applyRoute(ShareCategoryController)
router.applyRoute(ShareLinkCheckController)
router.applyRoute(SharePasscodeRecoveryController)
router.applyRoute(ShareTagController)
router.applyRoute(ShareHealthController)
router.applyRoute(SeoSitemapController)
router.applyRoute(ShareFileTreeController)
router.applyRoute(ShareReportController)
// 内容条目管理后台（share_item 零管理接口补齐：编辑/隐藏/合并/删除/解绑）
router.applyRoute(ShareItemController)
// Excel 资源清单导入（预览 + 异步导入，需求 .docs/09-28/Excel导入资源功能需求.md）
router.applyRoute(ShareExcelImportController)

export default router
