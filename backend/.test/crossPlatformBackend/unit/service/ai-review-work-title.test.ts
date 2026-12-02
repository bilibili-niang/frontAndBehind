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
