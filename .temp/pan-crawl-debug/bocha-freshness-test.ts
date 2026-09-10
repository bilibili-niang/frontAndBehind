/**
 * BochaApiProvider freshness 自测（step 2）
 *
 * 覆盖：
 *  1. 不传 freshness → 默认 'oneWeek'
 *  2. 显式传 'oneDay' → 原样保留
 *  3. 显式传 'noLimit' → 原样保留
 *  4. 显式 truthy 非法值 → 原样保留（前端下拉受控，非关注）
 *  5. 显式 undefined → 默认 oneWeek
 *
 * 运行：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/bocha-freshness-test.ts
 */
import { BochaApiProvider } from '../../backend/apps/crossPlatformBackend/src/service/PanCrawl/search/bochaApiProvider'

let pass = 0, fail = 0
function assertEq(name: string, actual: any, expected: any) {
  if (actual === expected) {
    pass++
    console.log(`  ✓ ${name}: ${actual}`)
  } else {
    fail++
    console.log(`  ✗ ${name}: expect ${expected} got ${actual}`)
  }
}

function makeProvider(opts: any, apiKey = 'test-key') {
  let lastBody: any = null
  const fetchImpl = async (_url: string, init: any) => {
    lastBody = JSON.parse(init.body)
    return {
      ok: true,
      status: 200,
      json: async () => ({ code: 200, data: { webPages: { value: [] } } })
    } as any
  }
  const p = new BochaApiProvider({ ...opts, apiKey, fetchImpl })
  return { p, getBody: () => lastBody }
}

;(async () => {
  console.log('=== Case 1: 不传 freshness → 默认 oneWeek ===')
  {
    const { p, getBody } = makeProvider({})
    assertEq('options.freshness', (p as any).options.freshness, 'oneWeek')
    await p.search('test', 1)
    assertEq('请求体 freshness', getBody().freshness, 'oneWeek')
  }

  console.log('\n=== Case 2: 显式 oneDay → 保留 ===')
  {
    const { p, getBody } = makeProvider({ freshness: 'oneDay' })
    assertEq('options.freshness', (p as any).options.freshness, 'oneDay')
    await p.search('test', 1)
    assertEq('请求体 freshness', getBody().freshness, 'oneDay')
  }

  console.log('\n=== Case 3: 显式 noLimit → 保留 ===')
  {
    const { p, getBody } = makeProvider({ freshness: 'noLimit' })
    assertEq('options.freshness', (p as any).options.freshness, 'noLimit')
    await p.search('test', 1)
    assertEq('请求体 freshness', getBody().freshness, 'noLimit')
  }

  console.log('\n=== Case 4: 显式 truthy 非法值 → 原样保留 ===')
  {
    const { p, getBody } = makeProvider({ freshness: 'garbage' as any })
    assertEq('options.freshness (truthy 任意值)', (p as any).options.freshness, 'garbage')
    await p.search('test', 1)
    assertEq('请求体 freshness', getBody().freshness, 'garbage')
    console.log('    提示：实际前端下拉枚举受控，不会传入非法值；运行时若上游注入非法值会原样透传（已知行为，不在本 step 修复）')
  }

  console.log('\n=== Case 5: 显式 undefined → 默认 oneWeek ===')
  {
    const { p, getBody } = makeProvider({ freshness: undefined })
    assertEq('options.freshness', (p as any).options.freshness, 'oneWeek')
    await p.search('test', 1)
    assertEq('请求体 freshness', getBody().freshness, 'oneWeek')
  }

  console.log('\n=== 汇总 ===')
  console.log(`PASS: ${pass}`)
  console.log(`FAIL: ${fail}`)
  process.exit(fail > 0 ? 1 : 0)
})()