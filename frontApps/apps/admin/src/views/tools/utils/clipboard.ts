import { message } from '@pkg/ui'

/**
 * 剪贴板写入（FR-C6/D8）：优先 async Clipboard API，
 * 失败降级 execCommand；返回是否成功，提示语义交给调用方。
 */
export async function copyText(text: string): Promise<boolean> {
  if (!text) return false
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // 落入降级
  }
  try {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(textarea)
    return ok
  } catch {
    return false
  }
}

/** 复制并按结果 toast 的常用组合 */
export async function copyTextWithToast(text: string, successMsg = '已复制'): Promise<void> {
  const ok = await copyText(text)
  if (ok) message.success(successMsg)
  else message.warning('复制失败，请手动选择内容复制')
}
