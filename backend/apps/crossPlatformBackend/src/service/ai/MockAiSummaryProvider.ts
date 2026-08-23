/**
 * Mock AI 摘要 Provider
 *
 * Story: ENG-104
 * 来源：.docs/08-21/12-Resume-Share-P1交付包.md §3.4
 *
 * 实现：
 *   - 拼接 title + data 中第一个文本字段
 *   - 截断到 maxLength（默认 200）
 *   - tokensUsed 估算：1 token ≈ 2 字符
 *
 * 不做：
 *   - 不调任何外部 API
 *   - 不做语义理解
 */

import { AiSummaryInput, AiSummaryProvider, AiSummaryResult } from './AiSummaryProvider'

export class MockAiSummaryProvider implements AiSummaryProvider {
  readonly name = 'mock'

  async summarize(input: AiSummaryInput): Promise<AiSummaryResult> {
    const maxLength = input.maxLength ?? 200

    const title = (input.title || '').toString().trim()
    const firstText = extractFirstText(input.data).trim()
    const combined = [title, firstText].filter(Boolean).join(' — ')

    const summary = combined.length > maxLength
      ? combined.slice(0, maxLength) + '…'
      : combined

    return {
      summary: summary || '（简历内容为空）',
      tokensUsed: Math.ceil(summary.length / 2),
      providerName: this.name
    }
  }
}

/** 从任意 data 结构中提取第一个 string 字段值（深度优先） */
function extractFirstText(data: unknown, depth = 0): string {
  if (depth > 5) return ''
  if (typeof data === 'string') return data
  if (data == null) return ''
  if (Array.isArray(data)) {
    for (const item of data) {
      const t = extractFirstText(item, depth + 1)
      if (t) return t
    }
    return ''
  }
  if (typeof data === 'object') {
    for (const key of Object.keys(data as Record<string, unknown>)) {
      const t = extractFirstText((data as Record<string, unknown>)[key], depth + 1)
      if (t) return t
    }
  }
  return ''
}