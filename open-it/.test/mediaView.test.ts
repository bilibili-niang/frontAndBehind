// @vitest-environment jsdom
// MediaView 组件测试：双形态分流 / error 态 / 卸载停播 / media-key 键位 / 工具栏动作
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import type { VueWrapper } from '@vue/test-utils'

const convertFileSrc = vi.fn((p: string) => `asset://localhost/${encodeURIComponent(p)}`)

vi.mock('@tauri-apps/api/core', () => ({
  convertFileSrc: (p: string) => convertFileSrc(p),
}))

const openOpener = vi.fn()
vi.mock('@tauri-apps/plugin-opener', () => ({
  open: (...args: unknown[]) => openOpener(...args),
}))

import MediaView from '../src/viewers/media/MediaView'
import type { Tab } from '../src/stores/tabs'

function makeTab(path: string): Tab {
  return {
    id: 't1',
    path,
    name: path.split(/[\\/]/).pop() ?? path,
    sessionId: 1,
    size: 1024,
    kind: 'media',
    encoding: null,
    error: null,
    missing: false,
  }
}

/** jsdom 的 HTMLMediaElement 不实现播放族方法，全部换成 spy */
function stubMediaPrototype(): void {
  HTMLMediaElement.prototype.play = vi.fn(() => Promise.resolve()) as unknown as typeof HTMLMediaElement.prototype.play
  HTMLMediaElement.prototype.pause = vi.fn()
  HTMLMediaElement.prototype.load = vi.fn()
}

async function mountView(path: string): Promise<VueWrapper> {
  return mount(MediaView, { props: { tab: makeTab(path) } })
}

beforeEach(() => {
  stubMediaPrototype()
  convertFileSrc.mockClear()
  openOpener.mockClear()
})

describe('MediaView 双形态分流', () => {
  it('视频扩展名渲染 <video>', async () => {
    const w = await mountView('C:\\v\\demo.mp4')
    expect(w.find('video').exists()).toBe(true)
    expect(w.find('audio').exists()).toBe(false)
    expect(convertFileSrc).toHaveBeenCalledWith('C:\\v\\demo.mp4')
    w.unmount()
  })

  it('音频扩展名渲染 <audio> 并带文件名指示', async () => {
    const w = await mountView('C:\\v\\song.flac')
    expect(w.find('audio').exists()).toBe(true)
    expect(w.find('video').exists()).toBe(false)
    expect(w.text()).toContain('song.flac')
    w.unmount()
  })

  it('mkv 走视频形态、m4a 走音频形态', async () => {
    const mv = await mountView('C:\\v\\clip.mkv')
    expect(mv.find('video').exists()).toBe(true)
    mv.unmount()
    const ma = await mountView('C:\\v\\memo.m4a')
    expect(ma.find('audio').exists()).toBe(true)
    ma.unmount()
  })
})

describe('MediaView 错误态', () => {
  it('media 元素 error 事件出横幅 + 系统程序打开按钮', async () => {
    const w = await mountView('C:\\v\\broken.mp4')
    await w.find('video').trigger('error')
    expect(w.text()).toContain('无法解码')
    await w.find('.media-open-system').trigger('click')
    await flushPromises()
    expect(openOpener).toHaveBeenCalledWith('C:\\v\\broken.mp4')
    w.unmount()
  })
})

describe('MediaView 生命周期', () => {
  it('卸载时停播 + 清 src（关标签不出声残留）', async () => {
    const w = await mountView('C:\\v\\demo.mp4')
    const el = w.find('video').element as HTMLVideoElement
    const pauseSpy = vi.spyOn(el, 'pause')
    const loadSpy = vi.spyOn(el, 'load')
    w.unmount()
    expect(pauseSpy).toHaveBeenCalled()
    expect(el.getAttribute('src')).toBeNull()
    expect(loadSpy).toHaveBeenCalled()
  })

  it('切标签路径变化时错误态复位', async () => {
    const w = await mountView('C:\\v\\broken.mp4')
    await w.find('video').trigger('error')
    expect(w.text()).toContain('无法解码')
    await w.setProps({ tab: makeTab('C:\\v\\other.mp4') })
    expect(w.text()).not.toContain('无法解码')
    w.unmount()
  })
})

describe('MediaView 键位与工具栏', () => {
  it('openit/media-key 事件驱动播放暂停与跳转', async () => {
    const w = await mountView('C:\\v\\demo.mp4')
    const el = w.find('video').element as HTMLVideoElement
    el.currentTime = 30
    Object.defineProperty(el, 'duration', { value: 100, configurable: true })
    Object.defineProperty(el, 'paused', { value: true, configurable: true })

    window.dispatchEvent(new CustomEvent('openit/media-key', { detail: 'space' }))
    expect(el.play).toHaveBeenCalled()

    Object.defineProperty(el, 'paused', { value: false, configurable: true })
    window.dispatchEvent(new CustomEvent('openit/media-key', { detail: 'space' }))
    expect(el.pause).toHaveBeenCalled()

    window.dispatchEvent(new CustomEvent('openit/media-key', { detail: 'left' }))
    expect(el.currentTime).toBe(25)
    window.dispatchEvent(new CustomEvent('openit/media-key', { detail: 'right' }))
    expect(el.currentTime).toBe(30)
    w.unmount()
  })

  it('倍速循环切换：1x→1.5x→2x→0.5x，循环开关写 loop', async () => {
    const w = await mountView('C:\\v\\demo.mp4')
    const el = w.find('video').element as HTMLVideoElement
    const rateBtn = w.findAll('.vt-btn').find((b) => b.text().endsWith('x'))
    const loopBtn = w.findAll('.vt-btn').find((b) => b.text() === '循环')
    expect(rateBtn).toBeDefined()
    expect(loopBtn).toBeDefined()

    expect(rateBtn!.text()).toBe('1x')
    await rateBtn!.trigger('click')
    expect(rateBtn!.text()).toBe('1.5x')
    await rateBtn!.trigger('click')
    expect(rateBtn!.text()).toBe('2x')
    await rateBtn!.trigger('click')
    expect(rateBtn!.text()).toBe('0.5x')

    expect(el.loop).toBe(false)
    await loopBtn!.trigger('click')
    expect(el.loop).toBe(true)
    w.unmount()
  })
})
