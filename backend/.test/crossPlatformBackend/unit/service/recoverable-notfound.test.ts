/**
 * 可恢复 notFound 判定单测（2026-12-07 作品未识别治理）
 * 纯函数，零外呼。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'

import { analyzeRecoverable, isRecoverableNotFound } from '@/service/Share/shared/recoverableNotFound'

test('弱清洗受害者：带技术词/水印的标题判为可恢复，并给出清洗后查询词', () => {
  const cases = [
    { raw: '钢琴家 HDR', cleaned: '钢琴家' },
    { raw: 'Palmer 2021 ATVP DDP5 1 -UBWEB', cleaned: 'Palmer' },
    { raw: '冲锋车 Two Thumbs Up 2015 -AilMWeb', cleaned: '冲锋车 Two Thumbs Up' }
  ]
  for (const c of cases) {
    const r = analyzeRecoverable(c.raw)
    assert.equal(r.recoverable, true, c.raw)
    assert.equal(r.cleanedTitle, c.cleaned, c.raw)
  }
})

test('干净标题（真实 TMDB 无此作品）不可恢复——避免全量重搜', () => {
  for (const title of ['末日地堡', '诡秘之主', '飞越校园']) {
    assert.equal(isRecoverableNotFound(title), false, title)
  }
})

test('无有效搜索信号的标题不可恢复', () => {
  assert.equal(isRecoverableNotFound('HDR 4K'), false)
  assert.equal(isRecoverableNotFound('★☆★'), false)
  assert.equal(isRecoverableNotFound(''), false)
})

test('纯符号/单字标题清洗后过短不可恢复', () => {
  assert.equal(isRecoverableNotFound('G'), false)
})
