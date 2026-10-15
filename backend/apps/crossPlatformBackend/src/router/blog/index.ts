/**
 * Blog Router - 装载博客文章 Controller（公开阅读 + 作者管理）
 * 需求：.docs/10-13/博客功能需求.md（2026-10-13）
 */

import { SwaggerRouter } from 'koa-swagger-decorator'
import { swaggerSpec } from '@/config/swagger'
import { BlogArticleController } from '@/controller/Blog'
import { BlogInteractionController } from '@/controller/Blog/BlogInteractionController'

const router = new SwaggerRouter({ spec: swaggerSpec })

router.swagger()

router.applyRoute(BlogArticleController)
router.applyRoute(BlogInteractionController)

export default router
