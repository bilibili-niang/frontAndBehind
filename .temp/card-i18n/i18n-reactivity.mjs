// 定位：同一 effect 内同时读 locale ref 与 t() 结果，确认 t 是否读同一 ref
const BASE = 'file:///Z:/frontAndBehind/frontApps/node_modules/.pnpm'
const VUE = `${BASE}/vue@3.5.39_typescript@5.9.3/node_modules/vue/dist/vue.runtime.esm-bundler.js`
const I18N = `${BASE}/vue-i18n@9.14.0_vue@3.5.39_typescript@5.9.3_/node_modules/vue-i18n/dist/vue-i18n.mjs`

const { computed, effect } = await import(VUE)
const { createI18n } = await import(I18N)

const i18n = createI18n({
  legacy: false,
  locale: 'zh-CN',
  fallbackLocale: 'zh-CN',
  messages: { 'zh-CN': { hi: '你好' }, 'en-US': { hi: 'hello' } },
})

// 同一 effect 内：先读 t，再读 locale —— 若两者不一致即证明 t 读的不是这个 ref
const pairs = []
effect(() => {
  pairs.push([i18n.global.t('hi'), i18n.global.locale.value])
})

console.log('before:', JSON.stringify(pairs))

i18n.global.locale.value = 'en-US'

console.log('after :', JSON.stringify(pairs))

// 对照：computed 惰性求值
const c = computed(() => i18n.global.t('hi'))
console.log('computed:', c.value)

// 对照：effect 里直接改完再读（模拟组件重渲染时 locale 已是新值）
const late = []
effect(() => late.push(i18n.global.t('hi')))
i18n.global.locale.value = 'zh-CN'
console.log('switch-back effect:', JSON.stringify(late), 'computed:', c.value)
