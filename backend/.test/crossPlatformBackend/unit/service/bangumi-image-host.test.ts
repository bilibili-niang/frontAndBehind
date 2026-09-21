import assert from 'node:assert/strict'
import test from 'node:test'
import { rewriteImageHost } from '@/service/Share/MetaProvider/bangumiProvider'

test('rewriteImageHost：lain.bgm.tv 替换为 lain.fight4beauty.com', () => {
  assert.equal(
    rewriteImageHost('https://lain.bgm.tv/pic/cover/l/8e/8e4f3c5d.jpg'),
    'https://lain.fight4beauty.com/pic/cover/l/8e/8e4f3c5d.jpg'
  )
})

test('rewriteImageHost：已替换为反代域名时幂等（第二次调用 no-op）', () => {
  const once = rewriteImageHost('https://lain.bgm.tv/pic/cover/x.jpg')
  const twice = rewriteImageHost(once)
  assert.equal(twice, 'https://lain.fight4beauty.com/pic/cover/x.jpg')
  assert.equal(once, twice, '第二次调用不应产生新替换')
})

test('rewriteImageHost：null / undefined / 空串 透传为 null', () => {
  assert.equal(rewriteImageHost(null), null)
  assert.equal(rewriteImageHost(undefined), null)
  assert.equal(rewriteImageHost(''), null)
})

test('rewriteImageHost：非 lain.bgm.tv 域保持原样（不误伤）', () => {
  // bangumi API 同域但非图片（API 走 bgm 反代不是 lain）
  assert.equal(
    rewriteImageHost('https://api.bgm.tv/v0/subjects/123'),
    'https://api.bgm.tv/v0/subjects/123'
  )
  // 攻击者构造的同子串恶意域——host 边界正则不命中
  assert.equal(
    rewriteImageHost('https://lain.lain.bgm.tv.evil.com/pic.jpg'),
    'https://lain.lain.bgm.tv.evil.com/pic.jpg',
    '精确子串匹配不命中非 lain.bgm.tv 结尾'
  )
  // 协议分隔但 host 不同
  assert.equal(
    rewriteImageHost('https://x.bgm.tv/pic.jpg'),
    'https://x.bgm.tv/pic.jpg',
    '同 bgm.tv 但非 lain 的域不替换'
  )
  // 空协议
  assert.equal(rewriteImageHost('//lain.bgm.tv/pic.jpg'), '//lain.fight4beauty.com/pic.jpg')
})

test('rewriteImageHost：https/http 协议头均覆盖', () => {
  assert.equal(rewriteImageHost('http://lain.bgm.tv/pic.jpg'), 'http://lain.fight4beauty.com/pic.jpg')
  assert.equal(rewriteImageHost('https://lain.bgm.tv/pic.jpg'), 'https://lain.fight4beauty.com/pic.jpg')
})

test('rewriteImageHost：subpath 路径不受影响', () => {
  assert.equal(
    rewriteImageHost('https://lain.bgm.tv/r/800/pic/cover/l/8e/8e4f3c5d.jpg?a=1&b=2'),
    'https://lain.fight4beauty.com/r/800/pic/cover/l/8e/8e4f3c5d.jpg?a=1&b=2'
  )
})