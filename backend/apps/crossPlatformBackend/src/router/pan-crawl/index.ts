import { SwaggerRouter } from 'koa-swagger-decorator'
import { swaggerSpec } from '@/config/swagger'
import { PanCrawlController } from '@/controller/PanCrawl/PanCrawlController'

const router = new SwaggerRouter({
  spec: swaggerSpec
})

router.swagger()

router.applyRoute(PanCrawlController)

export default router
