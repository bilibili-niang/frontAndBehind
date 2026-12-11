/**
 * 分集文件/目录拆分回归（2026-12-12 首页数字作品事故）
 * 运行：cd backend/apps/crossPlatformBackend && cross-env NODE_ENV=test dotenv -e .env -- tsx --test ../../.test/crossPlatformBackend/unit/service/works-episode-family.test.ts
 *
 * 事故：斗罗大陆2 的 151~168「154 4K.mp4」被拆成 18 个数字作品（首页出现 154/155/156…卡）；
 * 短剧更新目录22 的 20 个剧名目录因内部「第N集」被判单作品，标题成了「22 第7季」。
 */
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import type { FileTreeNode } from '@/schema/share/Share'
import { extractWorks } from '@/service/Share/CodeReview/works'

const file = (name: string): FileTreeNode => ({ name, type: 'file', size: 500 * 1024 * 1024 })
const dir = (name: string, children: FileTreeNode[]): FileTreeNode => ({ name, type: 'dir', children })

const seasonalRange = dir('1-150', Array.from({ length: 10 }, (_, i) => file(`${String(i + 1).padStart(3, '0')} 4K.mp4`)))
const looseEpisodes = Array.from({ length: 8 }, (_, i) => file(`${151 + i} 4K.mp4`))
const workedTree = dir('D 斗罗大陆2', [dir('D 斗罗大陆2', [seasonalRange, dir('剧场版', [file('剧场版 4K.mp4')]), ...looseEpisodes])])

const catalogShow = (name: string, episodes = 3) =>
  dir(name, [file(`${name}.jpg`), ...Array.from({ length: episodes }, (_, i) => file(`第${i + 1}集.mp4`))])
const catalogTree = dir('22', [dir('22', [
  catalogShow('从欺骗神明开始第七季＆欺诈师！（121集）'),
  catalogShow('春日与我热恋'),
  catalogShow('昭昭如故（298集）')
])])

describe('extractWorks 分集族归并', () => {
  it('松散编号分集文件（151 4K.mp4）归并为单部剧，不产出数字作品', () => {
    const works = extractWorks(workedTree, '斗罗大陆之燃魂战')
    assert.equal(works.length, 1)
    assert.equal(works[0].title, '斗罗大陆2')
    assert.equal(works[0].kind, 'tv')
    assert.ok((works[0].episodes ?? 0) > 0)
  })

  it('目录内嵌分集标记不阻止顶层按剧拆单元，标题取真实剧名', () => {
    const works = extractWorks(catalogTree, '2026年12月11日')
    assert.equal(works.length, 3)
    for (const w of works) {
      assert.ok(!/^[0-9]+$/.test(w.title), `标题不应是纯数字：${w.title}`)
      assert.ok(w.title.includes('第') || w.title.length > 2)
    }
    assert.ok(works.some((w) => w.title.startsWith('从欺骗神明开始')))
  })
})
