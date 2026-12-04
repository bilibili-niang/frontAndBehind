import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildTreeEvidenceText } from '../../../../apps/crossPlatformBackend/src/service/Share/AiReviewService/treeEvidence'
import { buildUserPrompt } from '../../../../apps/crossPlatformBackend/src/service/Share/AiReviewService/prompts'

const file = (name: string, size = 1e8) => ({ name, type: 'file', size })
const dir = (name: string, children: any[]) => ({ name, type: 'dir', children })

test('E1：全树频次摘要含完整剧名与残缺串的对比（不受 200 行采样影响）', () => {
  // 构造 250 个文件：完整剧名节点 8 次、残缺串 3 次，均排在采样 200 行之后
  const children: any[] = []
  for (let i = 0; i < 250; i++) {
    children.push(file(i % 3 === 0 ? 'D斗🍍 第001集.mp4' : '斗罗大陆2绝世唐门 第001集.mp4'))
  }
  children.push(dir('斗罗大陆2绝世唐门', [file('斗罗大陆2绝世唐门.mp4')]))
  const text = buildTreeEvidenceText(dir('root', children), '斗罗大陆2绝世唐门·动态漫(合集)')
  assert.match(text, /全树节点名频次/)
  assert.match(text, /斗罗大陆2绝世唐门/)
  assert.match(text, /D斗/)
  assert.match(text, /参照分享标题：斗罗大陆2绝世唐门/)
  assert.match(text, /不受上方采样截断影响/)
})

test('E1：集数连续段统计', () => {
  const children: any[] = []
  for (let i = 1; i <= 59; i++) children.push(file(`第${String(i).padStart(3, '0')}集.mp4`))
  const text = buildTreeEvidenceText(dir('root', children), '')
  assert.match(text, /连续编号视频 59 个（第001-059集）/)
})

test('E1：形态统计含视频数与总大小', () => {
  const tree = dir('root', [file('a.mp4', 2 * 1024 ** 3), file('b.mp4', 1 * 1024 ** 3), file('note.txt', 100)])
  const text = buildTreeEvidenceText(tree, '')
  assert.match(text, /形态：视频 2 \/ 其他 1/)
  assert.match(text, /总大小 3\.0GB/)
})

test('E1：汉字间插入字母被去噪，但开头孤立字母保留（A计划 保护）', () => {
  const tree = dir('root', [
    file('D斗L罗D大L陆J绝S世T唐M门2025.mp4'),
    file('A计划.mp4'),
    file('IT狂人.mp4'),
    file('哆啦A梦.mp4')
  ])
  const text = buildTreeEvidenceText(tree, '')
  assert.match(text, /斗罗大陆绝世唐门2025/, '汉字间插入字母应被剥掉')
  assert.match(text, /A计划/, '合法片名 A计划 不应被剥字母')
  assert.match(text, /IT狂人/, '连续字母块不应被剥')
  assert.match(text, /哆啦A梦/, '哆啦A梦 占位保护不应失效')
})

test('E1：无树/空树返回空串，prompt 不注入空证据块', () => {
  assert.equal(buildTreeEvidenceText(null, ''), '')
  assert.equal(buildTreeEvidenceText(dir('root', []), ''), '')
  const baseInput = { title: 'x', platform: 'y', tmdbMeta: null, treeText: '(无文件树)' }
  const without = buildUserPrompt(baseInput)
  assert.doesNotMatch(without, /全树候选名频次摘要/)
  const withEvidence = buildUserPrompt({ ...baseInput, treeEvidenceText: '频次：A 3 次' })
  assert.match(withEvidence, /全树候选名频次摘要/)
  assert.match(withEvidence, /频次：A 3 次/)
})
