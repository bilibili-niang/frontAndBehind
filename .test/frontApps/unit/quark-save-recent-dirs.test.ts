/**
 * QuarkSaveModal 最近位置存取单测（2026-10-14 工程化优化 C1）
 * 运行：cd frontApps/apps/admin && pnpm exec vitest run ../../../.test/frontApps/unit/quark-save-recent-dirs.test.ts
 */
import { describe, expect, it } from 'vitest'
import { loadRecentDirs, rememberRecentDir, RECENT_DIRS_KEY, RECENT_DIRS_MAX, type RecentDir } from '../../../frontApps/apps/admin/src/views/share/work/components/QuarkSaveModal/recentDirs'

function memoryStorage(initial?: Record<string, string>) {
  const map = new Map(Object.entries(initial ?? {}))
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v) },
  }
}

const dir = (fid: string, name = `folder-${fid}`): RecentDir => ({ fid, name })

describe('loadRecentDirs', () => {
  it('空存储返回空数组', () => {
    expect(loadRecentDirs(memoryStorage())).toEqual([])
  })

  it('损坏 JSON 返回空数组不抛错', () => {
    expect(loadRecentDirs(memoryStorage({ [RECENT_DIRS_KEY]: '{broken' }))).toEqual([])
  })

  it('非法元素（缺 name/非对象）被过滤', () => {
    const raw = JSON.stringify([{ fid: 'a', name: 'A' }, { fid: 'b' }, 'junk', null])
    expect(loadRecentDirs(memoryStorage({ [RECENT_DIRS_KEY]: raw }))).toEqual([{ fid: 'a', name: 'A' }])
  })
})

describe('rememberRecentDir', () => {
  it('新位置置顶写入', () => {
    const storage = memoryStorage()
    rememberRecentDir(dir('1'), storage)
    expect(loadRecentDirs(storage)).toEqual([dir('1')])
  })

  it('同 fid 去重并刷新到最新位置', () => {
    const storage = memoryStorage()
    rememberRecentDir(dir('1'), storage)
    rememberRecentDir(dir('2'), storage)
    rememberRecentDir(dir('1'), storage)
    expect(loadRecentDirs(storage).map(d => d.fid)).toEqual(['1', '2'])
  })

  it(`超过 ${RECENT_DIRS_MAX} 个截断，保留最新`, () => {
    const storage = memoryStorage()
    for (let i = 1; i <= RECENT_DIRS_MAX + 2; i++) rememberRecentDir(dir(String(i)), storage)
    const list = loadRecentDirs(storage)
    expect(list).toHaveLength(RECENT_DIRS_MAX)
    expect(list[0].fid).toBe(String(RECENT_DIRS_MAX + 2))
    expect(list.at(-1)!.fid).toBe('3')
  })
})
