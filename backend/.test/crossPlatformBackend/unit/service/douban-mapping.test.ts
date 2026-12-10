import test from 'node:test'
import assert from 'node:assert/strict'
import {
  parseSuggestEntry,
  parseFilmSuggestEntry,
  doubanCoverProxyPath,
  doubanDetailToMeta,
  buildCreditsFromDouban
} from '@/service/Share/MetaProvider/doubanMetaProvider'

test('书籍 suggest 归一：type=b，id 字符串保留，封面转代理', () => {
  const e = parseSuggestEntry({
    title: '三体', type: 'b', id: '2567698', author_name: '刘慈欣', year: '2008',
    pic: 'https://img3.doubanio.com/view/subject/s/public/s2768378.jpg'
  })
  assert.ok(e)
  assert.equal(e!.id, '2567698')
  assert.equal(e!.mediaType, 'book')
  assert.equal(e!.authorName, '刘慈欣')
  assert.equal(e!.year, '2008')
  assert.equal(e!.posterPath, '/api/share/douban-image/view/subject/l/public/s2768378.jpg')
})

test('书籍 suggest 拒绝非书籍条目/缺字段', () => {
  assert.equal(parseSuggestEntry({ type: 'movie', id: '1', title: 'x' }), null)
  assert.equal(parseSuggestEntry({ type: 'b', id: '', title: 'x' }), null)
  assert.equal(parseSuggestEntry({ type: 'b', id: '1', title: '' }), null)
})

test('影视 suggest 归一：movie/tv，img 走 photo 代理路径', () => {
  const m = parseFilmSuggestEntry({
    title: '流浪地球2', type: 'movie', id: '35267208', year: '2023',
    img: 'https://img9.doubanio.com/view/photo/s_ratio_poster/public/p2916835424.jpg'
  })
  assert.ok(m)
  assert.equal(m!.mediaType, 'movie')
  assert.equal(m!.posterPath, '/api/share/douban-image/view/photo/s_ratio_poster/public/p2916835424.jpg')
  const tv = parseFilmSuggestEntry({ title: '狂飙', type: 'tv', id: '35465232' })
  assert.equal(tv!.mediaType, 'tv')
  assert.equal(tv!.posterPath, null)
})

test('封面代理：subject 尺寸提到 l，photo 原样；非图床契约返回 null', () => {
  assert.equal(doubanCoverProxyPath('https://img1.doubanio.com/view/subject/m/public/s123.jpg'), '/api/share/douban-image/view/subject/l/public/s123.jpg')
  assert.equal(doubanCoverProxyPath('https://img1.doubanio.com/view/photo/m_ratio_poster/public/p123.jpg'), '/api/share/douban-image/view/photo/m_ratio_poster/public/p123.jpg')
  assert.equal(doubanCoverProxyPath('https://example.com/a.jpg'), null)
  assert.equal(doubanCoverProxyPath(null), null)
})

test('影视详情映射：类型/国家/语言/时长/评分/海报/演职员齐备', () => {
  const meta = doubanDetailToMeta({
    id: 35267208, title: '流浪地球2', year: '2023', type: 'movie',
    genres: ['科幻', '冒险', '灾难'], durations: ['173分钟'],
    countries: ['中国大陆'], languages: ['汉语普通话', '英语'],
    directors: [{ name: '郭帆' }],
    actors: [{ name: '吴京' }, { name: '刘德华' }, { name: '' }],
    intro: '太阳急速衰老…', rating: { value: 8.3, max: 10 },
    cover_url: 'https://img9.doubanio.com/view/photo/m_ratio_poster/public/p2916835424.jpg',
    pubdate: ['2023-01-22(中国大陆)']
  }, 'movie')
  assert.equal(meta.mediaType, 'movie')
  assert.equal(meta.tmdbId, 35267208)
  assert.equal(meta.year, 2023)
  assert.equal(meta.releaseDate, '2023-01-22')
  assert.equal(meta.runtime, 173)
  assert.deepEqual(meta.genres, ['科幻', '冒险', '灾难'])
  assert.deepEqual(meta.originCountry, ['中国大陆'])
  assert.deepEqual(meta.spokenLanguages, ['汉语普通话', '英语'])
  assert.equal(meta.voteAverage, 8.3)
  assert.equal(meta.posterPath, '/api/share/douban-image/view/photo/m_ratio_poster/public/p2916835424.jpg')
  assert.equal(meta.credits?.crew?.[0]?.job, 'Director')
  assert.deepEqual(meta.credits?.cast?.map(c => c.name), ['吴京', '刘德华'])
})

test('书籍详情映射：作者进 originalTitle，不写影视字段', () => {
  const meta = doubanDetailToMeta({
    id: 2567698, title: '三体', year: '2008', author: ['刘慈欣'],
    intro: '文化大革命…', rating: { value: 9.0 },
    cover_url: 'https://img3.doubanio.com/view/subject/s/public/s2768378.jpg',
    genres: ['科幻']
  }, 'book')
  assert.equal(meta.mediaType, 'book')
  assert.equal(meta.originalTitle, '刘慈欣')
  assert.equal(meta.runtime, null)
  assert.equal(meta.credits, null)
  assert.deepEqual(meta.genres, [])
  assert.equal(meta.spokenLanguages, null)
})

test('演职员：空 directors/actors 返回 null，演员顺序保留', () => {
  assert.equal(buildCreditsFromDouban({}), null)
  const c = buildCreditsFromDouban({ directors: [{ name: '郭帆' }], actors: [{ name: 'A' }, { name: 'B' }] })
  assert.equal(c!.crew[0].department, 'Directing')
  assert.deepEqual(c!.cast.map(x => x.order), [0, 1])
})
