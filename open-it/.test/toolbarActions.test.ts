// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import ViewerToolbar from '@/app/ViewerToolbar/ViewerToolbar.vue'

describe('ViewerToolbar 可复用容器', () => {
  it('渲染动作数组并触发 click', async () => {
    const clicked: string[] = []
    const wrapper = mount(ViewerToolbar, {
      props: {
        actions: [
          { id: 'a', label: '动作A', onClick: () => clicked.push('a') },
          { id: 'b', label: '动作B', active: true, onClick: () => clicked.push('b') },
        ],
      },
    })
    const btns = wrapper.findAll('.vt-btn')
    expect(btns).toHaveLength(2)
    await btns[0]!.trigger('click')
    expect(clicked).toEqual(['a'])
    expect(btns[1]!.classes()).toContain('active')
  })

  it('空动作数组渲染空容器', () => {
    const wrapper = mount(ViewerToolbar, { props: { actions: [] } })
    expect(wrapper.findAll('.vt-btn')).toHaveLength(0)
  })
})
