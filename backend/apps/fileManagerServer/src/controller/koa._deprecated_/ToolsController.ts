import { routeConfig, responses, body, z } from 'koa-swagger-decorator'
import { Context } from 'koa'
import { toolsService } from '../../services/toolsService'
import type { PageRequest } from '../../types/pagination'

function parsePageRequest(query: any): PageRequest {
  return {
    current: query.current ? parseInt(String(query.current), 10) : undefined,
    size: query.size ? parseInt(String(query.size), 10) : undefined,
    descs: query.descs ? String(query.descs) : undefined,
    ascs: query.ascs ? String(query.ascs) : undefined,
    keyword: query.keyword ? String(query.keyword) : undefined,
  }
}

const OkRes = z.object({
  success: z.boolean(),
  data: z.any().optional(),
  message: z.string().optional()
})

/**
 * 工具域控制器
 * 涵盖：计算器历史、二维码配置/历史、倒计时、回收站配置、排除规则
 * 分层规范：Controller → Service → Repository
 */
class ToolsController {
  /** ========== Calculator History 计算器历史 ========== */

  @routeConfig({ method: 'get', path: '/config/calculator-history', summary: '获取计算器历史', tags: ['config'] })
  @responses(OkRes)
  async getCalculatorHistory(ctx: Context) {
    const req = parsePageRequest(ctx.query as any)
    const data = await toolsService.getCalculatorHistory(req)
    ctx.body = { success: true, data }
  }

  @routeConfig({ method: 'post', path: '/config/calculator-history', summary: '新增计算器历史', tags: ['config'] })
  @body(z.object({ expression: z.string(), result: z.string() }))
  @responses(OkRes)
  async addCalculatorHistory(ctx: Context, args: any) {
    const payload = args.body || {}
    await toolsService.addCalculatorHistory(payload.expression, String(payload.result))
    ctx.body = { success: true, message: 'Calculator history added' }
  }

  @routeConfig({ method: 'delete', path: '/config/calculator-history', summary: '清空计算器历史', tags: ['config'] })
  @responses(OkRes)
  async clearCalculatorHistory(ctx: Context) {
    await toolsService.clearCalculatorHistory()
    ctx.body = { success: true, message: 'Calculator history cleared' }
  }

  @routeConfig({
    method: 'delete',
    path: '/config/calculator-history/:id',
    summary: '删除单条计算器历史',
    tags: ['config']
  })
  @responses(OkRes)
  async deleteCalculatorHistoryItem(ctx: Context) {
    const id = Number((ctx.params as any)?.id) || 0
    await toolsService.deleteCalculatorHistory(id)
    ctx.body = { success: true, message: 'Calculator history item deleted' }
  }

  /** ========== Qrcode Config 二维码配置 ========== */

  @routeConfig({ method: 'get', path: '/config/qrcode-config', summary: '获取二维码配置', tags: ['config'] })
  @responses(OkRes)
  async getQrcodeConfig(ctx: Context) {
    const data = await toolsService.getQrcodeConfig()
    ctx.body = { success: true, data }
  }

  @routeConfig({ method: 'post', path: '/config/qrcode-config', summary: '保存二维码配置', tags: ['config'] })
  @body(z.object({
    base_url: z.string().optional(),
    time_api_url: z.string().optional(),
    append_time: z.boolean().optional(),
    qr_size: z.number().optional(),
    error_correction_level: z.string().optional()
  }))
  @responses(OkRes)
  async saveQrcodeConfig(ctx: Context, args: any) {
    await toolsService.saveQrcodeConfig(args.body || {})
    ctx.body = { success: true, message: 'Qrcode config saved' }
  }

  /** ========== Qrcode History 二维码历史 ========== */

  @routeConfig({ method: 'get', path: '/config/qrcode-history', summary: '获取二维码历史', tags: ['config'] })
  @responses(OkRes)
  async getQrcodeHistory(ctx: Context) {
    const req = parsePageRequest(ctx.query as any)
    const data = await toolsService.getQrcodeHistory(req)
    ctx.body = { success: true, data }
  }

  @routeConfig({ method: 'post', path: '/config/qrcode-history', summary: '新增二维码历史', tags: ['config'] })
  @body(z.object({
    base_url: z.string(),
    time_api_url: z.string().optional(),
    generated_url: z.string(),
    append_time: z.boolean().optional(),
    qr_size: z.number().optional(),
    error_correction_level: z.string().optional()
  }))
  @responses(OkRes)
  async addQrcodeHistory(ctx: Context, args: any) {
    const payload = args.body || {}
    const id = await toolsService.addQrcodeHistory(payload)
    ctx.body = { success: true, data: { id }, message: 'Qrcode history added' }
  }

  @routeConfig({ method: 'delete', path: '/config/qrcode-history', summary: '清空二维码历史', tags: ['config'] })
  @responses(OkRes)
  async clearQrcodeHistory(ctx: Context) {
    await toolsService.clearQrcodeHistory()
    ctx.body = { success: true, message: 'Qrcode history cleared' }
  }

  @routeConfig({
    method: 'delete',
    path: '/config/qrcode-history/:id',
    summary: '删除单条二维码历史',
    tags: ['config']
  })
  @responses(OkRes)
  async deleteQrcodeHistoryItem(ctx: Context) {
    const id = Number((ctx.params as any)?.id) || 0
    await toolsService.deleteQrcodeHistory(id)
    ctx.body = { success: true, message: 'Qrcode history item deleted' }
  }

  /** ========== Countdowns 倒计时 ========== */

  @routeConfig({ method: 'get', path: '/config/countdowns', summary: '获取倒计时列表', tags: ['config'] })
  @responses(OkRes)
  async getCountdowns(ctx: Context) {
    const data = await toolsService.getCountdowns()
    ctx.body = { success: true, data }
  }

  @routeConfig({ method: 'post', path: '/config/countdowns', summary: '新增倒计时', tags: ['config'] })
  @body(z.object({
    title: z.string(),
    date: z.string().optional(),
    time: z.string().optional(),
    repeat: z.string().optional()
  }))
  @responses(OkRes)
  async addCountdown(ctx: Context, args: any) {
    const payload = args.body || {}
    const id = await toolsService.addCountdown(payload)
    ctx.body = { success: true, data: { id }, message: 'Countdown added' }
  }

  @routeConfig({ method: 'put', path: '/config/countdowns/:id', summary: '更新倒计时', tags: ['config'] })
  @body(z.object({
    title: z.string().optional(),
    date: z.string().optional().nullable(),
    time: z.string().optional().nullable(),
    repeat: z.string().optional()
  }))
  @responses(OkRes)
  async updateCountdown(ctx: Context, args: any) {
    const id = Number((ctx.params as any)?.id) || 0
    await toolsService.updateCountdown(id, args.body || {})
    ctx.body = { success: true, message: 'Countdown updated' }
  }

  @routeConfig({ method: 'delete', path: '/config/countdowns/:id', summary: '删除倒计时', tags: ['config'] })
  @responses(OkRes)
  async deleteCountdown(ctx: Context) {
    const id = Number((ctx.params as any)?.id) || 0
    await toolsService.deleteCountdown(id)
    ctx.body = { success: true, message: 'Countdown deleted' }
  }

  /** ========== Recycle Bin Config 回收站配置 ========== */

  @routeConfig({ method: 'get', path: '/config/recycle-bin', summary: '获取回收站目录配置', tags: ['config'] })
  @responses(OkRes)
  async getRecycleBinConfig(ctx: Context) {
    const data = await toolsService.getRecycleBinConfig()
    ctx.body = { success: true, data }
  }

  @routeConfig({ method: 'post', path: '/config/recycle-bin', summary: '保存回收站目录配置', tags: ['config'] })
  @body(z.object({ path: z.string() }))
  @responses(OkRes)
  async saveRecycleBinConfig(ctx: Context, args: any) {
    const { path: recyclePath } = args.body || {}
    if (typeof recyclePath !== 'string') {
      ctx.status = 400
      ctx.body = { error: 'path is required and must be a string' }
      return
    }
    await toolsService.saveRecycleBinConfig({ path: recyclePath })
    ctx.body = { success: true, message: 'Recycle bin config saved' }
  }

  /** ========== Exclude Rules 排除规则 ========== */

  @routeConfig({ method: 'get', path: '/config/exclude-rules', summary: '获取排除规则', tags: ['config'] })
  @responses(OkRes)
  async getExcludeRules(ctx: Context) {
    const data = await toolsService.getExcludeRules()
    ctx.body = { success: true, data }
  }

  @routeConfig({ method: 'post', path: '/config/exclude-rules', summary: '新增排除规则', tags: ['config'] })
  @body(z.object({
    rule_type: z.string(),
    pattern: z.string(),
    description: z.string().optional(),
    is_regex: z.boolean().optional(),
    priority: z.number().optional()
  }))
  @responses(OkRes)
  async addExcludeRule(ctx: Context, args: any) {
    const id = await toolsService.addExcludeRule(args.body || {})
    ctx.body = { success: true, data: { id }, message: 'Rule added successfully' }
  }

  @routeConfig({ method: 'put', path: '/config/exclude-rules/:id', summary: '更新排除规则', tags: ['config'] })
  @body(z.object({
    rule_type: z.string().optional(),
    pattern: z.string().optional(),
    description: z.string().optional(),
    is_regex: z.boolean().optional(),
    is_enabled: z.boolean().optional(),
    priority: z.number().optional()
  }))
  @responses(OkRes)
  async updateExcludeRule(ctx: Context, args: any) {
    const id = Number((ctx.params as any)?.id) || 0
    const updates = args.body || {}
    if (updates.is_regex && updates.pattern) {
      try {
        new RegExp(updates.pattern)
      } catch {
        ctx.status = 400
        ctx.body = { success: false, error: 'Invalid regex pattern' }
        return
      }
    }
    await toolsService.updateExcludeRule(id, updates)
    ctx.body = { success: true, message: 'Rule updated successfully' }
  }

  @routeConfig({ method: 'delete', path: '/config/exclude-rules/:id', summary: '删除排除规则', tags: ['config'] })
  @responses(OkRes)
  async deleteExcludeRule(ctx: Context) {
    const id = Number((ctx.params as any)?.id) || 0
    await toolsService.deleteExcludeRule(id)
    ctx.body = { success: true, message: 'Rule deleted successfully' }
  }

  @routeConfig({ method: 'post', path: '/config/exclude-rules/test', summary: '测试排除规则', tags: ['config'] })
  @body(z.object({ pattern: z.string(), is_regex: z.boolean(), testPath: z.string() }))
  @responses(OkRes)
  async testExcludeRule(ctx: Context, args: any) {
    const { pattern, is_regex, testPath } = args.body || {}
    if (!pattern || !testPath) {
      ctx.status = 400
      ctx.body = { success: false, error: 'pattern and testPath are required' }
      return
    }
    let matches = false
    if (is_regex) {
      try {
        const regex = new RegExp(pattern, 'i')
        matches = regex.test(testPath)
      } catch {
        ctx.status = 400
        ctx.body = { success: false, error: 'Invalid regex pattern' }
        return
      }
    } else {
      matches = testPath.toLowerCase().includes(pattern.toLowerCase())
    }
    ctx.body = { success: true, data: { matches } }
  }
}

export { ToolsController }
