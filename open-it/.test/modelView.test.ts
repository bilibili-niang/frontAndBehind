// @vitest-environment jsdom
// ModelView 组件测试：Loader 分流 / 超限护栏 / 错误态 / 卸载 dispose
// jsdom 无 WebGL——three 全家 mock（真渲染路径由真机 CDP 探针覆盖）
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import type { VueWrapper } from '@vue/test-utils'

const convertFileSrc = vi.fn((p: string) => `http://asset.localhost/${encodeURIComponent(p)}`)
vi.mock('@tauri-apps/api/core', () => ({
  convertFileSrc: (p: string) => convertFileSrc(p),
}))

const openOpener = vi.fn()
vi.mock('@tauri-apps/plugin-opener', () => ({
  open: (...args: unknown[]) => openOpener(...args),
}))

// ---- three stub 家族 ----
const vector3Stub = { x: 0, y: 0, z: 0, copy: vi.fn(), set: vi.fn() }
const box3Stub = {
  isEmpty: () => false,
  getCenter: () => ({ ...vector3Stub }),
  getSize: () => ({ ...vector3Stub, length: () => 2 }),
}
const rendererInstance = {
  setPixelRatio: vi.fn(),
  setSize: vi.fn(),
  render: vi.fn(),
  dispose: vi.fn(),
  forceContextLoss: vi.fn(),
}
const geometryStub = {
  computeVertexNormals: vi.fn(),
  dispose: vi.fn(),
  getAttribute: () => ({ count: 12 }),
}
const materialStub = { wireframe: false, dispose: vi.fn(), map: null }
const meshStub = {
  isMesh: true,
  geometry: geometryStub,
  material: materialStub,
  traverse: undefined as unknown as (cb: (o: unknown) => void) => void,
}
const objRootStub = {
  traverse(cb: (o: unknown) => void): void {
    cb(meshStub)
  },
}

vi.mock('three', () => {
  class WebGLRenderer {
    constructor(_opts: unknown) {
      Object.assign(this, rendererInstance)
    }
  }
  class Box3 {
    setFromObject = vi.fn(() => box3Stub)
    isEmpty = () => false
    getCenter = () => ({ ...vector3Stub })
    getSize = () => ({ ...vector3Stub, length: () => 2 })
  }
  return {
    WebGLRenderer,
    Box3,
    Vector3: class {
      copy = vi.fn()
      set = vi.fn()
      x = 0
      y = 0
      z = 0
      length = () => 2
    },
    Scene: class {
      background = null
      add = vi.fn()
    },
    PerspectiveCamera: class {
      aspect = 1
      near = 0
      far = 1
      position = { ...vector3Stub }
      updateProjectionMatrix = vi.fn()
    },
    HemisphereLight: class {},
    DirectionalLight: class {
      position = { set: vi.fn() }
    },
    Color: class {},
    Mesh: class {
      geometry = geometryStub
      material = materialStub
      traverse = (cb: (o: unknown) => void): void => cb(this)
    },
    MeshStandardMaterial: class {},
  }
})

// OrbitControls mock：latest 指向最新实例（autoRotate 是实例属性，断言要打在实例上）
vi.mock('three/examples/jsm/controls/OrbitControls.js', () => ({
  OrbitControls: class {
    static latest: { autoRotate: boolean } | null = null
    object = { position: { ...vector3Stub }, near: 0, far: 1, updateProjectionMatrix: vi.fn() }
    target = { ...vector3Stub }
    autoRotate = false
    enableDamping = false
    update = vi.fn()
    dispose = vi.fn()
    constructor(_cam: unknown, _dom: unknown) {
      OrbitControls.latest = this
    }
  },
}))

const gltfParse = vi.fn((_buf: unknown, _path: string, onLoad: (g: unknown) => void) => onLoad({ scene: objRootStub }))
vi.mock('three/examples/jsm/loaders/GLTFLoader.js', () => ({
  GLTFLoader: class {
    parse = gltfParse
  },
}))

const stlParse = vi.fn(() => geometryStub)
vi.mock('three/examples/jsm/loaders/STLLoader.js', () => ({
  STLLoader: class {
    parse = stlParse
  },
}))

const objParse = vi.fn(() => objRootStub)
vi.mock('three/examples/jsm/loaders/OBJLoader.js', () => ({
  OBJLoader: class {
    parse = objParse
  },
}))

import ModelView from '../src/viewers/model/ModelView'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { Tab } from '../src/stores/tabs'

function makeTab(path: string): Tab {
  return {
    id: 't1',
    path,
    name: path.split(/[\\/]/).pop() ?? path,
    sessionId: 1,
    size: 4096,
    kind: 'model',
    encoding: null,
    error: null,
    missing: false,
  }
}

async function mountView(path: string): Promise<VueWrapper> {
  return mount(ModelView, { props: { tab: makeTab(path) } })
}

beforeEach(() => {
  vi.clearAllMocks()
  globalThis.fetch = vi.fn(async () => ({ arrayBuffer: async () => new ArrayBuffer(2048) }) as Response)
  // jsdom 容器尺寸
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: 800 })
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 600 })
  // jsdom 无 ResizeObserver（组件监听容器尺寸用）
  class RO {
    observe = vi.fn()
    disconnect = vi.fn()
    unobserve = vi.fn()
  }
  globalThis.ResizeObserver = RO as unknown as typeof ResizeObserver
})

describe('ModelView Loader 分流', () => {
  it('glb 走 GLTFLoader.parse 并渲染画布 + 统计', async () => {
    const w = await mountView('C:\\m\\part.glb')
    await flushPromises()
    expect(gltfParse).toHaveBeenCalled()
    expect(w.find('.model-canvas').exists()).toBe(true)
    expect(w.find('.model-stats').text()).toContain('12')
    // 2KB 样本出 KB 单位；小样本出 B 单位（避免「0KB」瑕疵）——两断言分流
    expect(w.find('.model-stats').text()).toContain('KB')
    expect(w.find('.model-error').exists()).toBe(false)
    w.unmount()
  })

  it('stl 走 STLLoader、obj 走 OBJLoader（文本解码）', async () => {
    const s = await mountView('C:\\m\\print.stl')
    await flushPromises()
    expect(stlParse).toHaveBeenCalled()
    s.unmount()

    const o = await mountView('C:\\m\\mesh.obj')
    await flushPromises()
    expect(objParse).toHaveBeenCalled()
    o.unmount()
  })
})

describe('ModelView 护栏与错误态', () => {
  it('超 300MB 前置报错，不进 Loader', async () => {
    const big = { byteLength: 301 * 1024 * 1024 } as ArrayBuffer
    globalThis.fetch = vi.fn(async () => ({ arrayBuffer: async () => big }) as Response)
    const w = await mountView('C:\\m\\huge.glb')
    await flushPromises()
    expect(w.find('.model-error').text()).toContain('300MB')
    expect(gltfParse).not.toHaveBeenCalled()
    w.unmount()
  })

  it('parse 失败出错误横幅 + 系统程序打开', async () => {
    gltfParse.mockImplementationOnce((_b: unknown, _p: string, _ok: unknown, onErr: (e: Error) => void) =>
      onErr(new Error('Could not load external bin')),
    )
    const w = await mountView('C:\\m\\broken.glb')
    await flushPromises()
    expect(w.find('.model-error').text()).toContain('glb 单文件')
    await w.find('.model-open-system').trigger('click')
    await flushPromises()
    expect(openOpener).toHaveBeenCalledWith('C:\\m\\broken.glb')
    w.unmount()
  })
})

describe('ModelView 生命周期', () => {
  it('卸载时 renderer dispose + forceContextLoss（GPU 内存回收）', async () => {
    const w = await mountView('C:\\m\\part.glb')
    await flushPromises()
    w.unmount()
    expect(rendererInstance.dispose).toHaveBeenCalled()
    expect(rendererInstance.forceContextLoss).toHaveBeenCalled()
  })

  it('操作栏：线框开关写材质、自动旋转写 controls', async () => {
    const w = await mountView('C:\\m\\part.glb')
    await flushPromises()
    const wireBtn = w.findAll('.vt-btn').find((b) => b.text() === '线框')
    const spinBtn = w.findAll('.vt-btn').find((b) => b.text() === '自动旋转')
    await wireBtn!.trigger('click')
    expect(materialStub.wireframe).toBe(true)
    await spinBtn!.trigger('click')
    expect(OrbitControls.latest!.autoRotate).toBe(true)
    w.unmount()
  })
})
