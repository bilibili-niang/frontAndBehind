/**
 * TG 解析真源单测（不连 DB）
 *
 * 2026-10-27 收敛后监听线（parseResource）与搜索线（messageToSearchResult）共用
 * parseChannelMessages——重点回归收敛前监听线的缺陷：锚文本形态网盘链接
 * （<a href="...">夸克</a>）剥标签即丢（tgChannelPage href 回拼修复未同步监听线）。
 * 需求：.docs/10-27/TG解析合并与平台注册表收敛方案.md §3.1
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  parseChannelMessages,
  parseResource,
  messageToSearchResult,
  extractResourceName,
  INVALID_NAME_WORDS
} from '@/service/PanCrawl/search/tgChannelPage'

const CHANNEL = 'Netdisk_Movies'

/** t.me/s 页面消息块（锚文本形态：链接在 <a> 标签内，正文只有平台名） */
const ANCHOR_HTML = `<div data-post="${CHANNEL}/101">
  <div class="tgme_widget_message_text">名称：海平面上升<br>
  <a href="https://pan.quark.cn/s/abc123">夸克</a>
  提取码：ab12</div></div>`

/** 常规形态：平台前缀 + 裸链接 + 显式提取码行 */
const PLAIN_HTML = `<div data-post="${CHANNEL}/102">
  <div class="tgme_widget_message_text">名称：旧单车<br>百度：https://pan.baidu.com/s/1xyz?pwd=cc34<br>提取码：cc34</div></div>`

test('parseChannelMessages：锚文本 href 回拼（收敛前监听线丢链接的场景）', () => {
  const msgs = parseChannelMessages(ANCHOR_HTML, CHANNEL)
  assert.equal(msgs.length, 1)
  assert.equal(msgs[0].id, 101)
  // href 拼回文本尾部：平台名与 URL 分行也应被 parseResource 命中（[：:]?\s* 吞换行）
  assert.ok(msgs[0].text.includes('https://pan.quark.cn/s/abc123'))
})

test('parseResource：锚文本形态消息可提取链接与提取码（监听线缺陷修复证明）', () => {
  const [msg] = parseChannelMessages(ANCHOR_HTML, CHANNEL)
  const parsed = parseResource(msg.text)
  assert.ok(parsed, '锚文本消息应产出结构化资源')
  assert.equal(parsed!.name, '海平面上升')
  assert.equal(parsed!.links.length, 1)
  // 回退路径 platform=平台枚举值（域名识别）；下游 persistResource 只消费 url
  assert.equal(parsed!.links[0].platform, 'QUARK')
  assert.equal(parsed!.links[0].url, 'https://pan.quark.cn/s/abc123')
  assert.equal(parsed!.code, 'ab12')
})

test('parseResource：常规「平台: URL」形态回归不变', () => {
  const [msg] = parseChannelMessages(PLAIN_HTML, CHANNEL)
  const parsed = parseResource(msg.text)
  assert.ok(parsed)
  assert.equal(parsed!.links[0].platform, '百度')
  // parseResource 保留原始 URL（含 query）；去 query/规范化由下游 persistResource 链路做
  assert.equal(parsed!.links[0].url, 'https://pan.baidu.com/s/1xyz?pwd=cc34')
  assert.equal(parsed!.code, 'cc34')
})

test('parseResource：有名称行且命中非法名（日期/泛词）→ 过滤（INVALID 收敛后仍生效）', () => {
  const html = `<div data-post="${CHANNEL}/103">
    <div class="tgme_widget_message_text">名称：2026年10月27日<br>夸克：https://pan.quark.cn/s/dir999</div></div>`
  const [msg] = parseChannelMessages(html, CHANNEL)
  assert.equal(parseResource(msg.text), null, '名称行命中日期目录帖应被过滤')
  assert.ok(INVALID_NAME_WORDS.has('电视剧'), 'INVALID 词表应可导出复用')
})

test('parseResource：无名称行的日期首行帖维持历史放行语义（name=null 回退频道名，不过滤）', () => {
  // 收敛前监听线即如此：过滤守卫为 name &&（有名称行才判非法）——本用例锁定该语义防回归
  const html = `<div data-post="${CHANNEL}/104">
    <div class="tgme_widget_message_text">2026年10月27日<br>夸克：https://pan.quark.cn/s/dir999</div></div>`
  const [msg] = parseChannelMessages(html, CHANNEL)
  const parsed = parseResource(msg.text)
  assert.ok(parsed, '无名称行不应触发过滤（历史语义）')
  assert.equal(parsed!.name, null)
})

test('messageToSearchResult：搜索线对锚文本消息同样可入搜索结果', () => {
  const [msg] = parseChannelMessages(ANCHOR_HTML, CHANNEL)
  const sr = messageToSearchResult(msg, CHANNEL)
  assert.ok(sr, '锚文本消息应产出 SearchResult')
  assert.equal(sr!.title, '海平面上升')
  assert.equal(sr!.url, '', '顶层 url 留空，链接由 extractPanLinks 从 pageHtml 提取')
})

test('extractResourceName：名称行缺失返回 null', () => {
  assert.equal(extractResourceName('无名称行文本'), null)
  assert.equal(extractResourceName('名称：有名称行'), '有名称行')
})
