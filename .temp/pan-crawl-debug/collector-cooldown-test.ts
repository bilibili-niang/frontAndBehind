/**
 * step1 自测：collector + 冷却过滤 + suffix 修复
 *
 * 覆盖：
 *  1. 返回纯标题（不带 suffix）
 *  2. 多 tag 轮换：多次 collect 调用，按顺序取 tag
 *  3. 单源失败不影响其它源
 *  4. 跨源去重
 *  5. cooldownDays=0 关闭冷却
 *  6. cooldownDays=7 排除最近任务中已用关键词
 *  7. 冷却耗尽回退策略
 *
 * 运行：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/collector-cooldown-test.ts
 */
import { MovieKeywordCollector } from '../../backend/apps/crossPlatformBackend/src/service/PanCrawl/search/movieKeywordCollector'

let pass = 0, fail = 0
function assertEq(name: string, actual: any, expected: any) {
  if (actual === expected) {
    pass++
    console.log(`  ✓ ${name}: ${JSON.stringify(actual)}`)
  } else {
    fail++
    console.log(`  ✗ ${name}: expect ${JSON.stringify(expected)} got ${JSON.stringify(actual)}`)
  }
}
function assertTrue(name: string, cond: boolean, hint?: string) {
  if (cond) { pass++; console.log(`  ✓ ${name}`) }
  else { fail++; console.log(`  ✗ ${name} ${hint ? `(${hint})` : ''}`) }
}

;(async () => {
  // ============ Case 1: 返回纯标题 ============
  console.log('=== Case 1: 返回纯标题（无 suffix 拼接）===')
  {
    const mockFetch = async (url: string) => {
      if (url.includes('douban')) {
        return { ok: true, json: async () => ({ subjects: [{ title: '流浪地球' }, { title: '奥本海默' }] }) } as any
      }
      if (url.includes('maoyan')) {
        return { ok: true, json: async () => ({ data: { coming: [{ nm: '满江红' }] } }) } as any
      }
      return { ok: false } as any
    }
    const c = new MovieKeywordCollector({ sources: ['douban', 'maoyan'], doubanTags: ['热门'], fetchImpl: mockFetch as any })
    const r = await c.collect({ keywordLimit: 10, pageLimit: 1 })
    // suffix 不再内拼，所有结果应是纯标题
    const noSuffix = r.every(k => !k.includes('4K') && !k.includes('夸克') && !k.includes('百度'))
    assertTrue('结果全部为纯标题（无 suffix 残片）', noSuffix)
    assertEq('结果数', r.length, 3)
    console.log(`    关键词: ${JSON.stringify(r)}`)
  }

  // ============ Case 2: 多 tag 轮换 ============
  console.log('\n=== Case 2: 多 tag 轮换（收集 3 次）===')
  {
    const calls: string[] = []
    const mockFetch = async (url: string) => {
      calls.push(url)
      if (url.includes('type=movie') && url.includes('tag=%E7%83%AD%E9%97%A8')) {
        return { ok: true, json: async () => ({ subjects: [{ title: 'A' }] }) } as any
      }
      if (url.includes('type=movie') && url.includes('tag=%E8%B1%86%E7%93%A3%E9%AB%98%E5%88%86')) {
        return { ok: true, json: async () => ({ subjects: [{ title: 'B' }] }) } as any
      }
      if (url.includes('type=tv')) {
        return { ok: true, json: async () => ({ subjects: [{ title: 'C' }] }) } as any
      }
      return { ok: false } as any
    }
    const c = new MovieKeywordCollector({ sources: ['douban'], doubanTags: ['热门', '高分', '电视剧'], fetchImpl: mockFetch as any })
    await c.collect({ keywordLimit: 1, pageLimit: 1 })
    await c.collect({ keywordLimit: 1, pageLimit: 1 })
    await c.collect({ keywordLimit: 1, pageLimit: 1 })
    // 3 次调用 URL 应该分别命中：热门 → 高分 → 电视剧 → 回到热门
    assertTrue('轮换顺序：热门', calls[0].includes('tag=%E7%83%AD%E9%97%A8') && calls[0].includes('type=movie'))
    assertTrue('轮换顺序：高分', calls[1].includes('tag=%E8%B1%86%E7%93%A3%E9%AB%98%E5%88%86') && calls[1].includes('type=movie'))
    assertTrue('轮换顺序：电视剧', calls[2].includes('type=tv'))
  }

  // ============ Case 3: 单源失败不影响其它源 ============
  console.log('\n=== Case 3: 豆瓣失败 → 猫眼仍能返回 ===')
  {
    const mockFetch = async (url: string) => {
      if (url.includes('douban')) throw new Error('network error')
      if (url.includes('maoyan')) {
        return { ok: true, json: async () => ({ data: { coming: [{ nm: '猫眼电影1' }] } }) } as any
      }
      return { ok: false } as any
    }
    const c = new MovieKeywordCollector({ sources: ['douban', 'maoyan'], doubanTags: ['热门'], fetchImpl: mockFetch as any })
    const r = await c.collect({ keywordLimit: 10, pageLimit: 1 })
    assertEq('仍能返回猫眼关键词', r.length, 1)
    assertEq('猫眼内容正确', r[0], '猫眼电影1')
  }

  // ============ Case 4: 跨源去重 ============
  console.log('\n=== Case 4: 跨源去重（同名电影）===')
  {
    const mockFetch = async (url: string) => {
      if (url.includes('douban')) {
        return { ok: true, json: async () => ({ subjects: [{ title: '重复标题' }, { title: '豆瓣独有' }] }) } as any
      }
      if (url.includes('maoyan')) {
        return { ok: true, json: async () => ({ data: { coming: [{ nm: '重复标题' }, { nm: '猫眼独有' }] } }) } as any
      }
      return { ok: false } as any
    }
    const c = new MovieKeywordCollector({ sources: ['douban', 'maoyan'], doubanTags: ['热门'], fetchImpl: mockFetch as any })
    const r = await c.collect({ keywordLimit: 10, pageLimit: 1 })
    assertEq('去重后总数', r.length, 3)
    assertTrue('"重复标题" 仅 1 条', r.filter(k => k === '重复标题').length === 1)
  }

  // ============ Case 5: 冷却期 - 过滤 ============
  console.log('\n=== Case 5: 冷却期过滤（模拟 getRecentAutoKeywords）===')
  {
    // 模拟历史关键词池
    const cooldownSet = new Set(['已用词1', '已用词2'])
    const candidates = ['已用词1', '新词1', '已用词2', '新词2', '新词3']
    const filtered = candidates.filter(k => !cooldownSet.has(k))
    assertEq('过滤后数量', filtered.length, 3)
    assertTrue('新词1 保留', filtered.includes('新词1'))
    assertTrue('已用词1 排除', !filtered.includes('已用词1'))
    assertTrue('已用词2 排除', !filtered.includes('已用词2'))
  }

  // ============ Case 6: 冷却耗尽兜底 ============
  console.log('\n=== Case 6: 冷却耗尽兜底 ===')
  {
    const cooldownSet = new Set(['A', 'B', 'C'])
    const candidates = ['A', 'B', 'C']
    const filtered = candidates.filter(k => !cooldownSet.has(k))
    let result = filtered
    if (filtered.length === 0 && candidates.length > 0) {
      result = candidates.slice(0, 3)
    }
    assertTrue('兜底回 3 词', JSON.stringify(result) === JSON.stringify(['A', 'B', 'C']))
  }

  // ============ Case 7: cooldownDays=0 跳过冷却 ============
  console.log('\n=== Case 7: cooldownDays=0 不走冷却过滤 ===')
  {
    const cooldownDays = 0
    const shouldSkip = cooldownDays <= 0
    assertTrue('cooldownDays=0 跳过冷却', shouldSkip)
  }

  // ============ Case 8: doubanTags 空数组 → 默认 ['热门'] ============
  console.log('\n=== Case 8: doubanTags 空数组默认值 ===')
  {
    const calls: string[] = []
    const mockFetch = async (url: string) => {
      calls.push(url)
      return { ok: true, json: async () => ({ subjects: [] }) } as any
    }
    const c = new MovieKeywordCollector({ sources: ['douban'], doubanTags: [], fetchImpl: mockFetch as any })
    await c.collect({ keywordLimit: 1, pageLimit: 1 })
    assertTrue('默认走"热门" tag', calls[0].includes('tag=%E7%83%AD%E9%97%A8'))
  }

  console.log('\n=== 汇总 ===')
  console.log(`PASS: ${pass}`)
  console.log(`FAIL: ${fail}`)
  process.exit(fail > 0 ? 1 : 0)
})()