/**
 * ResumeTemplate 路由（注册到 resume 模块下，保留原 resume 路由文件不变）
 */
import { SwaggerRouter } from 'koa-swagger-decorator'
import { ResumeTemplateController } from '@/controller/Resume/ResumeTemplateController'
import { swaggerSpec } from '@/config/swagger'

const router = new SwaggerRouter({ spec: swaggerSpec })
router.swagger()
router.applyRoute(ResumeTemplateController)

export default router