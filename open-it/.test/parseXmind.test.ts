import { describe, expect, it } from 'vitest'
import { flattenXmind, parseXmindContent } from '@/viewers/xmind/parseXmind'

const SAMPLE = JSON.stringify({
  rootTopic: {
    title: '中心主题',
    children: {
      attached: [
        { title: '分支A', children: { attached: [{ title: 'A1' }] } },
        { title: '分支B' },
      ],
    },
  },
})

describe('parseXmindContent', () => {
  it('解析 rootTopic 树', () => {
    const { title, root } = parseXmindContent(SAMPLE)
    expect(title).toBe('中心主题')
    expect(root.children).toHaveLength(2)
    expect(root.children[0]?.children[0]?.title).toBe('A1')
  })

  it('多 sheet 取第一个', () => {
    const multi = JSON.stringify([{ rootTopic: { title: 's1' } }, { rootTopic: { title: 's2' } }])
    expect(parseXmindContent(multi).title).toBe('s1')
  })

  it('无 rootTopic 显式报错（老格式 content.xml 不静默）', () => {
    expect(() => parseXmindContent('{}')).toThrow('rootTopic')
  })

  it('flattenXmind 深度递增', () => {
    const { root } = parseXmindContent(SAMPLE)
    const flat = flattenXmind(root)
    expect(flat.map((n) => n.depth)).toEqual([0, 1, 2, 1])
    expect(flat[1]?.title).toBe('分支A')
  })
})
