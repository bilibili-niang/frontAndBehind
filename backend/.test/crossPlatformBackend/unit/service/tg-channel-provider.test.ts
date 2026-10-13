/**
 * TG 频道搜索解析单测：消息页解析 / 链接消息过滤 / SearchResult 组装 / 提链衔接
 * 运行：cd backend/apps/crossPlatformBackend && cross-env NODE_ENV=test dotenv -e .env -- tsx --test <本文件>
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseChannelMessages, messageToSearchResult } from '@/service/PanCrawl/search/tgChannelPage'
import { extractPanLinks } from '@/service/PanCrawl/search/panLinkExtractor'
import type { SearchResult } from '@/service/PanCrawl/search/types'

const PAGE_HTML = `
<div class="tgme_widget_message" data-post="Netdisk_Movies/100">
  <div class="tgme_widget_message_text js-message_text">名称：哈利·波特与魔法石 (2001) 4K HDR<br/>链接：<a href="https://pan.quark.cn/s/abc123def">夸克</a> <a href="https://www.alipan.com/s/xyz456abc">阿里</a><br/>提取码：9x2k</div>
</div>
<div class="tgme_widget_message" data-post="Netdisk_Movies/101">
  <div class="tgme_widget_message_text js-message_text">2026年10月11日 更新目录<br/>01、哥斯拉 (1954) 阿里 夸克 百度</div>
</div>
<div class="tgme_widget_message" data-post="Netdisk_Movies/102">
  <div class="tgme_widget_message_text js-message_text">纯文案消息，无链接</div>
</div>
<div class="tgme_widget_message" data-post="Netdisk_Movies/103">
  <div class="tgme_widget_message_text js-message_text">名称：长城 (2016)<br/>百度：https://pan.baidu.com/s/1abcDEF123?pwd=ab12 提取码：ab12</div>
</div>`

test('parseChannelMessages：按 data-post 分块并剥标签', () => {
  const msgs = parseChannelMessages(PAGE_HTML, 'Netdisk_Movies')
  assert.equal(msgs.length, 4)
  assert.equal(msgs[0].id, 100)
  assert.ok(msgs[0].text.includes('哈利·波特与魔法石'))
  assert.ok(msgs[0].text.includes('https://pan.quark.cn/s/abc123def'))
  assert.ok(!msgs[0].text.includes('<'))
})

test('messageToSearchResult：带链接消息转 SearchResult，无链接消息被过滤', () => {
  const msgs = parseChannelMessages(PAGE_HTML, 'Netdisk_Movies')
  const r0 = messageToSearchResult(msgs[0], 'Netdisk_Movies')
  assert.ok(r0)
  assert.equal(r0.title, '哈利·波特与魔法石 (2001) 4K HDR')
  assert.equal(r0.url, '')
  assert.ok(r0.pageHtml!.includes('pan.quark.cn'))

  // 目录帖（无真实 URL）被过滤
  assert.equal(messageToSearchResult(msgs[1], 'Netdisk_Movies'), null)
  // 纯文案被过滤
  assert.equal(messageToSearchResult(msgs[2], 'Netdisk_Movies'), null)
})

test('组装结果可被 extractPanLinks 提链（夸克/阿里/百度+提码）', () => {
  const msgs = parseChannelMessages(PAGE_HTML, 'Netdisk_Movies')
  const results = msgs
    .map((m) => messageToSearchResult(m, 'Netdisk_Movies'))
    .filter((r): r is SearchResult => !!r)
  const links = extractPanLinks(results)
  const urls = links.map((l) => l.url)
  assert.ok(urls.includes('https://pan.quark.cn/s/abc123def'))
  assert.ok(urls.includes('https://www.alipan.com/s/xyz456abc'))
  const baidu = links.find((l) => l.url.startsWith('https://pan.baidu.com'))
  assert.ok(baidu, '百度链接应被提取')
  assert.equal(baidu!.extractCode, 'ab12')
})

test('messageToSearchResult：无名称行时回退首行标题', () => {
  const r = messageToSearchResult({ id: 7, text: '某影片 4K\n夸克：https://pan.quark.cn/s/qwerty12' }, 'ch')
  assert.ok(r)
  assert.equal(r.title, '某影片 4K')
})

test('messageToSearchResult：日期目录帖（纯日期标题+带链接）被标题门槛过滤', () => {
  const r = messageToSearchResult(
    { id: 9, text: '2026年10月13日\n夸克：https://pan.quark.cn/s/datexmpl01\n百度：https://pan.baidu.com/s/datebaidu1 提取码: ab12' },
    'ch'
  )
  assert.equal(r, null)
  // 泛类词标题（短剧/合集等）同样过滤
  const r2 = messageToSearchResult({ id: 10, text: '短剧\n夸克：https://pan.quark.cn/s/shortdrama1' }, 'ch')
  assert.equal(r2, null)
})
