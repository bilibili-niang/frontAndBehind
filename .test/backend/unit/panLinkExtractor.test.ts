/**
 * panLinkExtractor 单元测试：正文配对提码（2026-09-08 百度缺码根因修复）
 *
 * 运行：cd backend/apps/crossPlatformBackend && npx tsx --test ../../../.test/backend/unit/panLinkExtractor.test.ts
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  extractPanLinks,
  extractCodeAroundIndex,
  extractExtractCodeFromUrl
} from '../../../backend/apps/crossPlatformBackend/src/service/PanCrawl/search/panLinkExtractor'
import type { SearchResult } from '../../../backend/apps/crossPlatformBackend/src/service/PanCrawl/search/types'

const makeResult = (over: Partial<SearchResult>): SearchResult => ({
  title: '',
  url: '',
  snippet: '',
  ...over
})

test('query 形态 pwd= 提码（既有行为回归）', () => {
  const links = extractPanLinks([
    makeResult({ snippet: 'https://pan.baidu.com/s/1abc123?pwd=ab12' })
  ])
  assert.equal(links.length, 1)
  assert.equal(links[0].extractCode, 'ab12')
})

test('正文形态：链接在前提取码在后（snippet 线）', () => {
  const links = extractPanLinks([
    makeResult({ snippet: '资源链接：https://pan.baidu.com/s/1abc123 提取码：ab12 收藏备用' })
  ])
  assert.equal(links.length, 1)
  assert.equal(links[0].extractCode, 'ab12')
})

test('正文形态：提取码在链接前（码先链接后）', () => {
  const links = extractPanLinks([
    makeResult({ snippet: '提取码：x9zq\n百度网盘：https://pan.baidu.com/s/1abcdEFG 击穿天际' })
  ])
  assert.equal(links.length, 1)
  assert.equal(links[0].extractCode, 'x9zq')
})

test('正文形态变体：访问码 / 取件码 / 密码 / pwd= 正文写法', () => {
  for (const [text, expected] of [
    ['访问码：7k2m https://pan.baidu.com/s/1aaaaaaa', '7k2m'],
    ['取件码：8864，链接 https://pan.baidu.com/s/1aaaaaaa', '8864'],
    ['密码: qwer1234 https://pan.baidu.com/s/1aaaaaaa', 'qwer1234'],
    ['https://pan.baidu.com/s/1aaaaaaa?&pwd=mn56 提取码：mn56', 'mn56']
  ] as const) {
    const links = extractPanLinks([makeResult({ snippet: text })])
    assert.equal(links.length, 1, text)
    assert.equal(links[0].extractCode, expected, text)
  }
})

test('page_html 线正文提码（uapi fetch_full 场景）', () => {
  const links = extractPanLinks([
    makeResult({
      title: '纸钞屋 4K',
      url: 'https://example.com/post/1',
      pageHtml: '网盘直达 https://pan.baidu.com/s/1pageHtml 提取码：pl9k 更多资源'
    })
  ])
  assert.equal(links.length, 1)
  assert.equal(links[0].source, 'page_html')
  assert.equal(links[0].extractCode, 'pl9k')
})

test('聚合页多资源混排：就近配对，百度拿自己的码，夸克不提正文码', () => {
  const links = extractPanLinks([
    makeResult({
      snippet:
        '夸克网盘：https://pan.quark.cn/s/2quarkaa 提取码：qq11\n百度网盘：https://pan.baidu.com/s/1baiduAA 提取码：bb22'
    })
  ])
  assert.equal(links.length, 2)
  const quark = links.find(l => l.url.includes('pan.quark.cn'))!
  const baidu = links.find(l => l.url.includes('pan.baidu.com'))!
  assert.equal(quark.extractCode, null, '夸克免码平台不做正文配对')
  assert.equal(baidu.extractCode, 'bb22', '百度应取距自己最近的码')
})

test('同一行双百度链接：各自取链接后的码，不串前一条的码', () => {
  const links = extractPanLinks([
    makeResult({
      snippet:
        'https://pan.baidu.com/s/1firstAA01 提取码：aa11 https://pan.baidu.com/s/1secondBB 提取码：bb22'
    })
  ])
  assert.equal(links.length, 2)
  const first = links.find(l => l.url.includes('1firstAA01'))!
  const second = links.find(l => l.url.includes('1secondBB'))!
  assert.equal(first.extractCode, 'aa11')
  assert.equal(second.extractCode, 'bb22', '第二个链接前面是邻居的码 aa11，应取自己链接后的 bb22')
})

test('窗外码不误配：220 字半径之外返回 null', () => {
  const far = '提取码：ab12'.padEnd(300, '远') + 'https://pan.baidu.com/s/1faraway01'
  const links = extractPanLinks([makeResult({ snippet: far })])
  assert.equal(links.length, 1)
  assert.equal(links[0].extractCode, null)
})

test('无任何码形态 → extractCode 为 null', () => {
  const links = extractPanLinks([
    makeResult({ snippet: '好资源 https://pan.baidu.com/s/1nocode00 快来' })
  ])
  assert.equal(links.length, 1)
  assert.equal(links[0].extractCode, null)
})

test('markdown 链接尾巴剥离后仍能就近提码', () => {
  const links = extractPanLinks([
    makeResult({ snippet: '[点我下载](https://pan.baidu.com/s/1mdlinks 提取码：md12) 说明文字' })
  ])
  assert.equal(links.length, 1)
  assert.equal(links[0].extractCode, 'md12')
})

test('extractCodeAroundIndex 直测：窗内就近、窗外为空', () => {
  const text = '前垫前垫 https://pan.baidu.com/s/1directAA 提取码：ab12 提取码：zz99'
  // URL 在 index 5 处开始（"前垫前垫 "5 字符）
  assert.equal(extractCodeAroundIndex(text, 5, 32), 'ab12')
  assert.equal(extractCodeAroundIndex('码距离很远的场景' + '远'.repeat(260) + '提取码：ab12', 0, 10), null)
})

test('extractExtractCodeFromUrl：normalize 后的 URL 恒为 null（凭据已剥）', () => {
  assert.equal(extractExtractCodeFromUrl('https://pan.baidu.com/s/1abc123'), null)
  assert.equal(extractExtractCodeFromUrl('https://pan.baidu.com/s/1abc123?pwd=ab12'), 'ab12')
})
