import { SwaggerRouter } from 'koa-swagger-decorator'
import { swaggerSpec } from '@/config/swagger'
import { PanCrawlController } from '@/controller/PanCrawl/PanCrawlController'
import { SearchProviderController } from '@/controller/PanCrawl/SearchProviderController'

const router = new SwaggerRouter({
  spec: swaggerSpec
})

router.swagger()

router.applyRoute(PanCrawlController)
router.applyRoute(SearchProviderController)

export default router
