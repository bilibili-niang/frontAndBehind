/**
 * ResumeVersion 路由（ENG-102 注册位）
 */
import { SwaggerRouter } from 'koa-swagger-decorator'
import { ResumeVersionController } from '@/controller/Resume/ResumeVersionController'
import { swaggerSpec } from '@/config/swagger'

const router = new SwaggerRouter({ spec: swaggerSpec })
router.swagger()
router.applyRoute(ResumeVersionController)

export default router