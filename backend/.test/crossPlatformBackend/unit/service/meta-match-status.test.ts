/**
 * 刮削状态口径单测（2026-12-09 语义修复）
 *
 * 覆盖 schema/share/matchStatus 的纯函数判定：
 * ① 主绑定命中 / 未命中 / 缺席 三态；
 * ② 条目证据优先：e: 条目已识别时，即使主绑定是 notFound 占位也判 matched（本次修复的核心）；
 * ③ t: 形态条目（externalSource=none）不算识别证据；
 * ④ 脏数据防御：空 source / 空 id / id='0' / 非 matched state 一律不算证据；
 * ⑤ pickMatchedExternalItem 取第一条有效证据；resolve 不再误报 unmatched；
 * ⑥ 回写闸门：pickBestEvidenceItem 择优（verified > 置信度）+ 要求标题对齐，
 *    对不齐返回 null（状态仍 matched，主绑定不动）——生产实测的低质条目固化问题。
 *
 * 纯函数零依赖，秒级；不触 DB / 网络。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:unit
 *   单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/service/meta-match-status.test.ts
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  isExternalItemMatched,
  hasExternalMatchedItem,
  pickMatchedExternalItem,
  pickBestEvidenceItem,
  alignsWithFileNames,
  fileNameEvidenceStrong,
  titlesAlign,
  normalizeTitleForAlign,
  resolveMetaMatchStatus
} from '@/schema/share/matchStatus'

const bookMeta = { notFound: false }
const notFoundMeta = { notFound: true }
const doubanItem = { externalSource: 'douban', externalId: 123456, matchStatus: 'matched' }
const titleItem = { externalSource: 'none', externalId: null, matchStatus: 'pending' }

test('isExternalItemMatched：只有 e: 条目且状态 matched/verified 才算证据', () => {
  assert.equal(isExternalItemMatched(doubanItem), true)
  assert.equal(isExternalItemMatched({ ...doubanItem, matchStatus: 'verified' }), true)
  // t: 形态条目不是识别结果
  assert.equal(isExternalItemMatched(titleItem), false)
  // 状态未命中 / 未搜索
  assert.equal(isExternalItemMatched({ ...doubanItem, matchStatus: 'pending' }), false)
  assert.equal(isExternalItemMatched({ ...doubanItem, matchStatus: 'notFound' }), false)
  // 脏数据
  assert.equal(isExternalItemMatched({ externalSource: '', externalId: 1, matchStatus: 'matched' }), false)
  assert.equal(isExternalItemMatched({ externalSource: 'douban', externalId: '', matchStatus: 'matched' }), false)
  assert.equal(isExternalItemMatched({ externalSource: 'douban', externalId: '0', matchStatus: 'matched' }), false)
  assert.equal(isExternalItemMatched(null), false)
  assert.equal(isExternalItemMatched(undefined), false)
})

test('hasExternalMatchedItem：集合内任一命中即真', () => {
  assert.equal(hasExternalMatchedItem([]), false)
  assert.equal(hasExternalMatchedItem(null), false)
  assert.equal(hasExternalMatchedItem([titleItem]), false)
  assert.equal(hasExternalMatchedItem([titleItem, doubanItem]), true)
})

test('resolveMetaMatchStatus：条目证据优先于 notFound 占位（修复核心）', () => {
  // 主绑定查无 + 条目已匹配图书 → matched（旧口径会误判 not_found）
  assert.equal(resolveMetaMatchStatus(notFoundMeta, [doubanItem]), 'matched')
  // 主绑定查无 + 只有形态条目 → 仍查无
  assert.equal(resolveMetaMatchStatus(notFoundMeta, [titleItem]), 'not_found')
  // 主绑定查无 + 无条目 → 查无
  assert.equal(resolveMetaMatchStatus(notFoundMeta), 'not_found')
})

test('resolveMetaMatchStatus：主绑定三态派生', () => {
  assert.equal(resolveMetaMatchStatus(null), 'unmatched')
  assert.equal(resolveMetaMatchStatus(undefined), 'unmatched')
  assert.equal(resolveMetaMatchStatus(bookMeta), 'matched')
  assert.equal(resolveMetaMatchStatus({}), 'matched')
  // 主绑定缺席但条目已识别 → matched（不入 unmatched）
  assert.equal(resolveMetaMatchStatus(null, [doubanItem]), 'matched')
})

test('pickMatchedExternalItem：取第一条有效证据，跳过 t: 条目', () => {
  assert.equal(pickMatchedExternalItem([titleItem, doubanItem]), doubanItem)
  assert.equal(pickMatchedExternalItem([titleItem]), null)
  assert.equal(pickMatchedExternalItem([]), null)
  assert.equal(pickMatchedExternalItem(null), null)
})

test('titlesAlign：归一后包含或 ≥3 连续字符才算对齐', () => {
  // 归一去掉序号、标点、集数噪声后包含
  assert.equal(titlesAlign('29.我有一个仙境农庄（102集）黄小黄&杜远航2026', '我有一个仙境农庄'), true)
  assert.equal(titlesAlign('《密钥之书》（azw3+epub+mobi+pdf)', '密钥之书'), true)
  assert.equal(titlesAlign('T逃脱2024', '逃脱'), true)
  // 低质条目：完全无关
  assert.equal(titlesAlign('29.我有一个仙境农庄（102集）', 'Nooma Open 019'), false)
  assert.equal(titlesAlign('29.我有一个仙境农庄（102集）', '016'), false)
  assert.equal(titlesAlign('29.我有一个仙境农庄（102集）', '#005'), false)
  // 空值防御
  assert.equal(titlesAlign('', '016'), false)
  assert.equal(titlesAlign(null, null), false)
  // 数字不参与对齐：001/1080 这类重叠不是标题证据
  assert.equal(normalizeTitleForAlign('Nooma  Open-019！'), 'noomaopen')
  assert.equal(titlesAlign('001.mp4', '001锂X'), false)
  assert.equal(titlesAlign('Глубина 1080.mkv', '1080p'), false)
})

test('pickBestEvidenceItem：verified 优先 → 置信度高优先，且必须标题对齐', () => {
  const junk = { externalSource: 'tmdb', externalId: '380727', matchStatus: 'matched', matchConfidence: 0.8, title: 'Nooma Open 019' }
  const real = { externalSource: 'tmdb', externalId: '999', matchStatus: 'matched', matchConfidence: 0.7, title: '我有一个仙境农庄' }
  const manual = { externalSource: 'douban', externalId: '123', matchStatus: 'verified', matchConfidence: 0.3, title: '我有一个仙境农庄' }
  const share = '29.我有一个仙境农庄（102集）黄小黄&杜远航2026'

  // 低质条目即使排在前面也不会被选中
  assert.equal(pickBestEvidenceItem([junk, real], share), real)
  // verified 压过更高置信度的 matched
  assert.equal(pickBestEvidenceItem([real, manual], share), manual)
  // 全部对不齐 → null（调用方只改状态、不写主绑定）
  assert.equal(pickBestEvidenceItem([junk], share), null)
  // 无分享标题时无从对齐 → null（保守，不猜）
  assert.equal(pickBestEvidenceItem([real]), null)
  // t: 条目 / 脏数据不参与
  assert.equal(pickBestEvidenceItem([{ externalSource: 'none', externalId: '', matchStatus: 'matched', title: '我有一个仙境农庄' }], share), null)
})

test('文件名信号：单文件/小包命中即采信，大包必须过半且 ≥2 命中', () => {
  const item = '英雄祖先与弟兄民族'
  assert.equal(alignsWithFileNames(item, ['英雄祖先与弟兄民族：根基历史的文本与情境.epub']), true)
  assert.equal(alignsWithFileNames(item, ['1.mp4', '2.mp4']), false)
  // 小包（≤6）命中 1 个且过半
  assert.equal(fileNameEvidenceStrong(item, ['英雄祖先与弟兄民族.azw3', 'cover.jpg']), true)
  // 大包（>6）只命中 1 个 → 视为夹带，不算
  assert.equal(fileNameEvidenceStrong(item, Array(10).fill('无关.mp4').concat(['英雄祖先与弟兄民族.pdf']).slice(0, 11)), false)
  // 大包命中过半 → 采信
  const many = ['英雄祖先与弟兄民族1.mp4', '英雄祖先与弟兄民族2.mp4', 'x.mp4', 'y.mp4']
  assert.equal(fileNameEvidenceStrong(item, many), true)
})

test('pickBestEvidenceItem：文件名通路可用，合集（≥3 条证据）只认资源标题', () => {
  const book = { externalSource: 'douban', externalId: '555', matchStatus: 'matched', matchConfidence: 0.8, title: '英雄祖先与弟兄民族' }
  const files = ['英雄祖先与弟兄民族：根基历史的文本与情境.epub', '英雄祖先与弟兄民族：根基历史的文本与情境.pdf']
  assert.equal(pickBestEvidenceItem([book], { shareTitle: '我知道你是谁', fileNames: files }), book)
  // 合集：3 条证据时文件名通路关闭
  const a = { ...book, title: '甲作品' }
  const b = { ...book, externalId: '1', title: '乙作品' }
  const c = { ...book, externalId: '2', title: '丙作品' }
  const many = ['甲作品.mkv', '乙作品.mkv', '丙作品.mkv']
  assert.equal(pickBestEvidenceItem([a, b, c], { shareTitle: '某合集2026', fileNames: many }), null)
})
