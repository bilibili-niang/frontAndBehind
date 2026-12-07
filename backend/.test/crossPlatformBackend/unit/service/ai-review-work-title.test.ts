/**
 * works 识别名查询词净化单测（2026-12-02 特殊符号识别失真治理）
 *
 * 覆盖生产失败样本与构造样本：零宽字符 / 装饰符 / 防爬插入字母 / 画质扩展名噪声 /
 * 分享标题兜底。纯函数，零外呼。
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   tsx --test ../../.test/crossPlatformBackend/unit/service/ai-review-work-title.test.ts
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'

import { normalizeWorkQueryTitle } from '@/service/Share/AiReviewService/enrich'
import { cleanSearchQuery } from '@/service/Share/ItemAutoMatchService/cleanTitle'

test('生产失败样本：脏 works 标题信号不足时用分享标题兜底', () => {
  assert.equal(normalizeWorkQueryTitle('Zte五 4K.mp4', '抓特务'), '抓特务')
  assert.equal(normalizeWorkQueryTitle('8-28-zhua 4K_HDR_60.mp4', '抓特务'), '抓特务')
})

test('生产样本：中缀/前缀单字母插入被 cleanName 剥掉后保留有效片名', () => {
  assert.equal(normalizeWorkQueryTitle('Y一念永恒', '一念永恒'), 'y一念永恒')
})

test('构造样本：零宽字符必须删除而非替换为空格', () => {
  assert.equal(normalizeWorkQueryTitle('纸\u200B钞\u200D屋', ''), '纸钞屋')
})

test('构造样本：装饰符与画质后缀被剥离', () => {
  assert.equal(normalizeWorkQueryTitle('鬼灭★之刃', ''), '鬼灭之刃')
  assert.equal(normalizeWorkQueryTitle('「鬼灭之刃」', ''), '鬼灭之刃')
  assert.equal(normalizeWorkQueryTitle('【独家】鬼灭之刃【4K国语】', ''), '鬼灭之刃')
})

test('生产未识别样本：版本/特辑/字幕文本后缀不污染搜索词', () => {
  assert.equal(normalizeWorkQueryTitle('这个杀手不太冷 导演剪辑版', '这个杀手不太冷'), '这个杀手不太冷')
  assert.equal(normalizeWorkQueryTitle('银翼杀手 导演剪辑版', '银翼杀手'), '银翼杀手')
  assert.equal(normalizeWorkQueryTitle('动物兄弟 第一季 字幕文本', '动物兄弟'), '动物兄弟')
  assert.equal(normalizeWorkQueryTitle('王冠之心OL 豪华版 V2.0.7', '王冠'), '王冠之心')
})

test('合法混合片名：哆啦A梦不能被防爬规则误剥', () => {
  assert.equal(normalizeWorkQueryTitle('哆啦A梦剧场版 合集', '哆啦A梦剧场版'), '哆啦A梦剧场版')
})

test('英文片名：无中文兜底时保留拉丁标题', () => {
  assert.equal(normalizeWorkQueryTitle('Breaking.Bad.2008.1080p.mkv', ''), 'breaking bad')
})

test('空输入不抛错', () => {
  assert.equal(normalizeWorkQueryTitle('', ''), '')
  assert.equal(normalizeWorkQueryTitle('★☆★', ''), '')
})

// 2026-12-07 作品未识别治理：cleanName 不剥技术词/站点水印/HTML实体/拉丁重音，
// 导致「钢琴家 HDR」整串送 TMDB 必空 → 条目创建即 notFound 且永不重搜。
test('生产未识别样本：技术词与站点水印被剥离后查询词可命中 TMDB', () => {
  assert.equal(normalizeWorkQueryTitle('钢琴家 HDR', ''), '钢琴家')
  assert.equal(normalizeWorkQueryTitle('Palmer 2021 ATVP DDP5 1 -UBWEB', ''), 'palmer')
  assert.equal(normalizeWorkQueryTitle('冲锋车 Two Thumbs Up 2015 -AilMWeb', ''), '冲锋车 two thumbs up')
  assert.equal(normalizeWorkQueryTitle('热泪伤痕 Dolores Claiborne 1995 -CSWEB', ''), '热泪伤痕 dolores claiborne')
  assert.equal(normalizeWorkQueryTitle('普通人 Ordinary Person 2017 Viu -ZmWeb', ''), '普通人 ordinary person viu')
})

test('生产未识别样本：HTML 实体解码后不污染查询词', () => {
  assert.equal(normalizeWorkQueryTitle("别放手 Don&#39;t Let Go", ''), "别放手 don let go")
  assert.equal(normalizeWorkQueryTitle("女巫斗恶龙 The Shamer&#39;s Daughter", ''), '女巫斗恶龙 the shamer daughter')
})

test('生产未识别样本：拉丁重音 ASCII 化，避免 cleanName 切碎片名', () => {
  // 「Cidade Invisível」原名带 í，切碎成「invis vel」TMDB 0 命中；ASCII 化后可命中
  assert.equal(normalizeWorkQueryTitle('看不见的城市 Cidade Invisível 第1季', ''), '看不见的城市 cidade invisivel')
})

test('cleanSearchQuery 保留中英双语主体、只剥噪声（与 cleanTitle 的分工）', () => {
  assert.equal(cleanSearchQuery('冲锋车 Two Thumbs Up 2015 -AilMWeb'), '冲锋车 Two Thumbs Up')
  assert.equal(cleanSearchQuery('钢琴家 HDR'), '钢琴家')
  // 2026-12-07 补强：季词是 TMDB 搜索噪声（「末日地堡 第3季」整串 0 命中，剥后命中）
  assert.equal(cleanSearchQuery('末日地堡 第3季'), '末日地堡')
})

test('2026-12-07 补强：季词清洗与 cleanTitle 共用单一真源，无残留', () => {
  assert.equal(cleanSearchQuery('看不见的城市 Cidade Invisível 第1季'), '看不见的城市 Cidade Invisivel')
  assert.equal(cleanSearchQuery('死前欲望清单 HDR 第1季'), '死前欲望清单')
  assert.equal(cleanSearchQuery('七人的复活 第2季'), '七人的复活')
  // 季集区间也走同一真源
  assert.equal(cleanSearchQuery('惊声尖笑 第1-5季'), '惊声尖笑')
})

test('2026-12-07 补强：中文技术词入共享词表（杜比视界等）', () => {
  assert.equal(cleanSearchQuery('钢琴家 HDR 杜比视界'), '钢琴家')
  assert.equal(cleanSearchQuery('黑豹2 杜比全景声'), '黑豹2')
})
