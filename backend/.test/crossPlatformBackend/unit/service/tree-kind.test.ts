/**
 * 文件树内容形态判别单测（0926 误配治理）
 *
 * 背景：跨媒介 IP 游戏资源（文明六等）被 LLM 错配同名影视（实测 →《四大文明》）。
 * detectTreeContentKind 用树形态兜底；resolveWorkKindByTree 是富化路由的 kind 硬约束。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { FileTreeNode } from '@/schema/share/Share'
import { detectTreeContentKind, resolveWorkKindByTree } from '@/service/Share/AiReviewService/treeKind'

const dir = (name: string, children: FileTreeNode[] = []): FileTreeNode =>
  ({ name, type: 'dir', children }) as unknown as FileTreeNode
const file = (name: string, size = 0): FileTreeNode =>
  ({ name, type: 'file', size }) as unknown as FileTreeNode

test('detectTreeContentKind：空树/缺树 → unknown', () => {
  assert.equal(detectTreeContentKind(null), 'unknown')
  assert.equal(detectTreeContentKind(undefined), 'unknown')
  assert.equal(detectTreeContentKind(dir('空目录')), 'unknown')
})

test('detectTreeContentKind：网盘游戏包（安装器+修改器+升级档+校验bat）→ game', () => {
  const tree = dir('Sid Meiers Civilization VI', [
    dir('最后生还者2：重制版', [
      dir('v1.6.10721.0105', [file('GAME10111.part01.exe', 1024), file('GAME10111.part02.rar', 2 ** 30)]),
      dir('附件', [file('修改器.rar', 1024), file('升级档', [file('1.0.10402 - 1.0.10407.rar', 1024)])])
    ]),
    file('点我校验文件完整性.bat', 1024)
  ])
  assert.equal(detectTreeContentKind(tree), 'game')
})

test('detectTreeContentKind：裸 exe/msi → game', () => {
  assert.equal(detectTreeContentKind(dir('game', [file('setup.exe', 1024)])), 'game')
  assert.equal(detectTreeContentKind(dir('game', [file('install.msi', 1024)])), 'game')
})

test('detectTreeContentKind：大体积视频 → video', () => {
  const tree = dir('某电影', [file('某电影.2024.1080p.mkv', 2 * 1024 * 1024 * 1024)])
  assert.equal(detectTreeContentKind(tree), 'video')
})

test('detectTreeContentKind：季集命名小视频 → video', () => {
  const tree = dir('某剧集', [file('Show.S01E01.WEB-DL.mp4', 5 * 1024 * 1024)])
  assert.equal(detectTreeContentKind(tree), 'video')
})

test('detectTreeContentKind：游戏树里的零散小视频（预告片）不构成影视证据 → game', () => {
  const tree = dir('game', [
    file('setup.exe', 1024),
    file('trailer.mp4', 50 * 1024 * 1024)
  ])
  assert.equal(detectTreeContentKind(tree), 'game')
})

test('detectTreeContentKind：游戏与影视信号并存（混合包）→ unknown 不约束', () => {
  const tree = dir('mixed', [
    file('setup.exe', 1024),
    file('movie.mkv', 4 * 1024 * 1024 * 1024)
  ])
  assert.equal(detectTreeContentKind(tree), 'unknown')
})

test('detectTreeContentKind：纯文档树 → unknown', () => {
  const tree = dir('docs', [file('a.pdf', 1024), file('b.epub', 1024)])
  assert.equal(detectTreeContentKind(tree), 'unknown')
})

test('resolveWorkKindByTree：游戏树把 movie/tv 压成 game，其余透传', () => {
  assert.equal(resolveWorkKindByTree('movie', 'game'), 'game')
  assert.equal(resolveWorkKindByTree('tv', 'game'), 'game')
  assert.equal(resolveWorkKindByTree('game', 'game'), 'game')
  assert.equal(resolveWorkKindByTree('book', 'game'), 'book')
  assert.equal(resolveWorkKindByTree('software', 'game'), 'software')
})

test('resolveWorkKindByTree：影视树把 game 压成 movie（路由 TMDB 多类型自定）', () => {
  assert.equal(resolveWorkKindByTree('game', 'video'), 'movie')
  assert.equal(resolveWorkKindByTree('movie', 'video'), 'movie')
  assert.equal(resolveWorkKindByTree('tv', 'video'), 'tv')
})

test('resolveWorkKindByTree：unknown 全透传', () => {
  for (const k of ['movie', 'tv', 'game', 'book', 'other']) {
    assert.equal(resolveWorkKindByTree(k, 'unknown'), k)
  }
})
