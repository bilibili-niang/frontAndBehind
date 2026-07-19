/**
 * Share Router - 装载 4 个 Share Controller
 *
 * Story: 1.5-controller-and-router
 */

import { SwaggerRouter } from 'koa-swagger-decorator'
import { swaggerSpec } from '@/config/swagger'
import { ShareController } from '@/controller/Share/ShareController'
import { ShareInteractionController } from '@/controller/Share/ShareInteractionController'
import { ShareCategoryController } from '@/controller/Share/ShareCategoryController'
import { ShareTagController } from '@/controller/Share/ShareTagController'
import { ScrapeController } from '@/controller/Share/ScrapeController'

const router = new SwaggerRouter({
  spec: swaggerSpec
})

router.swagger()

router.applyRoute(ShareController)
router.applyRoute(ShareInteractionController)
router.applyRoute(ShareCategoryController)
router.applyRoute(ShareTagController)
router.applyRoute(ScrapeController)

export default router