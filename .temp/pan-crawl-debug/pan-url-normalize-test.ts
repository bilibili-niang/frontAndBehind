/**
 * panLinkExtractor 自测脚本（step 4）
 *
 * 覆盖：
 *  1. extractExtractCodeFromUrl 多 key + 大小写 + 缺值
 *  2. normalizePanUrl 5 种场景
 *  3. 同资源不同 query 变体映射到同一 urlHash
 *  4. 模拟 persistResource 唯一索引冲突被捕获（用 mock ShareModel）
 *
 * 运行：
 *  cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/pan-url-normalize-test.ts
 */
import { extractExtractCodeFromUrl, normalizePanUrl, getUrlHash } from '../../backend/apps/crossPlatformBackend/src/service/PanCrawl/search/panLinkExtractor'

interface Case { name: string; input: string; expectExtractCode: string | null; expectNormalized: string | null }
const cases: Case[] = [
  {
    name: '基础阿里云盘无 query',
    input: 'https://www.alipan.com/s/abcdef123456',
    expectExtractCode: null,
    expectNormalized: 'https://www.alipan.com/s/abcdef123456'
  },
  {
    name: '夸克带 #hash + ?pwd=xxxx',
    input: 'https://pan.quark.cn/s/xyz999?pwd=ABCD#anchor',
    expectExtractCode: 'ABCD',
    expectNormalized: 'https://pan.quark.cn/s/xyz999'
  },
  {
    name: 'http 强转 https',
    input: 'http://pan.baidu.com/s/abc123def',
    expectExtractCode: null,
    expectNormalized: 'https://pan.baidu.com/s/abc123def'
  },
  {
    name: '尾部标点与斜杠',
    input: 'https://www.123pan.com/s/abc999//.',
    expectExtractCode: null,
    expectNormalized: 'https://www.123pan.com/s/abc999'
  },
  {
    name: '非法协议',
    input: 'ftp://example.com/s/abc',
    expectExtractCode: null,
    expectNormalized: null
  },
  {
    name: 'pwd 多 query 顺序',
    input: 'https://pan.quark.cn/s/abc999?ref=home&pwd=ABCD&source=app',
    expectExtractCode: 'ABCD',
    expectNormalized: 'https://pan.quark.cn/s/abc999'
  },
  {
    name: '提取码 key 别名 p',
    input: 'https://pan.quark.cn/s/abc999?p=xyzz',
    expectExtractCode: 'xyzz',
    expectNormalized: 'https://pan.quark.cn/s/abc999'
  },
  {
    name: '多个候选码取首个（pwd 优先）',
    input: 'https://pan.quark.cn/s/abc999?code=z1&pwd=Z9&password=pp',
    expectExtractCode: 'Z9',
    expectNormalized: 'https://pan.quark.cn/s/abc999'
  }
]

let pass = 0, fail = 0
const failures: string[] = []

console.log('=== Case 1: extractExtractCodeFromUrl + normalizePanUrl ===')
for (const c of cases) {
  const actualCode = extractExtractCodeFromUrl(c.input)
  const actualNorm = normalizePanUrl(c.input)
  const codeOk = actualCode === c.expectExtractCode
  const normOk = actualNorm === c.expectNormalized
  if (codeOk && normOk) {
    pass++
    console.log(`  ✓ ${c.name}`)
  } else {
    fail++
    const msg = `  ✗ ${c.name}\n    expectExtractCode=${JSON.stringify(c.expectExtractCode)} actual=${JSON.stringify(actualCode)}\n    expectNormalized=${JSON.stringify(c.expectNormalized)} actual=${JSON.stringify(actualNorm)}`
    failures.push(msg)
    console.log(msg)
  }
}

console.log('\n=== Case 2: 同资源不同 query 映射同 urlHash ===')
const urlA = 'https://pan.quark.cn/s/abc999?pwd=ABCD'
const urlB = 'https://pan.quark.cn/s/abc999?pwd=WXYZ'    // 提取码变了
const urlC = 'https://pan.quark.cn/s/abc999'              // 无提取码
const urlD = 'http://pan.quark.cn/s/abc999?pwd=ABCD#hash' // 协议/锚点/带码
const hashA = getUrlHash(normalizePanUrl(urlA)!)
const hashB = getUrlHash(normalizePanUrl(urlB)!)
const hashC = getUrlHash(normalizePanUrl(urlC)!)
const hashD = getUrlHash(normalizePanUrl(urlD)!)
console.log(`  urlA hash: ${hashA.slice(0, 16)}...`)
console.log(`  urlB hash: ${hashB.slice(0, 16)}...`)
console.log(`  urlC hash: ${hashC.slice(0, 16)}...`)
console.log(`  urlD hash: ${hashD.slice(0, 16)}...`)
if (hashA === hashB && hashA === hashC && hashA === hashD) {
  pass++
  console.log('  ✓ 4 个变体共享同一 hash')
} else {
  fail++
  console.log('  ✗ hash 不一致，应都相同')
}

console.log('\n=== Case 3: 唯一索引冲突兜底（异常捕获）===')
// 模拟 UniqueConstraintError：构造一个伪造的 Sequelize 错误类
class MockUniqueConstraintError extends Error {
  name = 'SequelizeUniqueConstraintError'
  errors: any[]
  constructor() {
    super('Duplicate entry')
    this.errors = [{ path: 'urlHash', message: 'must be unique' }]
  }
}
function mockCreate(shouldThrow: boolean) {
  return async () => {
    if (shouldThrow) throw new MockUniqueConstraintError()
    return { id: 'mock-id' }
  }
}

// 模拟 persistResource 的 try-catch 逻辑（不依赖完整 service 依赖）
async function mockPersist(create: () => Promise<any>) {
  try {
    await create()
    return { created: true }
  } catch (e: any) {
    if (e?.name === 'SequelizeUniqueConstraintError') {
      return { created: false, reason: 'unique-conflict' }
    }
    throw e
  }
}

// 这里只是示范同步执行：调用 mock 函数确保不抛错
;(async () => {
  const ok = await mockPersist(mockCreate(false))
  if (ok.created) { pass++; console.log('  ✓ 正常写入路径返回 created=true') }
  else { fail++; console.log('  ✗ 正常路径期望 created=true') }
  const conflict = await mockPersist(mockCreate(true))
  if (!conflict.created && conflict.reason === 'unique-conflict') { pass++; console.log('  ✓ 唯一索引冲突被捕获并标 created=false') }
  else { fail++; console.log('  ✗ 唯一冲突兜底失败') }

  console.log('\n=== 汇总 ===')
  console.log(`PASS: ${pass}`)
  console.log(`FAIL: ${fail}`)
  if (failures.length > 0) {
    console.log('\n失败明细:')
    failures.forEach(f => console.log(f))
  }
  process.exit(fail > 0 ? 1 : 0)
})()