/**
 * 可恢复 notFound 判定单测（2026-12-07 作品未识别治理）
 * 纯函数，零外呼。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'

import { analyzeBlindspot, analyzeRecoverable, isBlindspotNotFound, isRecoverableNotFound } from '@/service/Share/shared/recoverableNotFound'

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

test('无噪声盲区：干净影视名（含排序前缀/集号）判为盲区', () => {
  for (const title of ['北京人在纽约', '破晓东方 18 Tacit0924', '像乌鸦一样思考ThinkLikeaCrow', '鸡毛飞上天', '模仿游戏']) {
    const r = analyzeBlindspot(title)
    assert.equal(r.blindspot, true, `${title}: ${r.reason}`)
    assert.equal(isBlindspotNotFound(title), true, title)
  }
})

test('无噪声盲区：带噪声标题不重复进盲区（归 recoverable 通道）', () => {
  for (const title of ['钢琴家 HDR', 'Palmer 2021 ATVP DDP5 1 -UBWEB']) {
    assert.equal(isRecoverableNotFound(title), true, title)
    assert.equal(isBlindspotNotFound(title), false, title)
  }
})

test('无噪声盲区：明确非影视标记 / 无信号标题排除', () => {
  for (const title of ['有声小说《无人生还》阿加莎克里斯蒂', '某剧 AI短剧 完整版', 'Excel 教程', '广播剧 第一季']) {
    assert.equal(isBlindspotNotFound(title), false, title)
  }
  assert.equal(isBlindspotNotFound('HDR 4K'), false)
  assert.equal(isBlindspotNotFound('G'), false)
  assert.equal(isBlindspotNotFound(''), false)
})

test('无噪声盲区：合集/系列标题排除（单作品绑定不适用），但不误伤分集标题', () => {
  for (const title of ['漫威宇宙合集', '人人影视600部电影珍藏', '星驰系列58部电影合集', '007系列詹姆斯邦德']) {
    assert.equal(isBlindspotNotFound(title), false, title)
  }
  // 分集/单季/多季合集标题仍应进盲区（离线试刮 77 条精确命中中此类占比高）
  for (const title of ['破晓东方 18 Tacit0924', '北京人在纽约', '1-3季全+圣诞特辑 英剧']) {
    assert.equal(isBlindspotNotFound(title), true, title)
  }
})

test('盲区与 recoverable 两条通道互斥（同一标题不会双计）', () => {
  for (const title of ['北京人在纽约', '钢琴家 HDR', '有声小说《无人生还》', 'HDR 4K']) {
    const a = isRecoverableNotFound(title)
    const b = isBlindspotNotFound(title)
    assert.equal(a && b, false, `${title} 同时进入两条通道`)
  }
})
