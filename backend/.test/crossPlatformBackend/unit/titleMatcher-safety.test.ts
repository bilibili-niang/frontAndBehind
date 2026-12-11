/**
 * 标题匹配安全闸门单测（2026-12-11「短剧更新目录21→光速跑者21号」错配）
 *
 * 覆盖：
 *   ① 纯数字目录号 "21" 无有效搜索信号，禁止进入 TMDB 搜索链
 *   ② 假名清洗残片（アイシールド21→21）不能拿精确奖励
 *   ③ ≥3 个带集数剧名目录判定为短剧合集，拒绝自动绑定单作品
 *   ④ 常规单剧/季目录零误伤
 *
 * 手法：纯函数级 + 一次无网络的 matchTitle 入口测试；零外部 IO。
 * 运行：cd backend && npx tsx --tsconfig apps/crossPlatformBackend/tsconfig.json --test .test/crossPlatformBackend/unit/titleMatcher-safety.test.ts
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'

import { cleanName, segments, isMultiWorkCollection, matchTitle } from '@/service/PanCrawl/search/titleMatcher'
import { hasEffectiveSearchSignal } from '@/service/Share/TmdbMetaService'

// ---------- ① 弱查询词 ----------

test('纯数字目录号 21 无有效搜索信号，且不会被分段成有效词', () => {
  assert.deepEqual(segments('21'), ['21'])
  assert.equal(hasEffectiveSearchSignal('21'), false)
  assert.equal(hasEffectiveSearchSignal('1'), false)
})

test('真实错配样本：假名清洗残片与查询词全等，但残片无有效搜索信号', () => {
  const original = 'アイシールド21'
  const cleaned = cleanName(original)
  assert.equal(cleaned, '21', '假名被 cleanName 剥除后只剩数字残片')
  assert.equal(hasEffectiveSearchSignal(cleaned), false, '残片不得触发 exact=s2 精确奖励')
})

test('正常片名仍持有有效搜索信号（零误伤）', () => {
  for (const q of ['追月', '光速跑者21号', 'breaking bad', '1917']) {
    assert.equal(hasEffectiveSearchSignal(q), true, q)
  }
})

// ---------- ② 多短剧合集判定 ----------

const COLLECTION_DIRS = [
  '闯星河（60集）程宇峰&陈芳彤',
  '厨神小保姆：教授请吃饭（154集）',
  '东北姐妹花，齐穿书专治各种不服（195集）',
  '九零宠儿（150集）'
]

test('真实合集目录：4 部带集数短剧判定为合集', () => {
  assert.equal(isMultiWorkCollection(COLLECTION_DIRS), true)
})

test('常规影视目录零误伤：季目录、单剧集目录、少于 3 部', () => {
  assert.equal(isMultiWorkCollection(['第1季', '第2季', 'Season 3']), false)
  assert.equal(isMultiWorkCollection(['闯星河（60集）', '01.mp4', '02.mp4']), false)
  assert.equal(isMultiWorkCollection([]), false)
})

// ---------- ③ 入口级：合集不再被绑成单作品 ----------

test('matchTitle 遇多短剧合集直接拒绝，且不打 TMDB 搜索', async () => {
  const tree = {
    name: '21',
    type: 'dir',
    children: [{
      name: '21',
      type: 'dir',
      children: COLLECTION_DIRS.map(name => ({
        name,
        type: 'dir',
        children: [{ name: '01.mp4', type: 'file' }]
      }))
    }]
  }
  const result = await matchTitle({
    tree: tree as any,
    realTitle: '21',
    fallbackTitle: '2026年12月10日 短剧更新目录21'
  })
  assert.ok(result)
  assert.equal(result!.matched, false)
  assert.equal(result!.basis, 'multi-work-collection')
})
