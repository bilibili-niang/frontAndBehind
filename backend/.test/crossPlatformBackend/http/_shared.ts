/**
 * http 层共享工具（Wave2 test-http 代理私有，仅 http/ 目录内使用）
 *
 * - guardHooks()：统一的 before/after 钩子（网络守卫 + log4js 收尾），
 *   对齐 Wave1 示范 health.test.ts 的形态，避免 40 个测试文件重复样板；
 * - fakeId()：t14d_ 前缀假 ID（路由参数占位，不与真实数据冲突）；
 * - assertEnvelope()：统一响应契约 { code, success, msg, data } 宽松断言。
 *
 * 网络守卫口径（lead 指令）：allowLocal 放行 supertest 本地回环，
 * allowHosts 放行远程测试库主机（DATABASE_HOST=122.51.117.18）——其余外呼一律拦截。
 */
import log4js from 'log4js'
import { patchNetworkGuard, restoreNetworkGuard } from '../helpers/no-network'
import { TEST_DATA_PREFIX } from '../helpers/db'

/** 统一 before/after 钩子（每个测试文件调用一次） */
export function guardHooks(): { onBefore: () => void; onAfter: () => Promise<void> } {
  return {
    onBefore: () => {
      patchNetworkGuard({
        allowLocal: true,
        allowHosts: [process.env.DATABASE_HOST].filter((h): h is string => Boolean(h))
      })
    },
    onAfter: async () => {
      restoreNetworkGuard()
      try {
        await log4js.shutdown()
      } catch {
        // ignore：log4js 文件流关闭失败不影响测试结论
      }
    }
  }
}

/** 假 ID 生成：t14d_ 前缀 + 唯一后缀，用作路由参数占位（绝不命中真实数据） */
export function fakeId(prefix = 'id'): string {
  return `${TEST_DATA_PREFIX}fake_${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
}

/** 数字型假 ID（自增主键路由占位，取远超真实数据范围的值） */
export const FAKE_NUMERIC_ID = 2147483000

/**
 * 实测口径（probe-errors.ts 探测固定，2026-11-06）：
 * koa-swagger-decorator 的 zod 参数校验失败 → HTTP 400 + 空 body，且校验先于鉴权中间件
 * （401 分支必须带合法参数才能触发 jwtMust）。
 */
export const ZOD_FAIL_STATUS = 400

/** 断言"参数校验拒绝"形态：HTTP 400 + 空 body（koa-swagger-decorator 既有契约） */
export function assertZodFail(res: { status: number }): void {
  assert.equal(res.status, ZOD_FAIL_STATUS, `缺参应 ${ZOD_FAIL_STATUS}（zod 拒绝形态），实际 ${res.status}`)
}

/** 统一响应契约宽松断言：四个字段必须存在（data 允许为 null） */
export function assertEnvelope(body: unknown): void {
  const b = body as { code?: unknown; success?: unknown; msg?: unknown; data?: unknown }
  assert.ok('code' in b, '响应必须有 code 字段')
  assert.ok('success' in b, '响应必须有 success 字段')
  assert.ok('msg' in b, '响应必须有 msg 字段')
  assert.ok('data' in b, '响应必须有 data 字段')
}

// assert 单独 re-export，省去每个文件的重复 import 行
import assert from 'node:assert/strict'
export { assert }
