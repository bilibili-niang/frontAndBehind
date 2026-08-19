import { SwaggerRouter } from 'koa-swagger-decorator'
import { swaggerSpec } from '../../config/swaggerKoa'

/**
 * 按域拆分后的路由入口
 * 所有域控制器在此统一挂载，Swagger 文档仍由单实例生成
 */
// 按业务域引入控制器（从新的域目录引入）
import { FileIndexController } from '../../controller/file-index'
import { HistoryController } from '../../controller/history'
import { ToolsController } from '../../controller/tools'
import { ApiDocsMockController } from '../../controller/api-docs-mock'
import { AppConfigController } from '../../controller/app-config'
import { CompatibilityKoaController } from '../../controller/notifications'
import { FileShareController } from '../../controller/file-share'
import { ApiDebugController } from '../../controller/api-debug'

const router = new SwaggerRouter({ spec: swaggerSpec })
router.prefix('/api')
router.swagger()

// 按业务域依次挂载控制器
router.applyRoute(FileIndexController)
router.applyRoute(HistoryController)
router.applyRoute(ToolsController)
router.applyRoute(ApiDocsMockController)
router.applyRoute(AppConfigController)
router.applyRoute(CompatibilityKoaController)
router.applyRoute(FileShareController)
router.applyRoute(ApiDebugController)

export default router
