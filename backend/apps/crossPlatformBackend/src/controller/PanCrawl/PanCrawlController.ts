import { body, middlewares, responses, routeConfig } from 'koa-swagger-decorator'
import { Context } from 'koa'
import { ctxBody, ResponseCode } from '@/utils'
import { jwtMust } from '@/middleware'
import { permissionMust } from '@/middleware/permission'
import { getErrorMessage } from '@/types/controller'
import { panCrawlService } from '@/service/PanCrawl/PanCrawlService'
import {
  CreateTaskReq,
  CreateTaskRes,
  TaskListRes,
  TaskDetailRes,
  TaskProgressRes,
  ResourceListRes,
  ResourceDetailRes
} from './type'

class PanCrawlController {
  @routeConfig({
    method: 'post',
    path: '/pan-crawl/task',
    summary: '创建网盘爬取任务',
    tags: ['网盘爬取']
  })
  @middlewares([jwtMust, permissionMust('share:manage')])
  @body(CreateTaskReq)
  @responses(CreateTaskRes)
  async createTask(ctx: Context) {
    try {
      const userId = (ctx as any).state?.user?.id || (ctx as any).user?.id || 'anonymous'
      const data = ctx.parsed?.body as any
      const result = await panCrawlService.createTask(userId, data)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '爬取任务已创建', data: result })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || ResponseCode.INTERNAL_ERROR, msg: e?.message || '创建爬取任务失败', data: null })
    }
  }

  @routeConfig({
    method: 'get',
    path: '/pan-crawl/task',
    summary: '查询爬取任务列表',
    tags: ['网盘爬取']
  })
  @middlewares([jwtMust, permissionMust('share:manage')])
  @responses(TaskListRes)
  async listTasks(ctx: Context) {
    try {
      const q = ctx.query as any
      const data = await panCrawlService.listTasks({
        current: Number(q.current || 1),
        size: Number(q.size || 20),
        status: q.status,
        mode: q.mode,
        keyword: q.keyword
      })
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取爬取任务成功', data })
    } catch (e: unknown) {
      ctx.body = ctxBody({ success: false, code: ResponseCode.INTERNAL_ERROR, msg: '获取爬取任务失败', data: getErrorMessage(e) })
    }
  }

  @routeConfig({
    method: 'get',
    path: '/pan-crawl/task/:taskId',
    summary: '查询爬取任务详情',
    tags: ['网盘爬取']
  })
  @middlewares([jwtMust, permissionMust('share:manage')])
  @responses(TaskDetailRes)
  async getTask(ctx: Context) {
    try {
      const { taskId } = ctx.params as any
      const data = await panCrawlService.getTask(taskId)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取任务详情成功', data })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || ResponseCode.INTERNAL_ERROR, msg: e?.message || '获取任务详情失败', data: null })
    }
  }

  @routeConfig({
    method: 'get',
    path: '/pan-crawl/task/:taskId/progress',
    summary: '查询爬取任务进度',
    tags: ['网盘爬取']
  })
  @middlewares([jwtMust, permissionMust('share:manage')])
  @responses(TaskProgressRes)
  async getTaskProgress(ctx: Context) {
    try {
      const { taskId } = ctx.params as any
      const data = await panCrawlService.getTaskProgress(taskId)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取任务进度成功', data })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || ResponseCode.INTERNAL_ERROR, msg: e?.message || '获取任务进度失败', data: null })
    }
  }

  @routeConfig({
    method: 'get',
    path: '/pan-crawl/resource',
    summary: '查询爬取结果列表',
    tags: ['网盘爬取']
  })
  @middlewares([jwtMust, permissionMust('share:manage')])
  @responses(ResourceListRes)
  async listResources(ctx: Context) {
    try {
      const q = ctx.query as any
      const data = await panCrawlService.listResources({
        current: Number(q.current || 1),
        size: Number(q.size || 20),
        keyword: q.keyword,
        platform: q.platform,
        source: q.source,
        taskId: q.taskId
      })
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取爬取结果成功', data })
    } catch (e: unknown) {
      ctx.body = ctxBody({ success: false, code: ResponseCode.INTERNAL_ERROR, msg: '获取爬取结果失败', data: getErrorMessage(e) })
    }
  }

  @routeConfig({
    method: 'get',
    path: '/pan-crawl/resource/:resourceId',
    summary: '查询爬取结果详情',
    tags: ['网盘爬取']
  })
  @middlewares([jwtMust, permissionMust('share:manage')])
  @responses(ResourceDetailRes)
  async getResource(ctx: Context) {
    try {
      const { resourceId } = ctx.params as any
      const data = await panCrawlService.getResource(resourceId)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取资源详情成功', data })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || ResponseCode.INTERNAL_ERROR, msg: e?.message || '获取资源详情失败', data: null })
    }
  }
}

export { PanCrawlController }
