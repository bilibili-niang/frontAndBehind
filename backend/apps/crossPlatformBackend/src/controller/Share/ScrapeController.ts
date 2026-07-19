/**
 * Scrape Controller - TMDB 搜刮接口
 *
 * Story: 4.2-scrape-api-with-rate-limit
 * Tags: ['资源分享-搜刮']
 */

import { body, middlewares, responses, routeConfig, z } from 'koa-swagger-decorator'
import { Context } from 'koa'
import { ctxBody } from '@behind/utils'
import { tmdbService } from '@/service/Share/TmdbService'
import { jwtMust } from '@/middleware'
import { getErrorMessage } from '@/types/controller'

class ScrapeController {
  /** TMDB 搜刮（需登录，60 次/小时限流） */
  @routeConfig({
    method: 'post',
    path: '/share/scrape',
    summary: 'TMDB 影视元数据搜刮',
    tags: ['资源分享-搜刮']
  })
  @middlewares([jwtMust])
  @body(z.object({
    title: z.string().nonempty(),
    year: z.coerce.number().optional()
  }))
  async scrape(ctx: Context) {
    try {
      const userId = (ctx as any).state?.user?.id || (ctx as any).user?.id || 'anonymous'
      const { title, year } = ctx.parsed?.body as any
      const data = await tmdbService.scrape(title, year, userId)
      ctx.body = ctxBody({
        success: true,
        code: 200,
        msg: data ? '搜刮成功' : '未找到匹配资源',
        data
      })
    } catch (e: any) {
      if (e?.message?.includes('配额')) {
        ctx.body = ctxBody({ success: false, code: 429, msg: e.message, data: null })
        return
      }
      ctx.body = ctxBody({ success: false, code: 500, msg: '搜刮失败', data: getErrorMessage(e) })
    }
  }
}

export { ScrapeController }