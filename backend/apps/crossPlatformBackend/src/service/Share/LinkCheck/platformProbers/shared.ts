/**
 * 平台探测器共享小工具（限频 sleep / 树计数 / 结果工厂 / 通用探测上下文）
 */
import type { FileTreeNode } from '@/schema/share/Share'
import type { ProberProbeResult } from './types'

export const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms))

/** 探测结果工厂：统一填充非判定字段（title/fileCount/tree/totalSize/truncated/elapsedMs） */
export const makeProbeResult = (
  startedAt: number,
  linkStatus: ProberProbeResult['linkStatus'],
  reason: string,
  extras: Partial<Pick<ProberProbeResult, 'title' | 'fileCount' | 'tree' | 'totalSize' | 'truncated' | 'httpStatus' | 'finalUrl' | 'htmlLength'>> = {}
): ProberProbeResult => ({
  linkStatus,
  reason,
  title: null,
  fileCount: null,
  tree: null,
  totalSize: null,
  truncated: false,
  elapsedMs: Date.now() - startedAt,
  ...extras
})

/** 通用探测上下文（预算/限频/树上限/截断标记），夸克与阿里共用 */
export interface BaseProbeContext {
  fetchFn: typeof fetch
  deadline: number
  intervalMs: number
  pageSize: number
  maxDepth: number
  maxEntries: number
  entryCount: number
  truncated: boolean
}

/** 树内文件 size 累加（全量时可信） */
export const sumFileSize = (nodes: FileTreeNode[]): number =>
  nodes.reduce((acc, n) => acc + (n.type === 'file' ? (n.size || 0) : sumFileSize(n.children || [])), 0)

/** 树内文件+目录计数 */
export const countEntries = (nodes: FileTreeNode[]): number =>
  nodes.reduce((acc, n) => acc + 1 + countEntries(n.children || []), 0)
