import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SearchSessionRunner } from '@/viewers/text/searchAll'
import type { SearchResult } from '@open-it/types'

// bridge mock：受控的分轮结果序列
const searchSessionMock = vi.hoisted(() => vi.fn())
vi.mock('@/services/bridge', () => ({
  searchSession: (...args: unknown[]) => searchSessionMock(...args),
}))

function result(hits: number[], scannedTo: number, done: boolean): SearchResult {
  return {
    hits: hits.map((line) => ({ line, byteOffset: line * 10, preview: `hit@${line}` })),
    scannedTo,
    done,
  }
}

describe('SearchSessionRunner（M3 流式搜索迭代）', () => {
  beforeEach(() => {
    searchSessionMock.mockReset()
  })

  it('参数透传：sessionId/query/pos/budget/maxHits', async () => {
    searchSessionMock.mockResolvedValue(result([], 0, true))
    const runner = new SearchSessionRunner(42, 'error', 1024, 50)
    await runner.nextRound()
    expect(searchSessionMock).toHaveBeenCalledWith(42, 'error', 0, 1024, 50)
  })

  it('多轮推进：pos 链式传递直到 done', async () => {
    searchSessionMock
      .mockResolvedValueOnce(result([1, 2], 1024, false))
      .mockResolvedValueOnce(result([3], 2048, false))
      .mockResolvedValueOnce(result([], 4096, true))
    const runner = new SearchSessionRunner(1, 'q', 1024, 100)
    const r1 = await runner.nextRound()
    expect(r1.done).toBe(false)
    expect(r1.hits).toHaveLength(2)
    const r2 = await runner.nextRound()
    expect(searchSessionMock).toHaveBeenLastCalledWith(1, 'q', 1024, 1024, 100)
    const r3 = await runner.nextRound()
    expect(searchSessionMock).toHaveBeenLastCalledWith(1, 'q', 2048, 1024, 100)
    expect(r3.done).toBe(true)
    expect(r3.scannedTo).toBe(4096)
    expect(runner.total).toBe(3)
  })

  it('abort 后立即 done 且不再发请求', async () => {
    const runner = new SearchSessionRunner(1, 'q')
    runner.abort()
    const r = await runner.nextRound()
    expect(r.done).toBe(true)
    expect(r.hits).toHaveLength(0)
    expect(searchSessionMock).not.toHaveBeenCalled()
    expect(runner.total).toBe(0)
  })
})
