/**
 * pan-crawl 四项修复的自测（临时，跑完可删）
 *
 * 覆盖：
 * - Fix 5: shuffleArray（Fisher-Yates）守恒 / 不改入参 / 分布无偏
 * - Fix 5: sampleFromLibrary 复用 shuffleArray 后行为不回归
 * - Fix 3: PAN_CRAWL_MAX_PAGE_LIMIT 常量值
 *
 * 不覆盖（需 DB/网络，静态审查 + typecheck 已过）：
 * - Fix 2: 429 中断（PanCrawlService 依赖 seq/log4js）
 * - Fix 4: main.ts enabled 过滤（bootstrap 依赖 DB）
 *
 * 跑法（CLAUDE.md 单文件测试约定）：
 *   cd backend/apps/crossPlatformBackend && npx tsx --test ../../../.temp/pan-crawl-fixes.test.ts
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { shuffleArray, sampleFromLibrary, KEYWORD_LIBRARY } from '../../backend/apps/crossPlatformBackend/src/service/PanCrawl/search/keywordLibrary'
import { PAN_CRAWL_MAX_PAGE_LIMIT } from '../../backend/apps/crossPlatformBackend/src/service/PanCrawl/constants'

test('Fix 3: PAN_CRAWL_MAX_PAGE_LIMIT = 100', () => {
  assert.equal(PAN_CRAWL_MAX_PAGE_LIMIT, 100)
})

test('Fix 5: shuffleArray 元素守恒（新数组）', () => {
  const src = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
  const out = shuffleArray(src)
  assert.equal(out.length, src.length)
  assert.deepEqual([...out].sort((a, b) => a - b), src)
})

test('Fix 5: shuffleArray 不修改入参', () => {
  const src = [1, 2, 3, 4, 5]
  const snapshot = [...src]
  shuffleArray(src)
  assert.deepEqual(src, snapshot)
})

test('Fix 5: shuffleArray 分布无偏（对比旧 sort(random-0.5) 有偏实现）', () => {
  // 10 元素 × 20000 次洗牌，统计每个元素落在位置 0 的次数。
  // 无偏期望 2000 次；旧实现 sort(()=>Math.random()-0.5) 实测首元素分布
  // 会呈现系统性极端（首元素几乎总是靠前元素），Fisher-Yates 应均匀。
  const items = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j']
  const counts = new Map<string, number>(items.map(k => [k, 0]))
  const ROUNDS = 20000
  for (let r = 0; r < ROUNDS; r += 1) {
    const key = shuffleArray(items)[0]
    counts.set(key, (counts.get(key) || 0) + 1)
  }
  const vals = [...counts.values()]
  const expected = ROUNDS / items.length
  // 宽松界：±25%（二项分布 σ≈42，25% ≈ 12σ，足够稳定又抓得住旧实现 ~2-5× 的偏置）
  for (const v of vals) {
    assert.ok(
      Math.abs(v - expected) < expected * 0.25,
      `首位置分布偏置: counts=${vals.join(',')} expected≈${expected}`
    )
  }
})

test('Fix 5: sampleFromLibrary 不重复 + exclude 生效', () => {
  const picked = sampleFromLibrary(50)
  assert.equal(new Set(picked).size, picked.length)
  assert.ok(picked.length <= KEYWORD_LIBRARY.length)

  const exclude = new Set(KEYWORD_LIBRARY.slice(0, KEYWORD_LIBRARY.length - 3))
  const rest = sampleFromLibrary(10, exclude)
  for (const k of rest) assert.ok(!exclude.has(k), `不应抽出被排除词: ${k}`)
  // 库含少量重复词条（586 条 4 重复），exclude 按值匹配会连带滤掉重复 → 期望按实际剩余算
  const expectedPoolSize = KEYWORD_LIBRARY.filter(k => !exclude.has(k)).length
  assert.equal(rest.length, expectedPoolSize)
})

test('Fix 5: sampleFromLibrary 超量请求不越界', () => {
  const picked = sampleFromLibrary(KEYWORD_LIBRARY.length + 100)
  // 2026-09-04 去重后：候选池 = 库按值去重（同名不同作品词条各留一份），超量请求封顶池大小
  assert.equal(picked.length, new Set(KEYWORD_LIBRARY).size)
})
