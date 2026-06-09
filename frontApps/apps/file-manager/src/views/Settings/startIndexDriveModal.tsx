import { openDirectoryPicker } from '@/composables/useDirectoryPicker.tsx'

interface OpenStartIndexDriveModalOptions {
  loadRootDirectories: () => Promise<any[]>
  loadDirectoryChildren: (parent: string) => Promise<any[]>
  onConfirm: (paths: string[]) => Promise<void>
}

export async function openStartIndexDriveModal(options: OpenStartIndexDriveModalOptions): Promise<void> {
  const result = await openDirectoryPicker({
    title: '选择要扫描的目录',
    alertMessage: '可多选目录，确认后将按所选目录开始索引',
    multiple: true,
    loadRootDirectories: options.loadRootDirectories,
    loadDirectoryChildren: options.loadDirectoryChildren
  })

  if (result.confirmed && result.paths.length > 0) {
    await options.onConfirm(result.paths)
  }
}
