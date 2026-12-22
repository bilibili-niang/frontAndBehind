import { SwaggerRouter } from 'koa-swagger-decorator'
import { swaggerSpec } from '@/config/swagger'
import { ImageProxyController } from '@/controller/ImageProxyController'

const router = new SwaggerRouter({ spec: swaggerSpec })
router.swagger()
router.applyRoute(ImageProxyController)
export default router
