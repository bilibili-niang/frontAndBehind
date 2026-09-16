// P2 后端纯 HTTP 自测（无浏览器、无 vitest、无 antd 源码链）
// 跑法：cd backend/apps/crossPlatformBackend && pnpm exec cross-env NODE_ENV=development dotenv -e .env.development -- tsx ../../../.temp/three-model-migrate/test-p2-http.ts
import assert from 'node:assert/strict'
import http from 'node:http'

/** node 原生 http（每请求单连接，避免 fetch keep-alive 在 Windows 上的 handle 关闭竞态） */
function get<T>(path: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const req = http.get(
      `http://localhost:3279${path}`,
      { agent: false },
      (res) => {
        let body = ''
        res.setEncoding('utf8')
        res.on('data', (chunk) => (body += chunk))
        res.on('end', () => {
          try {
            assert.equal(res.statusCode, 200, `${path} 应 200，实际 ${res.statusCode}`)
            resolve(JSON.parse(body) as T)
          } catch (e) {
            reject(new Error(`${path}: ${(e as Error).message}\nbody: ${body.slice(0, 500)}`))
          }
        })
      }
    )
    req.on('error', reject)
    req.setTimeout(15000, () => req.destroy(new Error(`${path} 超时 15s`)))
  })
}

interface SeriesDetail {
  id: string
  name: string
  overview: string | null
  poster: string | null
  backdrop: string | null
  tmdbCollectionIds: number[]
  source: string
  films: Array<{
    id: string
    tmdbId: number
    mediaType: string
    seasonNumber: number
    title: string
    posterPath: string | null
    year: number | null
    voteAverage: number | null
    onlineVersionCount: number
    seasons: number[]
  }>
}

interface SeriesListData {
  records: Array<{
    id: string
    name: string
    filmCount: number
    versionCount: number
    source: string
    tmdbCollectionIds: number[]
  }>
  total: number
  current: number
  size: number
  pages: number
}

async function main() {
  // 1. 系列列表
  const listJson = await get<{ success: boolean; data: SeriesListData }>('/api/share/series/list?size=5')
  assert.equal(listJson.success, true)
  assert.ok(listJson.data.records.length >= 1, '系列列表应至少 1 条')
  const spider = listJson.data.records.find((r) => r.name === '蜘蛛侠')
  assert.ok(spider, '系列列表应包含「蜘蛛侠」')
  assert.equal(spider.source, 'manual')
  assert.deepEqual(spider.tmdbCollectionIds, [556, 619622])
  assert.equal(spider.filmCount, 9, '蜘蛛侠应有 9 部影片主行')
  const expectedVersions = 2 + 3 + 3 + 3 + 4 + 3 + 3 + 4 + 4
  assert.equal(spider.versionCount, expectedVersions, `蜘蛛侠应有 ${expectedVersions} 版本`)
  console.log(`✅ 系列列表：1 条「蜘蛛侠」(9 部 / ${expectedVersions} 版本)`)

  // 2. 系列详情
  const detailJson = await get<{ success: boolean; data: SeriesDetail }>(`/api/share/series/${spider.id}`)
  assert.equal(detailJson.success, true)
  const series = detailJson.data
  assert.equal(series.name, '蜘蛛侠')
  assert.equal(series.source, 'manual')
  assert.ok(series.overview && series.overview.includes('多合集人工合并形态'), 'overview 应含种子关键字')
  assert.equal(series.films.length, 9, '详情应返回 9 部主行电影')
  const years = series.films.map((f) => f.year)
  for (let i = 1; i < years.length; i++) {
    assert.ok((years[i] ?? 0) >= (years[i - 1] ?? 0), `年份应升序：${years.join(',')}`)
  }
  const movieFilms = series.films.filter((f) => f.mediaType === 'movie')
  assert.equal(movieFilms.length, 9)
  series.films.forEach((f) => assert.ok(Array.isArray(f.seasons), `seasons 应是数组 tmdbId=${f.tmdbId}`))
  console.log('✅ 系列详情：9 部 movie，年份升序，films.seasons 数组结构正常')

  // 3. 归属查询
  const ownedJson = await get<{ success: boolean; data: { seriesId: string; name: string } | null }>('/api/share/series/by-film/557')
  assert.equal(ownedJson.success, true)
  assert.equal(ownedJson.data?.seriesId, spider.id)
  assert.equal(ownedJson.data?.name, '蜘蛛侠')
  console.log('✅ 归属查询：557 → 蜘蛛侠')

  const orphanJson = await get<{ data: unknown }>('/api/share/series/by-film/558')
  assert.equal(orphanJson.data, null, '未归组影片应返回 data=null')
  console.log('✅ 归属查询：558（未归组）→ null')

  // 4. workVersions 双口径抽样（map 灰度在线）
  for (const tid of [557, 1417, 1396]) {
    const j = await get<{ data: { versions: unknown[] } }>(`/api/share/works/${tid}`)
    assert.ok(Array.isArray(j.data.versions), `tid=${tid} 应返回 versions 数组`)
  }
  console.log('✅ workVersions 三样本接口正常，map 灰度在线')

  // 5. 错误处理
  const badJson = await get<{ success: boolean; code: number }>('/api/share/series/by-film/0')
  assert.equal(badJson.success, false)
  assert.equal(badJson.code, 400)
  const negJson = await get<{ success: boolean; code: number }>('/api/share/series/by-film/-1')
  assert.equal(negJson.success, false)
  assert.equal(negJson.code, 400)
  console.log('✅ 错误处理：0 与负数 tmdbId 返回 400')

  // 6. 系列不存在
  const noSeriesJson = await get<{ success: boolean; code: number }>('/api/share/series/00000000000000000000000000000000')
  assert.equal(noSeriesJson.success, false)
  assert.equal(noSeriesJson.code, 404)
  console.log('✅ 系列不存在 → 404')

  console.log('\n🎉 P2 后端纯 HTTP 自测全绿（六组断言）')
}

main().catch((e) => { console.error('❌ FAILED:', e.stack || e.message); process.exit(1) })
