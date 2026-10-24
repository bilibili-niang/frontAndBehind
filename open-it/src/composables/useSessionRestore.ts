/**
 * 会话恢复（产品需求 §3.1 旅程 C，v1.5）：重启后还原上次打开的标签
 *
 * 快照 = 路径序列 + 活动标签路径，存 SQLite settings KV（session.tabs）；
 * tabs 状态变化防抖 500ms 落库。恢复时逐个走 openFilePath（失败标签
 * 自然落到错误态标签，E-03 断链语义由打开链路承接）。
 */

import { getSetting, setSetting } from '@/services/bridge'
import { useTabsStore } from '@/stores/tabs'
import { openFilePath } from './useFileOpen'

const SESSION_KEY = 'session.tabs'

export interface SessionSnapshot {
  paths: string[]
  activePath: string | null
}

export async function saveSession(): Promise<void> {
  const tabs = useTabsStore()
  if (tabs.tabs.length === 0) {
    await setSetting(SESSION_KEY, JSON.stringify({ paths: [], activePath: null }))
    return
  }
  const activePath = tabs.activeTab?.path ?? null
  const snap: SessionSnapshot = { paths: tabs.tabs.map((t) => t.path), activePath }
  await setSetting(SESSION_KEY, JSON.stringify(snap))
}

/** 读快照并恢复；快照缺失/为空 = 无会话，静默返回（非错误） */
export async function restoreSession(): Promise<void> {
  const raw = await getSetting(SESSION_KEY)
  if (!raw) return
  let snap: SessionSnapshot
  try {
    snap = JSON.parse(raw) as SessionSnapshot
  } catch {
    return // 快照损坏 = 整体无效，不恢复（契约切换不做格式兜底）
  }
  if (!Array.isArray(snap.paths) || snap.paths.length === 0) return

  const tabs = useTabsStore()
  for (const path of snap.paths) {
    await openFilePath(path)
  }
  if (snap.activePath) {
    const target = tabs.tabs.find((t) => t.path === snap.activePath)
    if (target) tabs.activate(target.id)
  }
}
