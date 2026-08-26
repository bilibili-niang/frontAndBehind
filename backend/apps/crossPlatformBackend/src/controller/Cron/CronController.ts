import { body, middlewares, responses, routeConfig } from 'koa-swagger-decorator'
import { Context } from 'koa'
import { ctxBody, ResponseCode } from '@/utils'
import { jwtMust } from '@/middleware'
import { permissionMust } from '@/middleware/permission'
import { getErrorMessage } from '@/types/controller'
import CronService from '@/service/Cron/CronService'
import CronLogService from '@/service/Cron/CronLogService'
import { getJobTypes } from '@/cron/jobs'
import {
  CreateJobReq,
  UpdateJobReq,
  UpdateConfigReq,
  JobListRes,
  JobDetailRes,
  CreateJobRes,
  UpdateJobRes,
  DeleteJobRes,
  StartJobRes,
  StopJobRes,
  ExecuteJobRes,
  JobLogListRes,
  JobStatsRes,
  CronConfigRes,
  JobTypesRes
} from './type'

const cronService = new CronService()
const cronLogService = new CronLogService()

class CronController {
  // ========== 任务管理 ==========

  @routeConfig({
    method: 'get',
    path: '/cron/jobs',
    summary: '获取定时任务列表',
    tags: ['定时任务']
  })
  @middlewares([jwtMust, permissionMust('cron:manage')])
  @responses(JobListRes)
  async listJobs(ctx: Context) {
    try {
      const q = ctx.query as any
      const data = await cronService.list({
        current: Number(q.current || 1),
        size: Number(q.size || 20),
        status: q.status,
        type: q.type,
        keyword: q.keyword
      })
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取任务列表成功', data })
    } catch (e: unknown) {
      ctx.body = ctxBody({ success: false, code: ResponseCode.INTERNAL_ERROR, msg: '获取任务列表失败', data: getErrorMessage(e) })
    }
  }

  @routeConfig({
    method: 'get',
    path: '/cron/jobs/:id',
    summary: '获取定时任务详情',
    tags: ['定时任务']
  })
  @middlewares([jwtMust, permissionMust('cron:manage')])
  @responses(JobDetailRes)
  async getJob(ctx: Context) {
    try {
      const { id } = ctx.params as any
      const data = await cronService.getById(id)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取任务详情成功', data })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || ResponseCode.INTERNAL_ERROR, msg: e?.message || '获取任务详情失败', data: null })
    }
  }

  @routeConfig({
    method: 'post',
    path: '/cron/jobs',
    summary: '创建定时任务',
    tags: ['定时任务']
  })
  @middlewares([jwtMust, permissionMust('cron:manage')])
  @body(CreateJobReq)
  @responses(CreateJobRes)
  async createJob(ctx: Context) {
    try {
      const userId = (ctx as any).state?.user?.id || (ctx as any).user?.id || 'anonymous'
      const data = ctx.parsed?.body as any
      const result = await cronService.create(userId, data)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '创建任务成功', data: result })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || ResponseCode.INTERNAL_ERROR, msg: e?.message || '创建任务失败', data: null })
    }
  }

  @routeConfig({
    method: 'put',
    path: '/cron/jobs/:id',
    summary: '更新定时任务',
    tags: ['定时任务']
  })
  @middlewares([jwtMust, permissionMust('cron:manage')])
  @body(UpdateJobReq)
  @responses(UpdateJobRes)
  async updateJob(ctx: Context) {
    try {
      const { id } = ctx.params as any
      const data = ctx.parsed?.body as any
      const result = await cronService.update(id, data)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '更新任务成功', data: result })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || ResponseCode.INTERNAL_ERROR, msg: e?.message || '更新任务失败', data: null })
    }
  }

  @routeConfig({
    method: 'delete',
    path: '/cron/jobs/:id',
    summary: '删除定时任务',
    tags: ['定时任务']
  })
  @middlewares([jwtMust, permissionMust('cron:manage')])
  @responses(DeleteJobRes)
  async deleteJob(ctx: Context) {
    try {
      const { id } = ctx.params as any
      await cronService.remove(id)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '删除任务成功', data: null })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || ResponseCode.INTERNAL_ERROR, msg: e?.message || '删除任务失败', data: null })
    }
  }

  @routeConfig({
    method: 'post',
    path: '/cron/jobs/:id/start',
    summary: '启动定时任务',
    tags: ['定时任务']
  })
  @middlewares([jwtMust, permissionMust('cron:manage')])
  @responses(StartJobRes)
  async startJob(ctx: Context) {
    try {
      const { id } = ctx.params as any
      const result = await cronService.start(id)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '任务已启动', data: result })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || ResponseCode.INTERNAL_ERROR, msg: e?.message || '启动任务失败', data: null })
    }
  }

  @routeConfig({
    method: 'post',
    path: '/cron/jobs/:id/stop',
    summary: '停止定时任务',
    tags: ['定时任务']
  })
  @middlewares([jwtMust, permissionMust('cron:manage')])
  @responses(StopJobRes)
  async stopJob(ctx: Context) {
    try {
      const { id } = ctx.params as any
      const result = await cronService.stop(id)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '任务已停止', data: result })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || ResponseCode.INTERNAL_ERROR, msg: e?.message || '停止任务失败', data: null })
    }
  }

  @routeConfig({
    method: 'post',
    path: '/cron/jobs/:id/execute',
    summary: '立即执行定时任务',
    tags: ['定时任务']
  })
  @middlewares([jwtMust, permissionMust('cron:manage')])
  @responses(ExecuteJobRes)
  async executeJob(ctx: Context) {
    try {
      const { id } = ctx.params as any
      const result = await cronService.execute(id)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '任务已触发执行', data: result })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || ResponseCode.INTERNAL_ERROR, msg: e?.message || '执行任务失败', data: null })
    }
  }

  // ========== 日志接口 ==========

  @routeConfig({
    method: 'get',
    path: '/cron/jobs/:id/logs',
    summary: '获取任务执行日志',
    tags: ['定时任务']
  })
  @middlewares([jwtMust, permissionMust('cron:manage')])
  @responses(JobLogListRes)
  async getJobLogs(ctx: Context) {
    try {
      const { id } = ctx.params as any
      const q = ctx.query as any
      const data = await cronLogService.list({
        jobId: id,
        current: Number(q.current || 1),
        size: Number(q.size || 20),
        status: q.status
      })
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取执行日志成功', data })
    } catch (e: unknown) {
      ctx.body = ctxBody({ success: false, code: ResponseCode.INTERNAL_ERROR, msg: '获取执行日志失败', data: getErrorMessage(e) })
    }
  }

  // ========== 统计接口 ==========

  @routeConfig({
    method: 'get',
    path: '/cron/jobs/:id/stats',
    summary: '获取任务执行统计',
    tags: ['定时任务']
  })
  @middlewares([jwtMust, permissionMust('cron:manage')])
  @responses(JobStatsRes)
  async getJobStats(ctx: Context) {
    try {
      const { id } = ctx.params as any
      const q = ctx.query as any
      const data = await cronLogService.getStats(id, {
        startDate: q.startDate,
        endDate: q.endDate
      })
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取执行统计成功', data })
    } catch (e: unknown) {
      ctx.body = ctxBody({ success: false, code: ResponseCode.INTERNAL_ERROR, msg: '获取执行统计失败', data: getErrorMessage(e) })
    }
  }

  // ========== 系统配置接口 ==========

  @routeConfig({
    method: 'get',
    path: '/cron/config',
    summary: '获取定时任务系统配置',
    tags: ['定时任务']
  })
  @middlewares([jwtMust, permissionMust('cron:manage')])
  @responses(CronConfigRes)
  async getConfig(ctx: Context) {
    try {
      const data = await cronService.getSystemConfig()
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取系统配置成功', data })
    } catch (e: unknown) {
      ctx.body = ctxBody({ success: false, code: ResponseCode.INTERNAL_ERROR, msg: '获取系统配置失败', data: getErrorMessage(e) })
    }
  }

  @routeConfig({
    method: 'put',
    path: '/cron/config',
    summary: '更新定时任务系统配置',
    tags: ['定时任务']
  })
  @middlewares([jwtMust, permissionMust('cron:manage')])
  @body(UpdateConfigReq)
  @responses(CronConfigRes)
  async updateConfig(ctx: Context) {
    try {
      const data = ctx.parsed?.body as any
      const result = await cronService.updateSystemConfig(data)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '更新系统配置成功', data: result })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || ResponseCode.INTERNAL_ERROR, msg: e?.message || '更新系统配置失败', data: null })
    }
  }

  // ========== 任务类型接口 ==========

  @routeConfig({
    method: 'get',
    path: '/cron/job-types',
    summary: '获取任务类型列表（含配置表单 Schema）',
    tags: ['定时任务']
  })
  @middlewares([jwtMust, permissionMust('cron:manage')])
  @responses(JobTypesRes)
  async getJobTypes(ctx: Context) {
    try {
      const data = getJobTypes()
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取任务类型成功', data })
    } catch (e: unknown) {
      ctx.body = ctxBody({ success: false, code: ResponseCode.INTERNAL_ERROR, msg: '获取任务类型失败', data: getErrorMessage(e) })
    }
  }
}

export { CronController }
