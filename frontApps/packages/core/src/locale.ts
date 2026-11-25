/**
 * 应用语言单例(@pkg/core 与宿主应用共享,需求 .docs/11-25/admin多语言需求.md D5)
 *
 * - BaseApp 经此把语言响应式传给 antd ConfigProvider(组件内置文案随语言)
 * - 宿主(admin)的 useLocale composable 负责写入:检测/持久化/ dayjs / html lang
 * - 值域为 antd locale 包命名(zh_CN/en_US/ja_JP);i18n 侧的 zh-CN 命名在宿主做映射
 */
import { ref } from 'vue'

export type AppAntdLocale = 'zh_CN' | 'en_US' | 'ja_JP'

export const appLocale = ref<AppAntdLocale>('zh_CN')

/** i18n BCP47 → antd locale 包命名 */
export const toAntdLocale = (bcp47: string): AppAntdLocale => {
  if (bcp47.startsWith('en')) return 'en_US'
  if (bcp47.startsWith('ja')) return 'ja_JP'
  return 'zh_CN'
}
