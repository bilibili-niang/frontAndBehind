import type {
  LocalExcludeRule as ApiLocalExcludeRule,
  ExcludeRuleFormPayload as ApiExcludeRuleFormPayload
} from '@/api'
import type { FileOpenConfig as ApiFileOpenConfig } from '@/api'

export type LocalExcludeRule = ApiLocalExcludeRule
export type ExcludeRuleFormPayload = ApiExcludeRuleFormPayload
export type FileOpenConfig = ApiFileOpenConfig

export interface DatabaseStats {
  dbPath: string
  fileSizeBytes: number
  fileSizeMB: number
  tableCounts: Record<string, number>
  lastIndexed: string | null
}
