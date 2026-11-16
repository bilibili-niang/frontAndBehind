/**
 * isBeijingWeekend 单测（2026-11-16 审查修复 #4：非交易日判定改周末口径）
 *
 * 重点钉住「北京周一凌晨 = UTC 周日」的时区坑：用 T12:00:00Z 正午锚定日历日，
 * 若误写成 T00:00:00+08:00 再 getUTCDay，本组用例会全红。
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm exec tsx --test ../../.test/crossPlatformBackend/unit/market/beijingDate.test.ts
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isBeijingWeekend } from '../../../../apps/crossPlatformBackend/src/service/Workflow/utils/beijingDate'

test('工作日（周一~周五）→ false', () => {
  assert.equal(isBeijingWeekend('2026-11-16'), false) // 周一
  assert.equal(isBeijingWeekend('2026-11-13'), false) // 周五
  assert.equal(isBeijingWeekend('2026-11-11'), false) // 周三
})

test('周末 → true', () => {
  assert.equal(isBeijingWeekend('2026-11-14'), true) // 周六
  assert.equal(isBeijingWeekend('2026-11-15'), true) // 周日
})

test('跨年边界日期不漂移', () => {
  assert.equal(isBeijingWeekend('2027-01-01'), false) // 周五
  assert.equal(isBeijingWeekend('2027-01-02'), true) // 周六
  assert.equal(isBeijingWeekend('2026-12-31'), false) // 周四
})
