/**
 * searchAll 并发控制单测（步骤 4 自测）
 *
 * 覆盖：就地临时替换各 provider 单例的 search 方法为带 10ms delay 的假实现，
 * 断言 searchAll 全平台并行搜索的并发峰值 ≤ 4（p-limit(4) 生效）且逐源降级仍正常。
 *
 * ⚠️ 就地补丁 provider 对象而非替换注册表：`providers` 的导入副本与 MetaMatchService
 * 内部读取的 provider 单例是同一批对象引用（跨模块机制共享），方法级替换必然生效；
 * 注册表对象本身在 tsx 管线下不可靠（__importStar 拷贝/ESM 命名空间冻结）。
 *
 * 运行：cd backend/apps/crossPlatformBackend && pnpm test:unit
 * （单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/service/searchAll.test.ts）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import MetaMatchService from '../../../../apps/crossPlatformBackend/src/service/Share/MetaMatchService/index'
import { providers } from '../../../../apps/crossPlatformBackend/src/service/Share/MetaProvider/index'
import type { MetaProvider, MetaSearchResult, SearchableMetaSource } from '../../../../apps/crossPlatformBackend/src/service/Share/MetaProvider/types'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'

// 网络零外呼守卫（方案 §6）：provider.search 已全部就地补丁为假实现，真实外呼立即炸出
before(() => patchNetworkGuard())
after(() => restoreNetworkGuard())

/** 可搜索来源键（快照自注册表；与 searchAll 内部遍历同源） */
const sources = Object.keys(providers) as SearchableMetaSource[]

/** searchAll 未命中假数据时的空结果形态 */
const empty: MetaSearchResult = { results: [], totalResults: 0, totalPages: 0 }

/** 就地补丁记录（还原用） */
interface SearchPatch {
  provider: MetaProvider
  originalSearch: MetaProvider['search']
}
const patches: SearchPatch[] = []

/** 把全部 provider 的 search 换成 fakeFor(source)，返回还原函数 */
function patchAllSearches(fakeFor: (source: SearchableMetaSource) => MetaProvider['search']): () => void {
  patches.length = 0
  for (const s of sources) {
    const provider = providers[s]
    patches.push({ provider, originalSearch: provider.search })
    ;(provider as any).search = fakeFor(s)
  }
  return () => {
    for (const { provider, originalSearch } of patches) (provider as any).search = originalSearch
    patches.length = 0
  }
}

test('searchAll 并发峰值 ≤ 4（p-limit 生效）且全部来源命中假实现', async () => {
  const counter = { active: 0, peak: 0 }
  const restore = patchAllSearches(() => async (): Promise<MetaSearchResult> => {
    counter.active++
    counter.peak = Math.max(counter.peak, counter.active)
    await new Promise(resolve => setTimeout(resolve, 10))
    counter.active--
    return empty
  })
  try {
    const outcome = await new MetaMatchService().searchAll('unittest-keyword', 1)
    // 每个来源都应 fulfilled（ok:true）——假实现从不抛错
    for (const s of sources) {
      assert.equal(outcome.sources[s].ok, true, `来源 ${s} 应成功`)
      assert.equal(outcome.sources[s].error, null)
    }
    assert.ok(counter.peak <= 4, `并发峰值 ${counter.peak} 应 ≤ 4`)
    assert.ok(counter.peak >= 2, `并发峰值 ${counter.peak} 应 ≥ 2（确有并行发生）`)
  } finally {
    restore()
  }
})

test('searchAll 单源抛错仅降级该源（allSettled 逐源容错不回退）', async () => {
  const restore = patchAllSearches(source =>
    source === 'bangumi'
      ? async (): Promise<MetaSearchResult> => {
          // bangumi 未配反代即典型单源失败场景
          throw new Error('Bangumi 上游不可达')
        }
      : async (): Promise<MetaSearchResult> => empty
  )
  try {
    const outcome = await new MetaMatchService().searchAll('unittest-keyword', 1)
    assert.equal(outcome.sources.bangumi.ok, false)
    assert.match(outcome.sources.bangumi.error || '', /Bangumi 上游不可达/)
    for (const s of sources.filter(x => x !== 'bangumi')) {
      assert.equal(outcome.sources[s].ok, true, `其余来源 ${s} 不应受单源失败影响`)
    }
  } finally {
    restore()
  }
})
