/**
 * SEO sitemap 回归测试：
 * 1) 快照拉取必须与 SEO 推送共用同一个资源上限（旧代码漏传 limit，只取 5000/42090）
 * 2) 全量多语 XML 约 182MB，超过 cron_config.configValue 的 MEDIUMTEXT 16MB；
 *    快照改为 gzip 存储，测试 roundtrip + 历史明文兼容 + 损坏兜底。
 * 运行：cd backend/apps/crossPlatformBackend && cross-env NODE_ENV=test dotenv -e .env -- tsx --test ../../.test/crossPlatformBackend/unit/service/seo-sitemap-limit.test.ts
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import ShareRepository from '@/repository/ShareRepository'
import {
  SEO_SHARE_DETAIL_LIMIT,
  SITEMAP_MAX_URLS_PER_PART,
  STATIC_PATHS,
  buildSitemapIndexXml,
  buildSitemapXmlFor,
  decodeSitemapSnapshot,
  encodeSitemapSnapshot,
  fetchSitemapRows,
  sitemapPartCount
} from '@/service/Share/SeoSitemapService'

describe('seo sitemap 全量口径与快照压缩', () => {
  it('fetchSitemapRows 使用与 SEO 推送一致的上限', async () => {
    let capturedLimit: number | undefined
    const origShares = ShareRepository.prototype.listSitemapShares
    const origWorks = ShareRepository.prototype.listSitemapWorks
    ;(ShareRepository.prototype as any).listSitemapShares = async (limit?: number) => {
      capturedLimit = limit
      return []
    }
    ;(ShareRepository.prototype as any).listSitemapWorks = async () => []
    try {
      await fetchSitemapRows()
      assert.equal(SEO_SHARE_DETAIL_LIMIT, 50000)
      assert.equal(capturedLimit, SEO_SHARE_DETAIL_LIMIT)
    } finally {
      ;(ShareRepository.prototype as any).listSitemapShares = origShares
      ;(ShareRepository.prototype as any).listSitemapWorks = origWorks
    }
  })

  it('全量数据切成多卷，index 覆盖且每卷不超过 5 万 URL', () => {
    const rows = {
      shares: Array.from({ length: 42090 }, (_, i) => ({ id: `s${i}`, updatedAt: null })),
      works: Array.from({ length: 41487 }, (_, i) => ({ key: `w${i}`, updatedAt: null }))
    }
    const partCount = sitemapPartCount(rows)
    assert.equal(partCount, 6)
    const index = buildSitemapIndexXml('https://www.fight4beauty.com', partCount)
    assert.equal((index.match(/<sitemap>/g) || []).length, partCount)
    assert.ok(index.includes('/api/sitemap.xml/1'))
    assert.ok(index.includes(`/api/sitemap.xml/${partCount}`))
    let seen = 0
    for (let part = 1; part <= partCount; part++) {
      const xml = buildSitemapXmlFor('https://www.fight4beauty.com', rows, part)
      const urls = (xml.match(/<url>/g) || []).length
      assert.ok(urls <= SITEMAP_MAX_URLS_PER_PART, `第 ${part} 卷 URL 超限：${urls}`)
      seen += urls
    }
    assert.equal(seen, (STATIC_PATHS.length + rows.shares.length + rows.works.length) * 3)
  })

  it('gzip 快照可无损还原，且显著小于原文', () => {
    const xml = `<urlset>${'<url><loc>https://www.fight4beauty.com/share/detail/abc</loc></url>'.repeat(20000)}</urlset>`
    const packed = encodeSitemapSnapshot(xml)
    assert.equal(packed.__gzip, true)
    assert.ok(Buffer.byteLength(packed.data, 'base64') < Buffer.byteLength(xml) / 5)
    assert.equal(decodeSitemapSnapshot(packed), xml)
  })

  it('兼容历史明文快照，损坏数据返回 null', () => {
    assert.equal(decodeSitemapSnapshot('<urlset/>'), '<urlset/>')
    assert.equal(decodeSitemapSnapshot(null), null)
    assert.equal(decodeSitemapSnapshot(undefined), null)
    assert.equal(decodeSitemapSnapshot({ __gzip: true, data: '!!!not-gzip!!!' }), null)
  })
})
