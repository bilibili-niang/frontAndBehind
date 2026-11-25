/**
 * 非组件层翻译桥（.docs/11-25/admin多语言需求.md）
 *
 * useI18n() 需要组件实例上下文；Modal.confirm / 独立函数（commonDelete、
 * assertBatchLimit 等）是命令式代码拿不到——宿主 main.ts 在 app.use(i18n) 后
 * 注册翻译函数，此处直通 i18n.global.t。
 * 未注册时（单测/独立引用）回退调用方传入的中文缺省文案。
 */
type Translator = (key: string, params?: Record<string, unknown>) => string

let translator: Translator | null = null

/** 宿主注册（main.ts 调用一次，紧跟 app.use(i18n)） */
export const setAppTranslator = (t: Translator): void => {
  translator = t
}

/** 命令式翻译：注册后走 i18n；未注册回退 fallback（中文原文） */
export const bridgeT = (key: string, fallback: string, params?: Record<string, unknown>): string => {
  if (!translator) return fallback
  return translator(key, params)
}
