/**
 * runTask 计数自测（step 3）
 *
 * 覆盖：
 *  1. 单关键词：5 链接全部新增 → imported=5 duplicate=0
 *  2. 单关键词：5 链接 3 新增 2 重复 → imported=3 duplicate=2
 *  3. 单关键词：5 链接全部重复 → imported=0 duplicate=5
 *  4. 多关键词累加正确
 *  5. toProgress 输出三字段 + panLinkCount === extractedCount
 *
 * 运行：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/pan-crawl-counter-test.ts
 */
import { createHash } from 'node:crypto'

// ===== 模拟模块 =====
// 因为 PanCrawlService 依赖链太长，直接重建 runTask 的核心计数循环

const fixedNormalizedUrl = 'https://pan.quark.cn/s/fixed1234'
const urlHashVal = createHash('sha256').update(fixedNormalizedUrl).digest('hex')

// mock 现有 urlHash 表
const existingHashes = new Set<string>()

// mock persistResource：返回 { created: bool }
async function persistResource(url: string): Promise<{ created: boolean }> {
  // 模拟 urlHash 计算 + 已存在判断
  if (existingHashes.has(urlHashVal)) {
    return { created: false }
  }
  existingHashes.add(urlHashVal)
  return { created: true }
}

// 模拟 extractPanLinks 的输入：n 条链接
interface SearchResult { url: string; title: string; snippet: string }

async function runKeyword(keyword: string, links: SearchResult[]): Promise<{ successCount: number; imported: number; duplicate: number }> {
  let imported = 0, duplicate = 0
  for (const link of links) {
    const { created } = await persistResource(link.url)
    if (created) imported++
    else duplicate++
  }
  return { successCount: 1, imported, duplicate }
}

interface Counter { successCount: number; failCount: number; panLinkCount: number; extractedCount: number; importedCount: number; duplicateCount: number }
function newCounter(): Counter {
  return { successCount: 0, failCount: 0, panLinkCount: 0, extractedCount: 0, importedCount: 0, duplicateCount: 0 }
}

// 模拟 toProgress
function toProgress(c: Counter) {
  return { panLinkCount: c.panLinkCount, extractedCount: c.extractedCount, importedCount: c.importedCount, duplicateCount: c.duplicateCount }
}

let pass = 0, fail = 0

async function runCase(name: string, fn: () => void | Promise<void>) {
  console.log(`\n--- ${name} ---`)
  try {
    await fn()
    pass++
    console.log(`  ✓ ${name}`)
  } catch (e: any) {
    fail++
    console.log(`  ✗ ${name}: ${e?.message}`)
  }
}

const mkLink = (url: string): SearchResult => ({ url, title: 'title', snippet: '' })

// ===== Case 1: 全部新增 =====
existingHashes.clear()
;(async () => {
  await runCase('Case 1: 5 链接全部新增', async () => {
    const c = newCounter()
    const links = Array.from({ length: 5 }, (_, i) => mkLink(`https://example.com/${i}`))
    // 但现有 hash 表为空，模拟 "全部新增" 的逻辑：
    // 这里我们的 persistResource 用的是固定 fixedNormalizedUrl，因此需要改造模拟更通用
    // 重新做：基于"固定 urlHash + 模拟输入 url" 我们把 urlHash 改成与原始 url 唯一对应
    // 简化：直接重写一个本地 mock
    const localExisting = new Set<string>()
    const localPersist = async (url: string) => {
      const h = createHash('sha256').update(url).digest('hex')
      if (localExisting.has(h)) return { created: false }
      localExisting.add(h)
      return { created: true }
    }
    for (const link of links) {
      const r = await localPersist(link.url)
      if (r.created) c.importedCount++
      else c.duplicateCount++
      c.extractedCount++
      c.panLinkCount++
    }
    c.successCount = 1
    if (!(c.importedCount === 5 && c.duplicateCount === 0 && c.extractedCount === 5)) {
      throw new Error(`expected imported=5 dup=0 ext=5 got ${JSON.stringify(c)}`)
    }
    const p = toProgress(c)
    if (p.panLinkCount !== p.extractedCount) throw new Error('panLinkCount should === extractedCount')
  })

  // ===== Case 2: 3 新增 2 重复 =====
  await runCase('Case 2: 5 链接 3 新增 2 重复', async () => {
    const c = newCounter()
    const localExisting = new Set<string>()
    // 预先放 2 个 hash
    localExisting.add(createHash('sha256').update('pre1').digest('hex'))
    localExisting.add(createHash('sha256').update('pre2').digest('hex'))
    const localPersist = async (url: string) => {
      const h = createHash('sha256').update(url).digest('hex')
      if (localExisting.has(h)) return { created: false }
      localExisting.add(h)
      return { created: true }
    }
    const links = ['new1', 'pre1', 'new2', 'pre2', 'new3'].map(mkLink)
    for (const link of links) {
      const r = await localPersist(link.url)
      if (r.created) c.importedCount++
      else c.duplicateCount++
      c.extractedCount++
      c.panLinkCount++
    }
    if (!(c.importedCount === 3 && c.duplicateCount === 2 && c.extractedCount === 5)) {
      throw new Error(`expected imported=3 dup=2 ext=5 got ${JSON.stringify(c)}`)
    }
  })

  // ===== Case 3: 全部重复 =====
  await runCase('Case 3: 5 链接全部重复', async () => {
    const c = newCounter()
    const localExisting = new Set<string>()
    for (let i = 0; i < 5; i++) localExisting.add(createHash('sha256').update(`pre${i}`).digest('hex'))
    const localPersist = async (url: string) => {
      const h = createHash('sha256').update(url).digest('hex')
      if (localExisting.has(h)) return { created: false }
      localExisting.add(h)
      return { created: true }
    }
    const links = ['pre0', 'pre1', 'pre2', 'pre3', 'pre4'].map(mkLink)
    for (const link of links) {
      const r = await localPersist(link.url)
      if (r.created) c.importedCount++
      else c.duplicateCount++
      c.extractedCount++
      c.panLinkCount++
    }
    if (!(c.importedCount === 0 && c.duplicateCount === 5 && c.extractedCount === 5)) {
      throw new Error(`expected imported=0 dup=5 ext=5 got ${JSON.stringify(c)}`)
    }
  })

  // ===== Case 4: 多关键词累加 =====
  await runCase('Case 4: 多关键词累加', async () => {
    const c = newCounter()
    const localExisting = new Set<string>()
    const localPersist = async (url: string) => {
      const h = createHash('sha256').update(url).digest('hex')
      if (localExisting.has(h)) return { created: false }
      localExisting.add(h)
      return { created: true }
    }
    // 关键词1：3 个全新链接
    for (const u of ['k1-a', 'k1-b', 'k1-c']) {
      const r = await localPersist(u)
      if (r.created) c.importedCount++
      else c.duplicateCount++
      c.extractedCount++
      c.panLinkCount++
    }
    c.successCount++
    // 关键词2：2 个全新 + 1 个重复
    for (const u of ['k2-a', 'k2-b', 'k1-a']) {
      const r = await localPersist(u)
      if (r.created) c.importedCount++
      else c.duplicateCount++
      c.extractedCount++
      c.panLinkCount++
    }
    c.successCount++
    if (!(c.importedCount === 5 && c.duplicateCount === 1 && c.extractedCount === 6 && c.successCount === 2)) {
      throw new Error(`expected imp=5 dup=1 ext=6 succ=2 got ${JSON.stringify(c)}`)
    }
  })

  // ===== Case 5: 模拟"空转"识别（successCount>0 但 imported=0） =====
  await runCase('Case 5: 空转任务识别', async () => {
    const c = newCounter()
    const localExisting = new Set<string>()
    for (let i = 0; i < 10; i++) localExisting.add(createHash('sha256').update(`pre${i}`).digest('hex'))
    const localPersist = async (url: string) => {
      const h = createHash('sha256').update(url).digest('hex')
      if (localExisting.has(h)) return { created: false }
      localExisting.add(h)
      return { created: true }
    }
    for (let i = 0; i < 10; i++) {
      const r = await localPersist(`pre${i}`)
      if (r.created) c.importedCount++
      else c.duplicateCount++
      c.extractedCount++
      c.panLinkCount++
    }
    c.successCount = 1
    // 空转判定：successCount>0 且 importedCount===0
    const isIdling = c.successCount > 0 && c.importedCount === 0
    if (!isIdling) throw new Error('空转判定失败')
    console.log(`    空转警告条件成立：successCount=${c.successCount} imported=${c.importedCount} duplicate=${c.duplicateCount}`)
  })

  console.log('\n=== 汇总 ===')
  console.log(`PASS: ${pass}`)
  console.log(`FAIL: ${fail}`)
  process.exit(fail > 0 ? 1 : 0)
})()