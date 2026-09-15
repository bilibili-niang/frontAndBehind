/**
 * 小树复检纯逻辑单测：字节数计算、判定输出解析、决策状态机全分支
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  computeTreeBytes,
  renderTreeWithSizes,
  buildTinyTreeJudgePrompt,
  parseTinyTreeVerdict,
  decideTinyTreeAction,
  TINY_TREE_THRESHOLD_BYTES,
  summarizeTreeStructure,
  buildSanitizedReviewPrompt,
  parseSanitizedVerdict
} from '@/service/Share/AiReviewService/tinyTree'

const MB = 1024 * 1024

function tree(children: any[]): any {
  return { name: 'root', type: 'dir', children }
}

test('computeTreeBytes：平台直出 totalSize 优先', () => {
  const r = computeTreeBytes({ totalSize: 5 * MB, tree } as any)
  assert.deepEqual(r, { bytes: 5 * MB, known: true })
})

test('computeTreeBytes：totalSize 缺失时从树节点累加', () => {
  const r = computeTreeBytes({
    totalSize: null,
    tree: tree([
      { name: 'a.mp4', type: 'file', size: 2 * MB },
      { name: 'sub', type: 'dir', children: [{ name: 'b.zip', type: 'file', size: 3 * MB }] }
    ])
  } as any)
  assert.deepEqual(r, { bytes: 5 * MB, known: true })
})

test('computeTreeBytes：totalSize=0 采信为已知 0 字节（平台直出 0 是空资源强信号）', () => {
  const r = computeTreeBytes({ totalSize: 0, tree: tree([{ name: 'a.bin', type: 'file' }]) } as any)
  assert.deepEqual(r, { bytes: 0, known: true })
})

test('computeTreeBytes：树与 totalSize 都无大小信息 → known=false', () => {
  const r = computeTreeBytes({ totalSize: null, tree: tree([{ name: 'a.mp4', type: 'file' }]) } as any)
  assert.deepEqual(r, { bytes: 0, known: false })
})

test('computeTreeBytes：null 树 → known=false', () => {
  assert.deepEqual(computeTreeBytes(null), { bytes: 0, known: false })
})

test('renderTreeWithSizes：标注文件大小与空文件，目录无大小', () => {
  const out = renderTreeWithSizes(
    tree([
      { name: 'readme.txt', type: 'file', size: 0 },
      { name: 'movie.mp4', type: 'file', size: 2 * MB }
    ])
  )
  assert.ok(out.includes('readme.txt [0B(空文件)]'))
  assert.ok(out.includes('movie.mp4'))
  assert.ok(out.includes('2.00MB'))
})

test('renderTreeWithSizes：null 树兜底文案', () => {
  assert.equal(renderTreeWithSizes(null), '(无文件树)')
})

test('buildTinyTreeJudgePrompt：含标题/平台/大小与树文本', () => {
  const { system, user } = buildTinyTreeJudgePrompt({
    title: '某资源',
    platform: 'QUARK',
    treeText: 'a [0B(空文件)]',
    bytes: 512,
    fileCount: 1
  })
  assert.ok(system.includes('allInvalid'))
  assert.ok(user.includes('某资源'))
  assert.ok(user.includes('0.00 MB'))
  assert.ok(user.includes('a [0B(空文件)]'))
})

test('parseTinyTreeVerdict：正常 JSON 解析', () => {
  const v = parseTinyTreeVerdict('{"allInvalid": true, "confidence": 0.9, "reason": "全部 0 字节"}')
  assert.deepEqual(v, { allInvalid: true, confidence: 0.9, reason: '全部 0 字节' })
})

test('parseTinyTreeVerdict：剥围栏与前后噪声', () => {
  const v = parseTinyTreeVerdict('```json\n{"allInvalid": false, "confidence": 0.7, "reason": "有视频"}\n```')
  assert.equal(v.allInvalid, false)
  assert.equal(v.confidence, 0.7)
})

test('parseTinyTreeVerdict：字段清洗——非 true 即 false、confidence 越界回落 0.5', () => {
  const v = parseTinyTreeVerdict('{"allInvalid": "yes", "confidence": 3}')
  assert.equal(v.allInvalid, false)
  assert.equal(v.confidence, 0.5)
  assert.equal(v.reason, '')
})

test('parseTinyTreeVerdict：无 JSON 抛错', () => {
  assert.throws(() => parseTinyTreeVerdict('没有 json'))
})

test('决策：原树大小未知 → review（防误删）', () => {
  assert.equal(decideTinyTreeAction({ oldBytes: 0, oldKnown: false }), 'review')
})

test('决策：原树 ≥10M → review', () => {
  assert.equal(decideTinyTreeAction({ oldBytes: TINY_TREE_THRESHOLD_BYTES, oldKnown: true }), 'review')
})

test('决策：原树 <10M 未重探测 → reprobe', () => {
  assert.equal(decideTinyTreeAction({ oldBytes: 1 * MB, oldKnown: true }), 'reprobe')
})

test('决策：重探测未拿到新树 → review（保守）', () => {
  assert.equal(decideTinyTreeAction({ oldBytes: 1 * MB, oldKnown: true, probeUpdated: false }), 'review')
})

test('决策：新树大小未知 → review', () => {
  assert.equal(decideTinyTreeAction({ oldBytes: 1 * MB, oldKnown: true, probeUpdated: true, newBytes: 0, newKnown: false }), 'review')
})

test('决策：新树 ≥10M → review（探测修复了树）', () => {
  assert.equal(
    decideTinyTreeAction({ oldBytes: 1 * MB, oldKnown: true, probeUpdated: true, newBytes: 50 * MB, newKnown: true }),
    'review'
  )
})

test('决策：新树仍小未判定 → judge', () => {
  assert.equal(decideTinyTreeAction({ oldBytes: 1 * MB, oldKnown: true, probeUpdated: true, newBytes: 2 * MB, newKnown: true }), 'judge')
})

test('决策：AI 高置信全空 + apply → delete', () => {
  assert.equal(
    decideTinyTreeAction({
      oldBytes: 1 * MB,
      oldKnown: true,
      probeUpdated: true,
      newBytes: 2 * MB,
      newKnown: true,
      aiAllInvalid: true,
      aiConfidence: 0.9,
      apply: true
    }),
    'delete'
  )
})

test('决策：AI 判定为真但置信不足 → review', () => {
  assert.equal(
    decideTinyTreeAction({
      oldBytes: 1 * MB,
      oldKnown: true,
      probeUpdated: true,
      newBytes: 2 * MB,
      newKnown: true,
      aiAllInvalid: true,
      aiConfidence: 0.6,
      apply: true
    }),
    'review'
  )
})

test('决策：AI 判定为假 → review', () => {
  assert.equal(
    decideTinyTreeAction({
      oldBytes: 1 * MB,
      oldKnown: true,
      probeUpdated: true,
      newBytes: 2 * MB,
      newKnown: true,
      aiAllInvalid: false,
      aiConfidence: 0.95,
      apply: true
    }),
    'review'
  )
})

test('决策：AI 判定为真且高置信但 apply=false → review（删除属处置动作，只读跑不删）', () => {
  assert.equal(
    decideTinyTreeAction({
      oldBytes: 1 * MB,
      oldKnown: true,
      probeUpdated: true,
      newBytes: 2 * MB,
      newKnown: true,
      aiAllInvalid: true,
      aiConfidence: 0.99,
      apply: false
    }),
    'review'
  )
})

// ---- 净化审查（违禁标题脱敏送审）----

test('summarizeTreeStructure：统计目录/文件/大小/扩展名，零文件名输出', () => {
  const s = summarizeTreeStructure(
    tree([
      { name: 'abcd.mp4', type: 'file', size: 100 * MB },
      { name: 'sub', type: 'dir', children: [{ name: 'xxxxx.jpg', type: 'file', size: 2 * MB }, { name: 'noext', type: 'file' }] }
    ])
  )
  assert.equal(s.dirCount, 2)
  assert.equal(s.fileCount, 3)
  assert.equal(s.totalBytes, 102 * MB)
  assert.equal(s.maxFileBytes, 100 * MB)
  assert.equal(s.extStats['mp4'], 1)
  assert.equal(s.extStats['jpg'], 1)
  assert.equal(s.extStats['(无扩展名)'], 1)
})

test('summarizeTreeStructure：空树返回零结构', () => {
  const s = summarizeTreeStructure(null)
  assert.deepEqual([s.dirCount, s.fileCount, s.totalBytes], [0, 0, 0])
})

test('buildSanitizedReviewPrompt：标题脱敏、无文件名、含结构统计', () => {
  const { system, user } = buildSanitizedReviewPrompt({
    titleLength: 24,
    platform: 'QUARK',
    summary: summarizeTreeStructure(tree([{ name: 'a.mp4', type: 'file', size: 300 * MB }]))
  })
  assert.ok(user.includes('长度 24 字'))
  assert.ok(user.includes('QUARK'))
  assert.ok(user.includes('300.00 MB'))
  assert.ok(!user.includes('a.mp4'), '文件名不得进请求体')
  assert.ok(system.includes('legal'))
})

test('parseSanitizedVerdict：正常解析', () => {
  const v = parseSanitizedVerdict('{"legal":"illegal","legalConfidence":0.9,"legalCategory":"porn","legalEvidence":"高置信","match":"not_applicable","matchConfidence":0.5}')
  assert.equal(v.legal, 'illegal')
  assert.equal(v.legalConfidence, 0.9)
  assert.equal(v.legalCategory, 'porn')
  assert.equal(v.match, 'not_applicable')
})

test('parseSanitizedVerdict：非法枚举回落 suspicious（宁可疑不放）', () => {
  const v = parseSanitizedVerdict('{"legal":"maybe","legalConfidence":9}')
  assert.equal(v.legal, 'suspicious')
  assert.equal(v.legalConfidence, 0.5)
  assert.equal(v.legalCategory, 'porn')
})

test('parseSanitizedVerdict：无 JSON 抛错', () => {
  assert.throws(() => parseSanitizedVerdict('没有'))
})
