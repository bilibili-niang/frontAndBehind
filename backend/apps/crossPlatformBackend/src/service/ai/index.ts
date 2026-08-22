/**
 * AI Provider 工厂
 *
 * Story: ENG-104
 * 来源：.docs/08-21/12-Resume-Share-P1交付包.md §3.4
 *
 * 选择策略：
 *   - env AI_PROVIDER=mock（默认）→ MockAiSummaryProvider
 *   - env AI_PROVIDER=openai → OpenAiSummaryProvider（待实装）
 *   - 未知值 → 抛错（fail fast）
 */

import { AiSummaryProvider } from './AiSummaryProvider'
import { MockAiSummaryProvider } from './MockAiSummaryProvider'

let cached: AiSummaryProvider | null = null

export function getAiSummaryProvider(): AiSummaryProvider {
  if (cached) return cached

  const name = (process.env.AI_PROVIDER || 'mock').toLowerCase()
  switch (name) {
    case 'mock':
      cached = new MockAiSummaryProvider()
      return cached
    // case 'openai': cached = new OpenAiSummaryProvider(); return cached
    default:
      throw new Error(`[AI Provider] 未知的 AI_PROVIDER=${name}，目前仅支持 mock`)
  }
}

export { AiSummaryProvider, AiSummaryInput, AiSummaryResult } from './AiSummaryProvider'