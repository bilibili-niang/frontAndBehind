/**
 * 阶段 3 查询通道：issues/graph/file（消费 AnalyzeManager 内存态的最近分析结果）。
 * 全部经白名单注册；入参 zod 校验；file:read 有项目边界 + realpath 断言（F4 §4.3）。
 */
import { readFileSync, realpathSync } from 'node:fs'
import * as path from 'node:path'
import { ipcMain } from 'electron'
import { z } from 'zod'
import type { AnalyzeManager } from './analyzer'

const ISSUE_TYPES = ['unreferenced-file', 'unreferenced-export'] as const

const IssuesQuerySchema = z.object({
  type: z.enum(ISSUE_TYPES),
  level: z.enum(['confirmed', 'suspect']).optional(),
  keyword: z.string().optional(),
  page: z.number().int().min(1).default(1),
  size: z.number().int().min(1).max(100).default(20),
})

const FileReadSchema = z.object({
  projectRoot: z.string().min(1),
  filePath: z.string().min(1),
})

/** 文件级图聚合投影（C1 §6：kind 合并 + 权重映射） */
function buildFileGraph(
  files: Record<string, { reachability: string }>,
  edges: { from: string; to: string; kind: string }[],
) {
  const fileOf = (id: string) => (id.includes('#') ? id.split('#')[0] : id)
  const nodes = Object.keys(files).map((p) => {
    const name = p.split('/').pop() ?? p
    const dir = p.includes('/') ? p.split('/').slice(0, -1).join('/') : '(root)'
    return { id: p, label: name, dir, reachability: files[p]?.reachability ?? 'reachable' }
  })
  const weight = new Map<string, number>()
  for (const edge of edges) {
    const from = fileOf(edge.from)
    const to = fileOf(edge.to)
    if (from === to) continue
    const key = `${from}\u0000${to}`
    weight.set(key, (weight.get(key) ?? 0) + 1)
  }
  const graphEdges = [...weight.entries()].map(([key, w]) => {
    const [source, target] = key.split('\u0000')
    return { source, target, weight: w }
  })
  return { nodes, edges: graphEdges }
}

export function registerQueryIpc(deps: {
  getAnalyzer: () => AnalyzeManager & { lastResult: unknown; lastProjectRoot: string | null }
  getProjectRoot: () => string | null
}): void {
  const requireResult = () => {
    const result = deps.getAnalyzer().lastResult as {
      index: { version: string; files: Record<string, { reachability: string }>; symbols: Record<string, unknown>; edges: { from: string; to: string; kind: string }[] }
      issues: { id: string; kind: string; level: string; reason: string; name: string; filePath: string; position?: { line: number; character: number }; refCount: number; dynamicRefCount: number; dynamicRefs: unknown[] }[]
    } | null
    if (!result) throw new Error('no analysis result')
    return result
  }

  // ---------- issues:summary（D1 卡片） ----------
  ipcMain.handle('issues:summary', () => {
    const result = requireResult()
    const categories = ISSUE_TYPES.map((type) => {
      const list = result.issues.filter((i) => i.kind === type)
      return {
        type,
        total: list.length,
        confirmed: list.filter((i) => i.level === 'confirmed').length,
        suspect: list.filter((i) => i.level === 'suspect').length,
        enabled: true,
      }
    })
    return { indexVersion: result.index.version, stale: false, categories }
  })

  // ---------- issues:query（D2 明细分页，B3 §6/D2 §6） ----------
  ipcMain.handle('issues:query', (_e, raw: unknown) => {
    const req = IssuesQuerySchema.parse(raw)
    const result = requireResult()
    let list = result.issues.filter((i) => i.kind === req.type)
    if (req.level) list = list.filter((i) => i.level === req.level)
    if (req.keyword) {
      const kw = req.keyword.toLowerCase()
      list = list.filter((i) => i.name.toLowerCase().includes(kw) || i.filePath.toLowerCase().includes(kw))
    }
    const total = list.length
    const start = (req.page - 1) * req.size
    const dirs = [...new Set(list.map((i) => i.filePath.split('/')[0]))]
    return {
      records: list.slice(start, start + req.size),
      total,
      page: req.page,
      size: req.size,
      dirOptions: dirs,
    }
  })

  // ---------- graph:query（C1 文件级图，kind 合并 + 权重） ----------
  ipcMain.handle('graph:query', () => {
    const result = requireResult()
    return buildFileGraph(result.index.files, result.index.edges)
  })

  // ---------- file:read（D3；F4 白名单 + realpath 越界断言） ----------
  ipcMain.handle('file:read', async (_e, raw: unknown) => {
    const req = FileReadSchema.parse(raw)
    const projectRoot = deps.getProjectRoot() ?? req.projectRoot
    const rootReal = realpathSync(projectRoot)
    const resolved = path.resolve(projectRoot, req.filePath)
    const targetReal = realpathSync(resolved)
    if (!targetReal.startsWith(rootReal)) throw new Error('path outside project')
    const content = readFileSync(targetReal, 'utf8')
    return { content, lines: content.split('\n').length }
  })

  // ---------- refs:query（B2 §6；D3 引用位置列表） ----------
  ipcMain.handle('refs:query', (_e, raw: { targetId?: string } = {}) => {
    const result = requireResult()
    const target = raw.targetId
    if (!target) return { records: [] }
    const fileOf = (id: string) => (id.includes('#') ? id.split('#')[0] : id)
    const records = result.index.edges
      .filter((e) => e.to === target)
      .map((e) => ({ from: e.from, to: e.to, kind: e.kind, fromFile: fileOf(e.from) }))
    return { records }
  })
}
