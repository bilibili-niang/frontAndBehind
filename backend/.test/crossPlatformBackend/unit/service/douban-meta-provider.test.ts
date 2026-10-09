/**
 * 豆瓣书籍 Provider 纯函数单测（不发真实网络请求）
 *
 * 覆盖：parseSuggestEntry（suggest 条目归一：type 过滤/字段抽取/年份校验）、
 *       doubanCoverProxyPath（doubanio 封面 → 后端代理路径改写，s→l 提质）、
 *       fnv1a32（三 provider 共享的字符串 ID 哈希：稳定性/值域）
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { parseSuggestEntry, doubanCoverProxyPath } from '@/service/Share/MetaProvider/doubanMetaProvider'
import { fnv1a32 } from '@/service/Share/MetaProvider/fnv1a'

const RAW_SANTI = {
  title: '三体',
  url: 'https://book.douban.com/subject/2567698/',
  pic: 'https://img3.doubanio.com/view/subject/s/public/s2768378.jpg',
  author_name: '刘慈欣',
  year: '2008',
  type: 'b',
  id: '2567698'
}

test('parseSuggestEntry：书籍条目归一（id/title/作者/年份/封面）', () => {
  assert.deepEqual(parseSuggestEntry(RAW_SANTI), {
    id: '2567698',
    title: '三体',
    authorName: '刘慈欣',
    year: '2008',
    pic: 'https://img3.doubanio.com/view/subject/s/public/s2768378.jpg'
  })
})

test('parseSuggestEntry：type!==b（非书籍）丢弃', () => {
  assert.equal(parseSuggestEntry({ ...RAW_SANTI, type: 'c' }), null)
})

test('parseSuggestEntry：缺 id / 缺标题丢弃；年份非四位归 null；作者可缺', () => {
  assert.equal(parseSuggestEntry({ ...RAW_SANTI, id: '' }), null)
  assert.equal(parseSuggestEntry({ ...RAW_SANTI, title: '  ' }), null)
  const badYear = parseSuggestEntry({ ...RAW_SANTI, year: 'unknown' })
  assert.equal(badYear?.year, null)
  const noAuthor = parseSuggestEntry({ ...RAW_SANTI, author_name: '' })
  assert.equal(noAuthor?.authorName, null)
})

test('doubanCoverProxyPath：s 尺寸封面 → 后端代理路径并提升为 l 大图', () => {
  assert.equal(
    doubanCoverProxyPath('https://img3.doubanio.com/view/subject/s/public/s2768378.jpg'),
    '/api/share/douban-image/view/subject/l/public/s2768378.jpg'
  )
})

test('doubanCoverProxyPath：img1/img9 分片 host 均识别；已是 l 尺寸保持 l', () => {
  assert.equal(
    doubanCoverProxyPath('https://img1.doubanio.com/view/subject/s/public/s123.jpg'),
    '/api/share/douban-image/view/subject/l/public/s123.jpg'
  )
  assert.equal(
    doubanCoverProxyPath('https://img9.doubanio.com/view/subject/l/public/s123.jpg'),
    '/api/share/douban-image/view/subject/l/public/s123.jpg'
  )
})

test('doubanCoverProxyPath：契约外输入（非 doubanio 域/异常路径/空值）返回 null——不透传必裂图的原始 URL', () => {
  assert.equal(doubanCoverProxyPath('https://evil.com/view/subject/s/public/s1.jpg'), null)
  assert.equal(doubanCoverProxyPath('https://img3.doubanio.com/other/path.jpg'), null)
  assert.equal(doubanCoverProxyPath(null), null)
  assert.equal(doubanCoverProxyPath(''), null)
})

test('fnv1a32：同输入稳定复现、值域为 32 位无符号正数、不同 ID 不碰撞', () => {
  assert.equal(fnv1a32('2567698'), fnv1a32('2567698'))
  for (const id of ['2567698', 'B07H8F5XYZ', 'abcdef12345']) {
    const h = fnv1a32(id)
    assert.ok(Number.isInteger(h) && h > 0 && h <= 0xffffffff, `哈希应为 32 位正整数: ${h}`)
  }
  const seen = new Set(['2567698', '3066477', '5363767', '1474773', '35051813'].map(fnv1a32))
  assert.equal(seen.size, 5, '五个不同 subject id 不应哈希碰撞')
})
