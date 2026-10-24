import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useHistoryStore } from '@/stores/history'
import type { HistoryEntryRow } from '@open-it/types'

/** bridge mock：内存模拟 rusqlite 行为（upsert/pin/missing 语义与 openit-core history.rs 同构） */
const db = vi.hoisted(() => {
  const rows = new Map<string, HistoryEntryRow>()
  return {
    rows,
    reset(): void {
      rows.clear()
    },
    touch(path: string, name: string, size: number): void {
      const now = Date.now()
      const existing = rows.get(path)
      if (existing) {
        existing.lastOpenedAt = now
        existing.openCount += 1
        existing.size = size
        existing.missing = false
      } else {
        rows.set(path, {
          path,
          name,
          size,
          lastOpenedAt: now,
          openCount: 1,
          pinned: false,
          missing: false,
        })
      }
    },
    list(): HistoryEntryRow[] {
      return [...rows.values()].sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
        return b.lastOpenedAt - a.lastOpenedAt
      })
    },
  }
})

vi.mock('@/services/bridge', () => ({
  historyList: () => Promise.resolve(db.list()),
  historyTouch: (path: string, name: string, size: number) => {
    db.touch(path, name, size)
    return Promise.resolve()
  },
  historyRemove: (path: string) => {
    db.rows.delete(path)
    return Promise.resolve()
  },
  historyClear: () => {
    db.rows.clear()
    return Promise.resolve()
  },
  historyTogglePin: (path: string) => {
    const row = db.rows.get(path)
    if (row) row.pinned = !row.pinned
    return Promise.resolve(row?.pinned ?? false)
  },
  historyMarkMissing: (paths: string[], missing: boolean) => {
    for (const p of paths) {
      const row = db.rows.get(p)
      if (row) row.missing = missing
    }
    return Promise.resolve()
  },
}))

describe('history store（MRU，rusqlite 数据源）', () => {
  beforeEach(async () => {
    setActivePinia(createPinia())
    db.reset()
  })

  it('load：从 Rust 拉取；touch：新增计数 / 重复打开累加', async () => {
    const s = useHistoryStore()
    await s.load()
    expect(s.entries).toHaveLength(0)
    await s.touch('C:\\a.txt', 'a.txt', 100)
    await s.touch('C:\\a.txt', 'a.txt', 100)
    await s.touch('C:\\b.log', 'b.log', 200)
    expect(s.entries).toHaveLength(2)
    const a = s.entries.find((e) => e.path === 'C:\\a.txt')
    expect(a?.openCount).toBe(2)
    expect(a?.missing).toBe(false)
  })

  it('sorted：置顶优先，其余按时间倒序', async () => {
    const s = useHistoryStore()
    await s.load()
    await s.touch('C:\\a.txt', 'a.txt', 1)
    await s.touch('C:\\b.txt', 'b.txt', 2)
    await s.touch('C:\\c.txt', 'c.txt', 3)
    // 显式铺开时间戳（同毫秒时序不确定）
    const t = (path: string, ts: number) => {
      const e = s.entries.find((x) => x.path === path)
      if (e) e.lastOpenedAt = ts
    }
    t('C:\\a.txt', 1000)
    t('C:\\b.txt', 2000)
    t('C:\\c.txt', 3000)
    await s.togglePin('C:\\a.txt') // a 最旧但置顶
    expect(s.sorted.map((e) => e.name)).toEqual(['a.txt', 'c.txt', 'b.txt'])
  })

  it('togglePin：服务端返回新状态落 store', async () => {
    const s = useHistoryStore()
    await s.load()
    await s.touch('C:\\a.txt', 'a.txt', 1)
    await s.togglePin('C:\\a.txt')
    expect(s.entries[0].pinned).toBe(true)
    await s.togglePin('C:\\a.txt')
    expect(s.entries[0].pinned).toBe(false)
  })

  it('remove / clear / markMissing 走服务端并同步本地', async () => {
    const s = useHistoryStore()
    await s.load()
    await s.touch('C:\\a.txt', 'a.txt', 1)
    await s.touch('C:\\b.txt', 'b.txt', 2)
    await s.markMissing(['C:\\a.txt'], true)
    expect(s.entries.find((e) => e.path === 'C:\\a.txt')?.missing).toBe(true)
    // 重新 touch 复位断链
    await s.touch('C:\\a.txt', 'a.txt', 1)
    expect(s.entries.find((e) => e.path === 'C:\\a.txt')?.missing).toBe(false)
    await s.remove('C:\\a.txt')
    expect(s.entries).toHaveLength(1)
    await s.clear()
    expect(s.entries).toHaveLength(0)
    expect(db.rows.size).toBe(0)
  })

  it('filter：类型族 + 关键字（md 归文档族，txt 归代码/文本族）', async () => {
    const s = useHistoryStore()
    await s.load()
    await s.touch('C:\\code\\app.ts', 'app.ts', 1)
    await s.touch('C:\\docs\\readme.md', 'readme.md', 2)
    await s.touch('C:\\code\\server.log', 'server.log', 3)
    const t = (path: string, ts: number) => {
      const e = s.entries.find((x) => x.path === path)
      if (e) e.lastOpenedAt = ts
    }
    t('C:\\code\\app.ts', 1000)
    t('C:\\docs\\readme.md', 4000)
    t('C:\\code\\server.log', 3000)
    expect(s.filter('all', '').map((e) => e.name)).toEqual(['readme.md', 'server.log', 'app.ts'])
    expect(s.filter('code', '').map((e) => e.name)).toEqual(['server.log', 'app.ts'])
    expect(s.filter('doc', '').map((e) => e.name)).toEqual(['readme.md'])
    expect(s.filter('doc', 'readme')).toHaveLength(1)
    expect(s.filter('code', 'readme')).toHaveLength(0)
  })
})
