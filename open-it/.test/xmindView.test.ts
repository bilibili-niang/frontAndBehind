// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

function topic(title: string, children?: unknown[]) {
  const t: Record<string, unknown> = { title }
  if (children) t.children = { attached: children }
  return t
}
const workbookJson = JSON.stringify([{ rootTopic: topic('中心主题', [topic('分支A')]) }])

vi.mock('@/services/bridge', () => ({
  readFileBytes: vi.fn(async () => {
    const { zipSync, strToU8 } = await import('fflate')
    return Array.from(zipSync({ 'content.json': strToU8(workbookJson) }))
  }),
}))

import XmindView from '@/viewers/xmind/XmindView'

function makeTab(sessionId: number | null, error: string | null = null) {
  return {
    id: 't1',
    path: 'C:/t.xmind',
    name: 't.xmind',
    sessionId,
    size: 2048,
    kind: 'xmind' as const,
    encoding: null,
    error,
    missing: false,
  }
}

describe('XmindView 会话竞态', () => {
  beforeEach(() => vi.clearAllMocks())

  it('sessionId 回填后 load 重跑并渲染节点树', async () => {
    const wrapper = mount(XmindView, { props: { tab: makeTab(null) } })
    await flushPromises()
    expect(wrapper.find('.xmind-error').exists()).toBe(true)

    await wrapper.setProps({ tab: makeTab(42) })
    await flushPromises()
    expect(wrapper.find('.xmind-error').exists()).toBe(false)
    const nodes = wrapper.findAll('.xmind-node').map((n) => n.text())
    expect(nodes[0]).toBe('中心主题')
    expect(nodes).toContain('分支A')
  })

  it('sessionId 一直为 null 只报错不崩溃', async () => {
    const wrapper = mount(XmindView, { props: { tab: makeTab(null) } })
    await flushPromises()
    expect(wrapper.find('.xmind-error').text()).toContain('会话未建立')
  })
})
