/**
 * CodeReview 标题防爬干扰清洗 + 候选参照比对单测（2026-12-04 E3）
 * 运行：cd backend/apps/crossPlatformBackend && cross-env NODE_ENV=test dotenv -e .env -- tsx --test ../../.test/crossPlatformBackend/unit/service/codereview-title-deinterfere.test.ts
 *
 * 覆盖 .docs/12-04/AI短剧识别优化方案.md §2.2 E3：
 * - 剥汉字间/首尾孤立插入字母（D斗L罗D大L陆J绝S世T唐M门2025 → 斗罗大陆绝世唐门）
 * - 保护连续字母块片名（A计划/IT狂人/DNA恋人/哆啦A梦/G20危机/The Matrix）
 * - pickTitleCandidate 参照 shareTitle 打分：完整剧名胜过残缺串
 * - 纯函数，零 ORM/网络依赖
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { deinterfereTitle, pickTitleCandidateWithRef } from '@/service/Share/CodeReview/works'

describe('deinterfereTitle — 剥防爬插入字母', () => {
  it('生产样本：汉字间插入的大写字母被剥掉', () => {
    assert.equal(deinterfereTitle('D斗L罗D大L陆J绝S世T唐M门2025'), 'D斗罗大陆绝世唐门2025')
    assert.equal(deinterfereTitle('M没R人H会T听D到N你D的J尖J叫2026'), 'M没人会听到你的尖叫2026')
  })

  it('开头孤立字母保留（由参照比对判断是干扰还是合法片名）', () => {
    // D斗破阴阳宅 的 D 与 A计划 的 A 形式相同，纯字符串无法区分，必须靠 shareTitle 参照
    assert.equal(deinterfereTitle('D斗破阴阳宅2023'), 'D斗破阴阳宅2023')
    assert.equal(deinterfereTitle('A计划'), 'A计划')
  })

  it('合法连续字母块片名不受伤', () => {
    for (const legal of ['A计划', 'IT狂人', 'DNA恋人', 'G20危机', '哆啦A梦', 'The Matrix']) {
      assert.equal(deinterfereTitle(legal), legal)
    }
  })

  it('保留年份数字，与 stripNoise 语义一致', () => {
    assert.equal(deinterfereTitle('斗破苍穹觉醒2023'), '斗破苍穹觉醒2023')
  })

  it('纯数字编号/空串安全', () => {
    assert.equal(deinterfereTitle('001'), '001')
    assert.equal(deinterfereTitle(''), '')
  })
})

describe('pickTitleCandidateWithRef — 参照 shareTitle 的候选打分', () => {
  it('D斗🍍 vs 完整剧名：选完整剧名（参照 shareTitle）', () => {
    assert.equal(
      pickTitleCandidateWithRef(['D斗🍍', 'D鬥LDA鹿2', '斗罗大陆2绝世唐门'], '斗罗大陆2绝世唐门·动态漫(合集)'),
      '斗罗大陆2绝世唐门'
    )
  })

  it('插入字母串 vs 干净 shareTitle：选去干扰后的干净候选', () => {
    assert.equal(
      pickTitleCandidateWithRef(['D斗破阴阳宅2023', '斗破阴阳宅2023'], '斗破阴阳宅2023'),
      '斗破阴阳宅2023'
    )
  })

  it('A计划 合法短名不被当作残缺剔除', () => {
    assert.equal(pickTitleCandidateWithRef(['A计划'], 'A计划'), 'A计划')
  })

  it('无 shareTitle 参照时退化为原 pickTitleCandidate 行为', () => {
    assert.equal(pickTitleCandidateWithRef(['D斗🍍', '斗罗大陆2绝世唐门'], ''), '斗罗大陆2绝世唐门')
  })

  it('纯外文片名按最长信息量保留', () => {
    assert.equal(pickTitleCandidateWithRef(['The Matrix', 'Matrix'], ''), 'The Matrix')
  })
})
