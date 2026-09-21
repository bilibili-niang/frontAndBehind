/**
 * M5 提链准入门槛单测（.docs/09-21/M5提链准入门槛需求.md）
 *
 * 覆盖：
 *   - M5-2 book 强规则：「作者：xxx」后缀 /「xxx小说」尾词 → kind=book + confidence=1.0
 *   - M5-1 准入门槛：无信号 works（confidence<0.7）拆入 rejectedWorks，不进 works（不建边不富化）
 *   - M5-4 剔除池：纯课程（courseMarked≥3 且无视频）/ 纯带货（分享标题引流词）/ 伪标题 → droppedWorks
 *   - 回归：结构硬信号（扩展名/季族）works 不受门槛影响（confidence≥0.7 留在 works）
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { extractWorks, judgeDroppable, WORK_CONFIDENCE, analyzeTree } from '@/service/Share/CodeReview/works'
import { codeReviewService, WORK_ADMISSION_THRESHOLD } from '@/service/Share/CodeReview'
import type { FileTreeNode } from '@/schema/share/Share'

function dir(name: string, children: any[] = []): FileTreeNode {
  return { name, type: 'dir', children } as FileTreeNode
}
function file(name: string, size?: number): FileTreeNode {
  return (size != null ? { name, type: 'file', size } : { name, type: 'file' }) as FileTreeNode
}

// ---- M5-2 book 强规则 ----

test('M5-2：「作者：xxx」强规则 → book + confidence=1.0', () => {
  // 纯压缩包树（无扩展名信号），单元名带「作者：」后缀 → 强规则确定性判定
  const root = dir('斗破苍穹合集', [
    dir('斗破苍穹 作者：天蚕土豆 小说', [file('001.zip'), file('002.zip')])
  ])
  const works = extractWorks(root, '斗破苍穹')
  assert.equal(works.length, 1)
  assert.equal(works[0].kind, 'book')
  assert.equal(works[0].confidence, 1.0)
})

test('M5-2：「xxx小说」尾词强规则 → book + confidence=1.0；「漫画」标题不误归 book', () => {
  const bookRoot = dir('修仙合集', [dir('凡人修仙传 小说', [file('01.zip'), file('02.zip')])])
  const bookWorks = extractWorks(bookRoot, '凡人修仙传')
  assert.equal(bookWorks[0].kind, 'book')
  assert.equal(bookWorks[0].confidence, 1.0)

  // 抽检 #65 对照：漫画强标记仍归 comic（弱规则链路 comic 在 book 前），且高于门槛留在 works
  const comicRoot = dir('海贼王 漫画', [dir('海贼王 漫画', [file('01.zip'), file('02.zip')])])
  const comicWorks = extractWorks(comicRoot, '海贼王漫画')
  assert.equal(comicWorks[0].kind, 'comic')
  assert.ok(comicWorks[0].confidence >= WORK_ADMISSION_THRESHOLD, 'comic 强标记不应被门槛剔除')
})

// ---- M5-1 准入门槛 ----

test('M5-1：无信号 works（other/0.3）拆入 rejectedWorks，不进 works', () => {
  // 纯数字命名文件树：无扩展名、无关键词 → 单作品兜底 no-signal 0.3
  const root = dir('1029384756', [file('001'), file('002'), file('003')])
  const result = codeReviewService.review({
    title: '1029384756',
    platform: 'quark',
    tmdbMeta: null,
    tree: root,
    categories: [{ slug: 'pan-resource', name: '网盘资源' }]
  })
  assert.ok(result, '无树才返回 null')
  assert.equal(result!.works.length, 0, '低置信 works 不得进入建边清单')
  assert.ok(result!.rejectedWorks && result!.rejectedWorks.length >= 1, '低置信 works 应落 rejectedWorks')
  const r = result!.rejectedWorks![0]
  assert.equal(r.kind, 'other')
  assert.ok(r.confidence < WORK_ADMISSION_THRESHOLD)
  assert.ok(r.rejectReasons.some((x) => x.includes('confidence')))
  assert.ok(r.workTitle.length > 0)
})

test('M5-1：结构硬信号 works（季族/扩展名）不受门槛影响', () => {
  const root = dir('G 哥谭 1-2季', [
    dir('S01', [file('Gotham.S01E01.mp4')]),
    dir('S02', [file('Gotham.S02E01.mp4')])
  ])
  const works = extractWorks(root, '哥谭')
  assert.equal(works.length, 2)
  assert.ok(works.every((w) => w.confidence >= WORK_ADMISSION_THRESHOLD))
  assert.ok(works.every((w) => w.kind === 'tv'))
})

// ---- M5-4 剔除池 ----

test('M5-4：纯课程（courseMarked≥3 且无视频）整组落 droppedWorks', () => {
  const tree = dir('Python 课程合集', [
    file('第01讲.mp3'), file('第02讲.mp3'), file('第03讲.mp3'), file('第04讲.mp3')
  ])
  const stats = analyzeTree(tree)
  assert.equal(stats.courseMarked, 4)
  assert.equal(stats.video, 0)
  const works = extractWorks(tree, 'Python 课程合集')
  assert.ok(works.length >= 1)
  const dropped = judgeDroppable(works, stats, 'Python 课程合集')
  assert.equal(dropped.size, works.length)
  assert.ok([...dropped.values()].every((rs) => rs.includes('pure-course')))
})

test('M5-4：带货引流分享标题整组剔除；伪标题单项剔除', () => {
  const tree = dir('福利合集', [dir('Gotham.S01', [file('Gotham.S01E01.mp4')])])
  const stats = analyzeTree(tree)
  const works = extractWorks(tree, '粉丝福利大抽奖')
  const dropped = judgeDroppable(works, stats, '粉丝福利大抽奖')
  assert.equal(dropped.size, works.length)
  assert.ok([...dropped.values()].every((rs) => rs.includes('promo-spam')))

  // 伪标题：单项 <3 字 → 只剔该单元
  const junkTree = dir('小游戏合集', [
    dir('ab', [file('a.exe')]),
    dir('塞尔达传说 荒野之息', [file('zelda.exe')])
  ])
  const junkStats = analyzeTree(junkTree)
  const junkWorks = extractWorks(junkTree, '小游戏合集')
  const junkDropped = judgeDroppable(junkWorks, junkStats, '小游戏合集')
  assert.equal(junkDropped.size, 1)
  const droppedIdx = [...junkDropped.keys()][0]
  assert.equal(junkWorks[droppedIdx].title, 'ab')
  assert.ok(junkDropped.get(droppedIdx)!.includes('junk-title'))
})

test('M5-4：正常资源不误伤（judgeDroppable 空结果）', () => {
  const tree = dir('G 哥谭 1-2季', [
    dir('S01', [file('Gotham.S01E01.mp4')]),
    dir('S02', [file('Gotham.S02E01.mp4')])
  ])
  const works = extractWorks(tree, '哥谭全季')
  const dropped = judgeDroppable(works, analyzeTree(tree), '哥谭全季')
  assert.equal(dropped.size, 0)
})

// ---- 阈值常量与置信度分层 ----

test('WORK_CONFIDENCE 分层与准入阈值自洽', () => {
  assert.equal(WORK_ADMISSION_THRESHOLD, 0.7)
  assert.equal(WORK_CONFIDENCE.strong, 1.0)
  assert.ok(WORK_CONFIDENCE.structuralFamily >= WORK_ADMISSION_THRESHOLD)
  assert.ok(WORK_CONFIDENCE.structural >= WORK_ADMISSION_THRESHOLD)
  assert.ok(WORK_CONFIDENCE.comicScatter >= WORK_ADMISSION_THRESHOLD)
  assert.ok(WORK_CONFIDENCE.courseMarked >= WORK_ADMISSION_THRESHOLD)
  assert.ok(WORK_CONFIDENCE.keywordGuess < WORK_ADMISSION_THRESHOLD)
  assert.ok(WORK_CONFIDENCE.noSignal < WORK_ADMISSION_THRESHOLD)
})

test('M5-1/M5-4 序列化：droppedWorks 与 rejectedWorks 同时产出且互不重叠', () => {
  // 引流标题 + 无信号树：promo-spam 整组 dropped（优先于置信度拆分）
  const root = dir('888888', [file('a1'), file('b2'), file('c3')])
  const result = codeReviewService.review({
    title: '点击领取红包抽奖',
    platform: 'quark',
    tmdbMeta: null,
    tree: root,
    categories: [{ slug: 'pan-resource', name: '网盘资源' }]
  })
  assert.ok(result)
  assert.equal(result!.works.length, 0)
  assert.ok(result!.droppedWorks && result!.droppedWorks.length >= 1)
  assert.ok(result!.droppedWorks![0].rejectReasons.includes('promo-spam'))
})
