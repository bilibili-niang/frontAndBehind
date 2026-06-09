/**
 * 路由自动发现入口（re-export）
 *
 * 实际路由注册在 router/koa/index.ts 中完成。
 * 新增业务域时，只需在 router/koa/index.ts 中：
 *   1. import 域控制器
 *   2. router.applyRoute(ControllerClass)
 *
 * 此文件仅作统一入口，供 koaApp.ts 引入。
 */

export { default } from './koa'
