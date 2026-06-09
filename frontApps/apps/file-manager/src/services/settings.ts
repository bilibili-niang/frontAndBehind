import { configApi, fileApi } from '@/api'
import type { ExcludeRuleFormPayload, LocalExcludeRule, FileOpenConfig } from '@/types/settings'

export async function loadExcludeRules(): Promise<LocalExcludeRule[]> {
  const data = await configApi.getExcludeRules()
  if (data.code === 200) return data.data?.records || []
  throw new Error('加载排除规则失败')
}

export async function addExcludeRule(payload: ExcludeRuleFormPayload): Promise<void> {
  const data = await configApi.addExcludeRule(payload)
  if (!data.success) throw new Error('添加失败')
}

export async function updateExcludeRule(ruleId: number, isEnabled: boolean): Promise<void> {
  const data = await configApi.updateExcludeRule(ruleId, { is_enabled: isEnabled ? 1 : 0 } as any)
  if (!data.success) throw new Error('更新失败')
}

export async function deleteExcludeRule(ruleId: number): Promise<void> {
  const data = await configApi.deleteExcludeRule(ruleId)
  if (!data.success) throw new Error('删除失败')
}

export async function getAvailableDrives(): Promise<string[]> {
  try {
    const data = await fileApi.getAvailableDrives()
    if (data.success) return data.drives || ['C:', 'D:', 'E:']
    return ['C:', 'D:', 'E:']
  } catch (error) {
    console.error('[Settings] 获取驱动器失败:', error)
    return ['C:', 'D:', 'E:']
  }
}

export async function loadFileOpenConfigs(): Promise<FileOpenConfig[]> {
  const data = await fileApi.getOpenConfigs()
  if (data.success === false) throw new Error('获取文件打开配置失败')
  return data.configs || []
}

export async function updateFileOpenConfig(
  item: FileOpenConfig,
  openMethod: FileOpenConfig['open_method'],
  internalViewer: FileOpenConfig['internal_viewer']
): Promise<void> {
  const data = await fileApi.saveOpenConfig({
    extension: item.extension.toLowerCase(),
    openMethod,
    internalViewer: openMethod === 'internal' ? internalViewer : null
  })

  if (data.success === false) throw new Error('更新配置失败')
}
