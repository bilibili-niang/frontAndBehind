/**
 * src/config/env.ts 单元测试
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 * pnpm test:unit（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/config/env.test.ts）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import {
  envSchema,
  loadEnvConfig,
  EnvValidationError
} from '../../../../apps/crossPlatformBackend/src/config/env'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'

// 网络零外呼守卫（方案 §6）：纯函数测试，守卫兜底防回归
before(() => patchNetworkGuard())
after(() => restoreNetworkGuard())

/** 合法最小环境变量样本（.env 键值均为字符串形态） */
const validEnv = {
  DATABASE_HOST: '127.0.0.1',
  DATABASE_PORT: '30033',
  DATABASE_NAME: 'demo',
  USER_NAME: 'root',
  DATABASE_PASSWORD: 'secret'
}

test('合法输入 → 返回字段类型正确（端口 coerce 为 number）', () => {
  const cfg = loadEnvConfig({ ...validEnv, PORT: '3279' })
  assert.equal(cfg.DATABASE_HOST, '127.0.0.1')
  assert.equal(cfg.DATABASE_PORT, 30033)
  assert.equal(typeof cfg.DATABASE_PORT, 'number')
  assert.equal(cfg.PORT, 3279)
  assert.equal(typeof cfg.PORT, 'number')
})

test('缺 DATABASE_PASSWORD → 报错且信息含 key 名', () => {
  const { DATABASE_PASSWORD: _omit, ...rest } = validEnv
  assert.throws(
    () => loadEnvConfig(rest),
    (err: unknown) => err instanceof EnvValidationError && err.message.includes('DATABASE_PASSWORD')
  )
})

test('必填键为纯空白 → 报错（对齐原手写 trim 校验语义）', () => {
  assert.throws(
    () => loadEnvConfig({ ...validEnv, DATABASE_HOST: '   ' }),
    (err: unknown) => err instanceof EnvValidationError && err.message.includes('DATABASE_HOST')
  )
})

test("DATABASE_PORT='abc' → 报错", () => {
  assert.throws(
    () => loadEnvConfig({ ...validEnv, DATABASE_PORT: 'abc' }),
    (err: unknown) => err instanceof EnvValidationError && err.message.includes('DATABASE_PORT')
  )
})

test('DATABASE_PORT 越界 / 非整数（0 / 65536 / 300.5）→ 报错', () => {
  for (const port of ['0', '65536', '300.5']) {
    assert.throws(
      () => loadEnvConfig({ ...validEnv, DATABASE_PORT: port }),
      (err: unknown) => err instanceof EnvValidationError && err.message.includes('DATABASE_PORT')
    )
  }
})

test('可选键缺失不报错（向后兼容：现状 .env 无 PORT/JWT_SECRET/REDIS_URL/METRICS_TOKEN）', () => {
  const cfg = loadEnvConfig({ ...validEnv })
  assert.equal(cfg.PORT, undefined)
  assert.equal(cfg.JWT_SECRET, undefined)
  assert.equal(cfg.REDIS_URL, undefined)
  assert.equal(cfg.METRICS_TOKEN, undefined)
})

test('raw 兜底透传：schema 未声明键原样保留（不破坏 env.XX 等既有读法）', () => {
  const cfg = loadEnvConfig({ ...validEnv, LEGACY_KEY: 'legacy-value' }) as Record<string, unknown>
  assert.equal(cfg.LEGACY_KEY, 'legacy-value')
})

test('envSchema 直接 parse 合法样本 → 返回结构化字段', () => {
  const parsed = envSchema.parse(validEnv)
  assert.equal(parsed.DATABASE_PORT, 30033)
  assert.equal(parsed.DATABASE_NAME, 'demo')
})

test('undefined 输入 → 视为空对象，报缺必填项', () => {
  assert.throws(
    () => loadEnvConfig(undefined),
    (err: unknown) => err instanceof EnvValidationError && err.message.includes('DATABASE_HOST')
  )
})
