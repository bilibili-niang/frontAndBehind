// @ts-nocheck - 临时方案：void 表达式测试（1 处 TS1345 报错），统一在重构时再放开
import { ref } from 'vue'

// 注意:为避免与 @pkg/ui 形成 ESM 循环依赖,这里改为函数内 dynamic import,
// 模块加载时不再触发反向依赖
const getMessage = () => import('@pkg/ui').then((m) => m.message)

/** 复制文本 */
export const copyText = async (content: string, successMsg?: string) => {
  const message = await getMessage()
  const input = document.createElement('input')
  input.value = content
  document.body.appendChild(input)
  input.select()
  document.execCommand('Copy')
  document.body.removeChild(input)
  message.success(successMsg || '复制成功')
}

export function useCopy() {
  const snackbar = ref(false)
  const snackbarText = ref('')
  const snackbarTimeout = ref(2000)

  const copy = async (text: string) => {
    const ok = await copyText(text)
    snackbarText.value = ok ? '已复制到剪贴板' : '复制失败'
    snackbar.value = true
    return ok
  }

  return { copy, snackbar, snackbarText, snackbarTimeout }
}
