/**
 * ResumeAttachment 路由（ENG-103 注册位）
 */
import { SwaggerRouter } from 'koa-swagger-decorator'
import { ResumeAttachmentController } from '@/controller/Resume/ResumeAttachmentController'
import { swaggerSpec } from '@/config/swagger'

const router = new SwaggerRouter({ spec: swaggerSpec })
router.swagger()
router.applyRoute(ResumeAttachmentController)

export default router