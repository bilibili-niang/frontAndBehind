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

test('B 类非影视：资源包分发特征在两条通道均拒绝（2026-12-08）', () => {
  // 12-08 盲区试刮错配 8 条中带分发特征的 6 条（生产 matched 1200 条此类特征命中 0）
  const resourcePacks = [
    '【PC+安卓】星露谷物语 最新版v1 中文联机版 +神器+300个MOD【2.7G】',
    '侠盗猎车手:罪恶都市 v1重制中文版 Windows 【9.1G】',
    '暗黑破坏神2：重制版|v1.6|官方中文|Diablo II: Resurrected|暗黑破坏神2：狱火重生 28GB',
    '夸克网盘TV版2.8.1537 8MB',
    'DeepSeek 资料大全（25年本地部署+使用技巧+清华大学公开课30GB）',
    '【手机+电脑】定制专版 WPS Office永久激活版分享，去广告去更新纯净版12.82.18205【1.8GB】'
  ]
  for (const title of resourcePacks) {
    assert.equal(isRecoverableNotFound(title), false, `recoverable 应拒: ${title}`)
    assert.equal(isBlindspotNotFound(title), false, `blindspot 应拒: ${title}`)
  }
})

test('B 类治理不误伤：真影视标题（含集数/前缀/技术噪声）仍可进重刮通道', () => {
  // 弱信号"集数+完结"不纳入拦截：matched 中有真影视 `古墓丽影 8集全 第1季`
  // 它带"第1季"属带噪声通道（cleanSearchQuery 剥季词），关键是没被 RESOURCE_PACKAGE 误拒
  for (const title of ['古墓丽影：劳拉 克劳馥传奇 8集全 第1季', 'G 古墓丽影 8集全 第1季']) {
    assert.equal(isRecoverableNotFound(title), true, `资源特征误拒真影视: ${title}`)
  }
  // 带噪声通道既有行为不变
  for (const title of ['钢琴家 HDR', 'Palmer 2021 ATVP DDP5 1 -UBWEB']) {
    assert.equal(isRecoverableNotFound(title), true, title)
  }
})
