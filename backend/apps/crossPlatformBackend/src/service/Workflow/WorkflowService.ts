/**
 * Workflow 定义与运行管理服务（2026-10-19 S4）
 * CRUD + 运行列表/详情；执行本体在 RunEngine（职责单一）。
 */
import { Op } from 'sequelize'
import { BusinessError } from '@behind/utils'
import WorkflowDefinition from '@/schema/workflow/WorkflowDefinition'
import WorkflowRun from '@/schema/workflow/WorkflowRun'
import WorkflowRunStep from '@/schema/workflow/WorkflowRunStep'
import { RUN_STATUS } from '@/config/workflowEnums'
import { workflowRunEngine } from './RunEngine'
import { validateGraph } from './graph'
import { randomUUID } from 'node:crypto'
import type { WorkflowEdgeConfig, WorkflowNodeConfig } from '@/schema/workflow/WorkflowDefinition'

export interface DefinitionPayload {
  name: string
  description?: string
  nodes: WorkflowNodeConfig[]
  edges: WorkflowEdgeConfig[]
}

export class WorkflowService {
  async create(payload: DefinitionPayload, _userId: number): Promise<Record<string, any>> {
    validateGraph(payload.nodes, payload.edges)
    const row = await WorkflowDefinition.create({
      name: payload.name,
      description: payload.description || '',
      nodes: payload.nodes,
      edges: payload.edges,
      enabled: true
    } as never)
    return row.get({ plain: true }) as Record<string, any>
  }

  async update(id: number, payload: DefinitionPayload): Promise<Record<string, any>> {
    const row = await WorkflowDefinition.findByPk(id)
    if (!row) throw new BusinessError(`工作流不存在：${id}`)
    validateGraph(payload.nodes, payload.edges)
    await row.update({
      name: payload.name,
      description: payload.description || '',
      nodes: payload.nodes,
      edges: payload.edges
    } as never)
    return row.get({ plain: true }) as Record<string, any>
  }

  async remove(id: number): Promise<void> {
    const row = await WorkflowDefinition.findByPk(id)
    if (!row) throw new BusinessError(`工作流不存在：${id}`)
    // run 保留（靠 definitionSnapshot 冗余可读），仅删定义
    await row.destroy()
  }

  async detail(id: number): Promise<Record<string, any>> {
    const row = await WorkflowDefinition.findByPk(id)
    if (!row) throw new BusinessError(`工作流不存在：${id}`)
    return row.get({ plain: true }) as Record<string, any>
  }

  async list(params: { current: number; size: number; keyword?: string }): Promise<{
    records: Array<Record<string, any>>
    total: number
    current: number
    size: number
  }> {
    const where = params.keyword ? { name: { [Op.like]: `%${params.keyword}%` } } : {}
    const { rows, count } = await WorkflowDefinition.findAndCountAll({
      where,
      order: [['updatedAt', 'DESC']],
      limit: params.size,
      offset: (params.current - 1) * params.size
    })
    const records = rows.map(r => r.get({ plain: true }) as Record<string, any>)
    // 最近一次运行效果（v2 用户诉求：列表直接看到每个工作流跑起来的样子）
    if (records.length) {
      const ids = records.map(r => r.id as number)
      const recent = await WorkflowRun.findAll({
        where: { definitionId: { [Op.in]: ids } },
        order: [['id', 'DESC']],
        limit: ids.length * 10
      })
      const lastByDefinition = new Map<number, any>()
      for (const run of recent) {
        const plain = run.get({ plain: true }) as Record<string, any>
        if (!lastByDefinition.has(plain.definitionId)) {
          lastByDefinition.set(plain.definitionId, {
            runId: plain.id,
            status: plain.status,
            totalDurationMs: plain.totalDurationMs,
            error: plain.error,
            createdAt: plain.createdAt
          })
        }
      }
      for (const r of records) r.lastRun = lastByDefinition.get(r.id as number) ?? null
    }
    return { records, total: count, current: params.current, size: params.size }
  }

  async run(
    definitionId: number,
    input: Record<string, any>,
    userId: number,
    opts?: { source?: 'manual' | 'cron' }
  ): Promise<{ runId: number; skipped?: boolean }> {
    const definition = await WorkflowDefinition.findByPk(definitionId)
    if (!definition) throw new BusinessError(`工作流不存在：${definitionId}`)
    if (!definition.get('enabled')) throw new BusinessError(`工作流已停用：${definitionId}`)
    // 自动触发互斥（v2）：同定义有 running 未结束则跳过本次（手动不受限——并发各自独立 runId）
    if (opts?.source === 'cron') {
      const running = await WorkflowRun.findOne({ where: { definitionId, status: RUN_STATUS.RUNNING } })
      if (running) return { runId: 0, skipped: true }
    }
    const runId = await workflowRunEngine.startRun(definition, input, userId)
    return { runId }
  }

  /**
   * Webhook 触发（v2 扩展）：settings.webhookToken 即凭证（definition 详情不下发明文，仅重置）。
   * 与 cron 同互斥语义；input 取 HTTP body/query 合并。
   */
  async runByWebhook(token: string, input: Record<string, any>): Promise<{ runId: number; skipped?: boolean }> {
    const definition = await WorkflowDefinition.findOne({
      where: { settings: { webhookToken: token }, enabled: 1 }
    })
    if (!definition || (definition.get('settings') as any)?.webhookToken !== token) {
      throw new BusinessError('webhook token 无效')
    }
    return this.run(definition.get('id') as number, input, 0, { source: 'cron' })
  }

  /** 重置 webhook token（列表操作触发）；无 token 则生成 */
  async resetWebhookToken(id: number): Promise<string> {
    const definition = await WorkflowDefinition.findByPk(id)
    if (!definition) throw new BusinessError(`工作流不存在：${id}`)
    const token = randomUUID().replace(/-/g, '')
    const settings = (definition.get('settings') || {}) as Record<string, any>
    await definition.update({ settings: { ...settings, webhookToken: token } } as never)
    return token
  }

  /** 查看 webhook token（未生成过则现场生成，保证幂等可用） */
  async getWebhookToken(id: number): Promise<string> {
    const definition = await WorkflowDefinition.findByPk(id)
    if (!definition) throw new BusinessError(`工作流不存在：${id}`)
    const settings = (definition.get('settings') || {}) as Record<string, any>
    if (settings.webhookToken) return settings.webhookToken
    return this.resetWebhookToken(id)
  }

  async cancel(runId: number): Promise<{ cancelled: boolean }> {
    return { cancelled: await workflowRunEngine.cancel(runId) }
  }

  async runList(params: { current: number; size: number; definitionId?: number; status?: string }): Promise<{
    records: Array<Record<string, any>>
    total: number
    current: number
    size: number
  }> {
    const where: Record<string, unknown> = {}
    if (params.definitionId) where.definitionId = params.definitionId
    if (params.status) where.status = params.status
    const { rows, count } = await WorkflowRun.findAndCountAll({
      where,
      order: [['id', 'DESC']],
      limit: params.size,
      offset: (params.current - 1) * params.size
    })
    const records = rows.map(r => {
      const plain = r.get({ plain: true }) as Record<string, any>
      // 列表行剥掉大 JSON 快照，只留元信息
      const { definitionSnapshot: _drop, ...meta } = plain
      return meta
    })
    return { records, total: count, current: params.current, size: params.size }
  }

  async runDetail(runId: number): Promise<Record<string, any>> {
    const run = await WorkflowRun.findByPk(runId)
    if (!run) throw new BusinessError(`运行不存在：${runId}`)
    const steps = await WorkflowRunStep.findAll({ where: { runId }, order: [['id', 'ASC']] })
    return {
      ...(run.get({ plain: true }) as Record<string, any>),
      steps: steps.map(s => s.get({ plain: true }))
    }
  }
}

export const workflowService = new WorkflowService()
