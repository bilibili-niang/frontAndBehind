import { Context } from 'koa'
import { body, middlewares, ParsedArgs, responses, routeConfig } from 'koa-swagger-decorator'
import { ctxBody, getCurrentUserId, ResponseCode } from '@/utils'
import {
  resumeCreateReq,
  resumeDeleteRes,
  resumeDetailRes,
  resumeListRes,
  resumeShareToggleReq,
  resumeShareToggleRes,
  resumeUpdateReq,
  resumeUpdateRes
} from './type'
import { jwtMust } from '@/middleware'
import { error as logError } from '@/config/log4j'

import { headerParams, paginationQuery } from '@/controller/common'
import { resumeService, type UpdateResumeData } from '@/service/ResumeService'
import { KoaContextWithUser } from '@/types'

/** 分页参数规范化 (§17.4): 非法值回退默认, 超限截断; size 上限 100 防恶意大分页 */
const normalizePage = (value: unknown, fallback: number, max: number) => {
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed < 1) return fallback
  return Math.min(Math.floor(parsed), max)
}

/**
 * 简历控制器
 * 只负责：接收请求、调用 Service、返回响应
 */
class ResumeController {
  /**
   * 创建简历
   */
  @routeConfig({
    method: 'post',
    path: '/resume/create',
    summary: '创建简历',
    tags: ['简历'],
    request: {
      headers: headerParams(),
    }
  })
  @body(resumeCreateReq)
  @middlewares([jwtMust])
  async createResume(ctx: Context, args: ParsedArgs<{ data?: object; img?: string; title?: string }>) {
    try {
      const userId = getCurrentUserId(ctx)
      if (!userId) {
        ctx.body = ctxBody({ success: false, code: ResponseCode.UNAUTHORIZED, msg: '未登录或凭证无效', data: null })
        return
      }

      // 归属只取 JWT, 请求体白名单 (data/img/title): 防越权写入与字段注入 (2026-11-12)
      const res = await resumeService.create({
        userId,
        data: args.body?.data,
        img: args.body?.img,
        title: args.body?.title
      })

      ctx.body = ctxBody({
        success: true,
        code: ResponseCode.OK,
        msg: '创建成功',
        data: res
      })
    } catch (e: unknown) {
      const error = e as { message?: string }
      logError('[Resume] 创建简历失败:', error?.message || String(e))
      ctx.body = ctxBody({
        success: false,
        code: ResponseCode.INTERNAL_ERROR,
        msg: '创建失败',
        data: null
      })
    }
  }

  /**
   * 获取用户简历列表
   */
  @routeConfig({
    method: 'get',
    path: '/resume/list',
    summary: '获取用户简历列表',
    tags: ['简历'],
    request: {
      headers: headerParams(),
      query: paginationQuery()
    }
  })
  @middlewares([jwtMust])
  @responses(resumeListRes)
  async getResumeList(ctx: Context) {
    try {
      const userId = getCurrentUserId(ctx)
      if (!userId) {
        ctx.body = ctxBody({ success: false, code: ResponseCode.UNAUTHORIZED, msg: '未登录或凭证无效', data: null })
        return
      }

      const { size, page, current } = (ctx as KoaContextWithUser).parsed?.query || { size: 20, page: 1 }
      const pageNum = normalizePage(current || page || 1, 1, 100000)
      const sizeNum = normalizePage(size, 20, 100)

      const result = await resumeService.getResumeList(userId, pageNum, sizeNum)

      ctx.body = ctxBody({
        success: true,
        code: ResponseCode.OK,
        msg: '获取简历列表成功',
        data: result
      })
    } catch (e: unknown) {
      const error = e as { message?: string }
      logError('[Resume] 获取简历列表失败:', error?.message || String(e))
      ctx.body = ctxBody({
        success: false,
        code: ResponseCode.INTERNAL_ERROR,
        msg: '获取简历列表失败',
        data: null
      })
    }
  }

  /**
   * 获取简历详情
   */
  @routeConfig({
    method: 'get',
    path: '/resume/detail/:id',
    summary: '获取简历详情',
    tags: ['简历'],
    request: {
      headers: headerParams()
    }
  })
  @middlewares([jwtMust])
  @responses(resumeDetailRes)
  async getResumeDetail(ctx: Context) {
    try {
      const id = ctx.params.id
      if (!id) {
        ctx.body = ctxBody({
          success: false,
          code: ResponseCode.BAD_REQUEST,
          msg: '缺少简历ID参数',
          data: null
        })
        return
      }

      const userId = (ctx as KoaContextWithUser).decode?.id
      if (!userId) {
        ctx.body = ctxBody({
          success: false,
          code: ResponseCode.UNAUTHORIZED,
          msg: '未登录或凭证无效',
          data: null
        })
        return
      }

      const resume = await resumeService.getResumeDetail(id.toString(), userId)

      if (!resume) {
        ctx.body = ctxBody({
          success: false,
          code: ResponseCode.NOT_FOUND,
          msg: '简历不存在或无权访问',
          data: null
        })
        return
      }

      ctx.body = ctxBody({
        success: true,
        code: ResponseCode.OK,
        msg: '获取简历详情成功',
        data: resume
      })
    } catch (e: unknown) {
      const error = e as { message?: string }
      logError('[Resume] 获取简历详情失败:', error?.message || String(e))
      ctx.body = ctxBody({
        success: false,
        code: ResponseCode.INTERNAL_ERROR,
        msg: '获取简历详情失败',
        data: null
      })
    }
  }

  /**
   * 更新简历
   */
  @routeConfig({
    method: 'put',
    path: '/resume/update/:id',
    summary: '更新简历',
    tags: ['简历'],
    request: {
      headers: headerParams()
    }
  })
  @body(resumeUpdateReq)
  @middlewares([jwtMust])
  @responses(resumeUpdateRes)
  async updateResume(ctx: Context, args: ParsedArgs<UpdateResumeData>) {
    try {
      const id = ctx.params.id
      if (!id) {
        ctx.body = ctxBody({
          success: false,
          code: ResponseCode.BAD_REQUEST,
          msg: '缺少简历ID参数',
          data: null
        })
        return
      }

      const userId = (ctx as KoaContextWithUser).decode?.id
      if (!userId) {
        ctx.body = ctxBody({
          success: false,
          code: ResponseCode.UNAUTHORIZED,
          msg: '未登录或凭证无效',
          data: null
        })
        return
      }

      const resume = await resumeService.update(id.toString(), userId, args.body)

      if (!resume) {
        ctx.body = ctxBody({
          success: false,
          code: ResponseCode.NOT_FOUND,
          msg: '简历不存在或无权更新',
          data: null
        })
        return
      }

      ctx.body = ctxBody({
        success: true,
        code: ResponseCode.OK,
        msg: '更新简历成功',
        data: resume
      })
    } catch (e: unknown) {
      const error = e as { message?: string }
      logError('[Resume] 更新简历失败:', error?.message || String(e))
      ctx.body = ctxBody({
        success: false,
        code: ResponseCode.INTERNAL_ERROR,
        msg: '更新简历失败',
        data: null
      })
    }
  }

  /**
   * 删除简历
   */
  @routeConfig({
    method: 'delete',
    path: '/resume/delete/:id',
    summary: '删除简历',
    tags: ['简历'],
    request: {
      headers: headerParams()
    }
  })
  @middlewares([jwtMust])
  @responses(resumeDeleteRes)
  async deleteResume(ctx: Context) {
    try {
      const id = ctx.params.id

      if (!id) {
        ctx.body = ctxBody({
          success: false,
          code: ResponseCode.BAD_REQUEST,
          msg: '缺少简历ID参数',
          data: null
        })
        return
      }

      const userId = (ctx as KoaContextWithUser).decode?.id
      if (!userId) {
        ctx.body = ctxBody({
          success: false,
          code: ResponseCode.UNAUTHORIZED,
          msg: '未登录或凭证无效',
          data: null
        })
        return
      }

      const result = await resumeService.deleteResume(id.toString(), userId)

      if (result === 0) {
        ctx.body = ctxBody({
          success: false,
          code: ResponseCode.NOT_FOUND,
          msg: '简历不存在或无权删除',
          data: null
        })
        return
      }

      ctx.body = ctxBody({
        success: true,
        code: ResponseCode.OK,
        msg: '删除简历成功',
        data: null
      })
    } catch (e: unknown) {
      const error = e as { message?: string }
      logError('[Resume] 删除简历失败:', error?.message || String(e))
      ctx.body = ctxBody({
        success: false,
        code: ResponseCode.INTERNAL_ERROR,
        msg: '删除简历失败',
        data: null
      })
    }
  }

  /**
   * 切换公开分享状态（2026-11-12 扩展①公开分享）
   * body 仅收 { isPublic: 0|1 }，归属一律取 JWT
   */
  @routeConfig({
    method: 'patch',
    path: '/resume/share-toggle/:id',
    summary: '切换简历公开分享状态',
    tags: ['简历'],
    request: {
      headers: headerParams()
    }
  })
  @body(resumeShareToggleReq)
  @middlewares([jwtMust])
  @responses(resumeShareToggleRes)
  async shareToggle(ctx: Context, args: ParsedArgs<{ isPublic: 0 | 1 }>) {
    try {
      const id = ctx.params.id
      if (!id) {
        ctx.body = ctxBody({
          success: false,
          code: ResponseCode.BAD_REQUEST,
          msg: '缺少简历ID参数',
          data: null
        })
        return
      }

      const userId = (ctx as KoaContextWithUser).decode?.id
      if (!userId) {
        ctx.body = ctxBody({
          success: false,
          code: ResponseCode.UNAUTHORIZED,
          msg: '未登录或凭证无效',
          data: null
        })
        return
      }

      const isPublic = args.body?.isPublic
      if (isPublic !== 0 && isPublic !== 1) {
        ctx.body = ctxBody({
          success: false,
          code: ResponseCode.BAD_REQUEST,
          msg: 'isPublic 仅接受 0 或 1',
          data: null
        })
        return
      }

      const count = await resumeService.togglePublic(id.toString(), userId, isPublic)
      if (count === 0) {
        ctx.body = ctxBody({
          success: false,
          code: ResponseCode.NOT_FOUND,
          msg: '简历不存在或无权操作',
          data: null
        })
        return
      }

      ctx.body = ctxBody({
        success: true,
        code: ResponseCode.OK,
        msg: isPublic === 1 ? '已开启公开分享' : '已关闭公开分享',
        data: { isPublic }
      })
    } catch (e: unknown) {
      const error = e as { message?: string }
      logError('[Resume] 切换公开状态失败:', error?.message || String(e))
      ctx.body = ctxBody({
        success: false,
        code: ResponseCode.INTERNAL_ERROR,
        msg: '切换公开状态失败',
        data: null
      })
    }
  }
}

export { ResumeController }
