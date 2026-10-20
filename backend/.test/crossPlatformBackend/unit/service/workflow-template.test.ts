/**
 * Workflow 模板插值器单测（2026-10-19 S2）
 * 覆盖：点路径解析（含下标）、整串引用保类型、字符串内替换、严格模式未命中抛错、config 深插值
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { resolvePath, interpolateValue, interpolateText, interpolateConfig } from '../../../../apps/crossPlatformBackend/src/service/Workflow/utils/template'

const SCOPE = {
  a: { b: { c: 'hello' } },
  list: [{ title: 'x' }, { title: 'y' }],
  n: 42,
  obj: { k: 1 },
  nil: null
}

test('resolvePath 点路径与下标', () => {
  assert.equal(resolvePath(SCOPE, 'a.b.c'), 'hello')
  assert.equal(resolvePath(SCOPE, 'list[1].title'), 'y')
  assert.equal(resolvePath(SCOPE, 'list.0.title'), 'x')
  assert.equal(resolvePath(SCOPE, 'n'), 42)
  assert.equal(resolvePath(SCOPE, 'a.b.miss'), undefined)
  assert.equal(resolvePath(SCOPE, 'nil.x'), undefined)
})

test('interpolateValue 整串引用保原始类型', () => {
  assert.equal(interpolateValue('{{a.b.c}}', { scope: SCOPE }), 'hello')
  assert.deepEqual(interpolateValue('{{list}}', { scope: SCOPE }), SCOPE.list)
  assert.deepEqual(interpolateValue('{{obj}}', { scope: SCOPE }), { k: 1 })
  assert.equal(interpolateValue('{{n}}', { scope: SCOPE }), 42)
})

test('interpolateValue 字符串内替换（对象 JSON 串化、null 空串）', () => {
  assert.equal(interpolateValue('值={{n}}，名={{a.b.c}}', { scope: SCOPE }), '值=42，名=hello')
  assert.equal(interpolateValue('x{{nil}}y', { scope: SCOPE }), 'xy')
  assert.equal(interpolateValue('o={{obj}}', { scope: SCOPE }), 'o={"k":1}')
})

test('interpolateValue 严格模式未命中抛错 / 非严格保留原文', () => {
  assert.throws(() => interpolateValue('{{nope.deep}}', { scope: SCOPE }), /未命中/)
  assert.equal(interpolateValue('{{nope.deep}}', { scope: SCOPE, strict: false }), '{{nope.deep}}')
})

test('interpolateText 恒返回字符串', () => {
  assert.equal(interpolateText('{{n}}', SCOPE), '42')
})

test('interpolateConfig 深插值且不改入参', () => {
  const cfg = { url: 'http://x/{{a.b.c}}', count: 3, plain: 'zzz' }
  const out = interpolateConfig(cfg, SCOPE)
  assert.equal(out.url, 'http://x/hello')
  assert.equal(out.count, 3)
  assert.deepEqual(cfg, { url: 'http://x/{{a.b.c}}', count: 3, plain: 'zzz' })
})
