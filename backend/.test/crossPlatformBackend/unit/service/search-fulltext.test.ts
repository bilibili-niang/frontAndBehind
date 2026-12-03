/**
 * 搜索关键词 FULLTEXT 条件单测（2026-12-03 性能优化）
 *
 * 覆盖：
 *   ① 长词（≥2 字符）走 ngram FULLTEXT 短语 MATCH（4~6s → ~30ms）
 *   ② 单字符降级 LIKE（ngram token_size=2 无法成词，MATCH 会漏结果）
 *   ③ SQL 注入字符转义（单引号/反斜杠/双引号）
 *   ④ 空关键词返回空条件
 *
 * 运行：tsx --test ../../.test/crossPlatformBackend/unit/service/search-fulltext.test.ts
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Op } from 'sequelize'

import { buildKeywordMatch, buildKeywordCondition } from '../../../../apps/crossPlatformBackend/src/service/Share/ShareService/query'

/** 取 literal 的 SQL 文本（Sequelize Literal 实例 .val） */
function sqlOf(l: any): string {
  return String(l?.val ?? l)
}

test('① 长词（中/英/混合）走 FULLTEXT 短语 MATCH', () => {
  for (const kw of ['电影', '黑镜', '流浪地球', 'movie', 'ab', '黑镜 movie']) {
    const l = buildKeywordMatch(kw)
    assert.ok(l, `应生成 MATCH: ${kw}`)
    const sql = sqlOf(l)
    assert.match(sql, /MATCH\(`share`\.`title`, `share`\.`originalTitle`\) AGAINST \('"[^"]+"' IN BOOLEAN MODE\)/)
    assert.ok(sql.includes(`"${kw}"`), `短语包裹关键词: ${kw} → ${sql}`)
  }
})

test('② 单字符 / 空串降级：返回 null（由 buildKeywordCondition 走 LIKE）', () => {
  for (const kw of ['', '  ', 'a', '电', '1']) {
    assert.equal(buildKeywordMatch(kw), null, `应降级: ${JSON.stringify(kw)}`)
  }
})

test('②b 单字符条件走 LIKE 双分支（保持原语义，不漏结果）', () => {
  const cond = buildKeywordCondition('a')
  assert.ok(cond[Op.or], '单字符应有 Op.or LIKE 分支')
  const or = cond[Op.or] as any[]
  assert.equal(or.length, 2)
  assert.equal(or[0].title[Op.like], '%a%')
  assert.equal(or[1]['tmdbMeta.originalTitle'][Op.like], '%a%')
})

test('③ 注入字符转义：单引号/反斜杠转义，双引号替换为空格（短语闭合防护）', () => {
  const sql = sqlOf(buildKeywordMatch("电影' OR 1=1 --")!)
  assert.ok(sql.includes('电影\\\' OR 1=1 --'), `单引号应转义: ${sql}`)
  assert.ok(!sql.includes("'\"电影'"), '短语内单引号不得提前闭合 SQL 字面量')

  const bs = sqlOf(buildKeywordMatch('a\\b')!)
  assert.ok(bs.includes('a\\\\b'), `反斜杠应转义: ${bs}`)

  const dq = sqlOf(buildKeywordMatch('电影"黑镜')!)
  assert.ok(dq.includes('电影 黑镜'), `双引号应替换为空格: ${dq}`)
  assert.equal((dq.match(/"/g) || []).length, 2, '仅短语包裹的一对双引号')
})

test('④ 空关键词返回空条件', () => {
  assert.deepEqual(buildKeywordCondition(''), {})
  assert.deepEqual(buildKeywordCondition('   '), {})
})

test('⑤ 长词条件走 Op.and（不与 publicScope 的 Op.or 冲突）', () => {
  const cond = buildKeywordCondition('电影')
  assert.ok(cond[Op.and], '长词应挂 Op.and')
  assert.ok(!cond[Op.or], '长词不应有 Op.or（避免覆盖 publicScope 的 hasTree 门槛）')
})
