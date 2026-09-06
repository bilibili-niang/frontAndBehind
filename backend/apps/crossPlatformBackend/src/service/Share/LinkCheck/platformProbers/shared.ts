/**
 * 平台探测器共享小工具（树计数 / 限频 sleep）
 */
import type { FileTreeNode } from '@/schema/share/Share'

export const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms))

/** 树内文件 size 累加（全量时可信） */
export const sumFileSize = (nodes: FileTreeNode[]): number =>
  nodes.reduce((acc, n) => acc + (n.type === 'file' ? (n.size || 0) : sumFileSize(n.children || [])), 0)

/** 树内文件+目录计数 */
export const countEntries = (nodes: FileTreeNode[]): number =>
  nodes.reduce((acc, n) => acc + 1 + countEntries(n.children || []), 0)
