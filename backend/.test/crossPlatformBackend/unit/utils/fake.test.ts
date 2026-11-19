/**
 * fake 单测（Wave2 mu / 方案 §5 矩阵 utils）
 *
 * 覆盖 src/utils/fake.ts 的 mock 数据生成纯函数（faker 驱动，纯内存零外呼）：
 * ① generateValue 空规格回落；② enum 优先（null 候选过滤 / 全 null 回落）；
 * ③ enumAuto 自动枚举（数字与 {size} 对象两种形态）；④ default 生效与 default:null 不生效；
 * ⑤ generator 注册生成器；⑥ type 分支（string/number/integer/boolean/date/uuid/object/未知回落）；
 * ⑦ generateObject：必填全填 / required:false 可选 / 嵌套 object children / 字符串简写与
 *    {type:'object',schema} 兼容写法；⑧ generateByDataSchema：object 直返 / array 分页契约。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:unit
 *   单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/utils/fake.test.ts
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import {
  generateValue,
  generateObject,
  generateByDataSchema
} from '../../../../apps/crossPlatformBackend/src/utils/fake'
import type { FieldSpec } from '../../../../apps/crossPlatformBackend/src/utils/fake'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'

// 网络零外呼守卫（方案 §6）：纯内存生成器，守卫兜底
before(() => patchNetworkGuard({ allowLocal: true }))
after(() => restoreNetworkGuard())

test('① generateValue 空规格/null 规格回落到字符串采样', () => {
  const v1 = generateValue({} as FieldSpec)
  assert.equal(typeof v1, 'string')
  const v2 = generateValue(undefined as unknown as FieldSpec)
  assert.equal(typeof v2, 'string')
})

test('② enum 优先：命中候选之一；null/undefined 候选被过滤；全 null 回落类型生成', () => {
  const spec: FieldSpec = { enum: ['alpha', null, 'beta', undefined] }
  for (let i = 0; i < 20; i++) {
    const v = generateValue(spec)
    assert.ok(v === 'alpha' || v === 'beta', '只允许命中有效候选')
  }
  // 全 null：候选为空 → 回落 type 逻辑（number）
  const n = generateValue({ type: 'number', enum: [null, undefined] } as FieldSpec)
  assert.equal(typeof n, 'number')
})

test('③ enumAuto：数字形态指定候选数；{size} 对象形态；候选按 type 生成', () => {
  const spec: FieldSpec = { type: 'integer', enumAuto: 4, min: 0, max: 5 }
  for (let i = 0; i < 30; i++) {
    const v = generateValue(spec) as number
    assert.equal(typeof v, 'number')
    assert.ok(Number.isInteger(v), 'integer 类型自动枚举候选仍为整数')
    assert.ok(v >= 0 && v <= 5, '候选值落在 min/max 区间')
  }
  const specObj: FieldSpec = { type: 'boolean', enumAuto: { size: 2 } }
  for (let i = 0; i < 20; i++) {
    assert.equal(typeof generateValue(specObj), 'boolean')
  }
})

test('④ default：非 null/undefined 时原样返回；default:null 不生效走类型生成', () => {
  assert.equal(generateValue({ default: 'preset' } as FieldSpec), 'preset')
  assert.equal(generateValue({ default: 42 } as FieldSpec), 42)
  assert.equal(typeof generateValue({ type: 'string', default: null } as FieldSpec), 'string', 'default:null 应回落生成')
})

test('⑤ generator：注册生成器生效（email 生成字符串）', () => {
  const v = generateValue({ generator: 'email' } as FieldSpec)
  assert.equal(typeof v, 'string')
  assert.ok((v as string).length > 0)
})

test('⑥ type 分支：string/number/integer/boolean/date/uuid/object 与未知类型回落', () => {
  assert.equal(typeof generateValue({ type: 'string' } as FieldSpec), 'string')

  const num = generateValue({ type: 'number', min: 10, max: 20 } as FieldSpec) as number
  assert.equal(typeof num, 'number')
  assert.ok(num >= 10 && num <= 20, 'number 落在 min/max 区间')

  const int = generateValue({ type: 'integer', min: 3, max: 3 } as FieldSpec) as number
  assert.equal(int, 3, 'min=max=3 时整数恒为 3')

  assert.equal(typeof generateValue({ type: 'boolean' } as FieldSpec), 'boolean')

  const date = generateValue({ type: 'date' } as FieldSpec) as string
  assert.ok(!Number.isNaN(Date.parse(date)), 'date 类型为可解析 ISO 字符串')

  const uuid = generateValue({ type: 'uuid' } as FieldSpec) as string
  assert.match(uuid, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, 'uuid 符合 v4 形态')

  const obj = generateValue({ type: 'object', children: { id: { type: 'integer' } } } as FieldSpec) as Record<string, unknown>
  assert.equal(typeof obj.id, 'number', 'object 类型递归生成 children')

  assert.equal(typeof generateValue({ type: 'mystery-type' } as FieldSpec), 'string', '未知类型回落字符串采样')
})

test('⑦ generateObject：必填全填；required:false 可选字段；字符串简写与嵌套 schema 兼容写法', () => {
  // 必填字段全量出现
  const obj = generateObject({
    id: { type: 'integer', required: true },
    name: 'string', // 字符串简写 = { type: 'string' }（required !== false 视为必填）
    tag: { type: 'string', required: false }
  })
  assert.ok('id' in obj && 'name' in obj, '必填字段必须存在')
  assert.equal(typeof obj.id, 'number')
  assert.equal(typeof obj.name, 'string')
  if ('tag' in obj) {
    assert.equal(typeof obj.tag, 'string', '可选字段出现时类型正确')
  }

  // 嵌套 {type:'object', schema:{...}} 写法 → 递归生成
  const nested = generateObject({
    profile: {
      type: 'object',
      schema: { age: { type: 'integer', min: 1, max: 120 } }
    } as unknown as FieldSpec
  })
  const profile = nested.profile as Record<string, unknown>
  assert.equal(typeof profile.age, 'number')
  assert.ok((profile.age as number) >= 1 && (profile.age as number) <= 120)
})

test('⑧ generateByDataSchema：object 直返单对象；array 返回分页契约结构', () => {
  const obj = generateByDataSchema(
    { type: 'object', schema: { key: { type: 'string', default: 'kv' } } },
    5
  ) as Record<string, unknown>
  assert.equal(obj.key, 'kv', 'object 形态直接返回单个生成对象')

  // 2026-11-19 P0 拆虚假契约：分页净版 5 字段（records/total/size/current/pages），
  // 与 @zandian/contracts response.ts 对齐；MyBatis 冗余字段（orders 等）已从 mock 产物移除
  const page = generateByDataSchema(
    { type: 'array', schema: { title: 'string', count: { type: 'integer', min: 0, max: 10 } } },
    3
  ) as {
    records: Array<Record<string, unknown>>
    total: number
    size: number
    current: number
    pages: number
  }
  assert.equal(page.records.length, 3, 'records 数量 = count')
  for (const rec of page.records) {
    assert.equal(typeof rec.title, 'string')
    assert.equal(typeof rec.count, 'number')
  }
  assert.equal(page.size, 3)
  assert.equal(page.current, 1)
  assert.ok(page.total >= 3, 'total ≥ size（实现下界）')
  assert.equal(page.pages, Math.max(1, Math.ceil(page.total / 3)), 'pages 与 total/size 口径一致')
  // 冗余字段哨兵：mock 产物也必须与真实接口返回面一致，禁止回潮
  for (const banned of ['orders', 'optimizeCountSql', 'searchCount', 'maxLimit', 'countId'] as const) {
    assert.ok(!(banned in page), `分页产物不应含 MyBatis 冗余字段 ${banned}（虚假契约回潮）`)
  }
})
