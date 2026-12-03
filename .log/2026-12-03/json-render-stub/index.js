import { defineComponent, h } from 'vue'

// 临时自测 stub：仅满足路由 meta eager 扫描时的模块解析，不参与业务逻辑
const z = new Proxy(function () {}, {
  get: () => z,
  apply: () => z
})

export { z }
export const schema = z
export const defineCatalog = (_schema, cfg) => cfg || {}
export const defineRegistry = () => ({})
export const JSONUIProvider = defineComponent({
  name: 'StubJSONUIProvider',
  setup(_props, { slots }) {
    return () => h('div', slots.default?.())
  }
})
export const Renderer = defineComponent({
  name: 'StubRenderer',
  setup() {
    return () => h('div')
  }
})
