/**
 * QuarkSaveModal - 夸克资源保存弹窗（2026-10-14 作品详情页管理员操作）
 *
 * 左栏：目标文件夹浏览器（自己网盘，逐层进入；最近使用的位置存 localStorage，最多 5 个）
 * 右栏：分享文件树勾选（文件或整个文件夹，仅夸克资源有 fid 的节点可勾）
 * 确定后调 POST /api/admin/share/quark-save 逐条转存，结果逐条 toast。
 */

import { computed, defineComponent, onMounted, ref, type PropType } from 'vue'
import { Button, Checkbox, Empty, message, Spin, Tag } from '@pkg/ui'
import { adminQuarkFolders, adminQuarkSave, type QuarkFolderItem, type ShareItem } from '@/api/share'
import type { FileTreeNode } from '@pkg/core'
import './index.scss'

/** 最近使用目标文件夹（浏览器本地，最多 5 个，最新在前） */
const RECENT_DIRS_KEY = 'share-work:quark-save-dirs:v1'
const RECENT_DIRS_MAX = 5

interface RecentDir {
  fid: string
  name: string
}

const loadRecentDirs = (): RecentDir[] => {
  try {
    const list = JSON.parse(localStorage.getItem(RECENT_DIRS_KEY) || '[]')
    return Array.isArray(list) ? list.filter((d: any) => d && typeof d.fid === 'string') : []
  } catch {
    return []
  }
}

const rememberRecentDir = (dir: RecentDir): RecentDir[] => {
  const list = [dir, ...loadRecentDirs().filter(d => d.fid !== dir.fid)].slice(0, RECENT_DIRS_MAX)
  localStorage.setItem(RECENT_DIRS_KEY, JSON.stringify(list))
  return list
}

export default defineComponent({
  name: 'QuarkSaveModal',
  props: {
    record: { type: Object as PropType<ShareItem>, required: true },
    onClose: { type: Function as PropType<() => void>, required: true }
  },
  setup(props) {
    // ---- 目标文件夹浏览器 ----
    // 路径栈（不含根目录；fid='0' 为根）。最近使用只存 {fid,name}，跳转后路径栈为单层
    const pathStack = ref<RecentDir[]>([])
    const currentFid = computed(() => pathStack.value[pathStack.value.length - 1]?.fid ?? '0')
    const currentName = computed(() => pathStack.value[pathStack.value.length - 1]?.name ?? '根目录')
    const folders = ref<QuarkFolderItem[]>([])
    const foldersLoading = ref(false)
    const recentDirs = ref<RecentDir[]>(loadRecentDirs())

    const loadFolders = async (fid: string) => {
      foldersLoading.value = true
      try {
        const res = await adminQuarkFolders(fid)
        if (res?.isSuccess()) folders.value = res.getData()?.folders ?? []
      } finally {
        foldersLoading.value = false
      }
    }
    onMounted(() => loadFolders(currentFid.value))

    const enterFolder = (folder: QuarkFolderItem) => {
      pathStack.value = [...pathStack.value, { fid: folder.fid, name: folder.name }]
      loadFolders(folder.fid)
    }
    const jumpTo = (depth: number) => {
      // depth = 保留的栈层数（0 = 回根目录）
      pathStack.value = pathStack.value.slice(0, depth)
      loadFolders(currentFid.value)
    }
    const useRecentDir = (dir: RecentDir) => {
      pathStack.value = [dir]
      loadFolders(dir.fid)
    }

    // ---- 文件树勾选 ----
    const treeRoot = computed<FileTreeNode | null>(() => (props.record as any)?.fileTree?.tree ?? null)
    const checkedFids = ref<string[]>([])
    const expandedKeys = ref<Set<string>>(new Set())

    const toggleExpand = (key: string) => {
      const next = new Set(expandedKeys.value)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      expandedKeys.value = next
    }

    const onCheck = (node: FileTreeNode, checked: boolean) => {
      const fid = String(node.fid)
      const set = new Set(checkedFids.value)
      if (checked) set.add(fid)
      else set.delete(fid)
      checkedFids.value = [...set]
    }

    const renderNode = (node: FileTreeNode, key: string, depth: number) => (
      <div class="quark-save-modal__tree-node" style={{ paddingLeft: `${depth * 18}px` }}>
        <div class="quark-save-modal__tree-row">
          {node.type === 'dir' && (node.children?.length ?? 0) > 0 ? (
            <button
              type="button"
              class="quark-save-modal__tree-caret"
              onClick={() => toggleExpand(key)}
            >
              {expandedKeys.value.has(key) ? '▾' : '▸'}
            </button>
          ) : (
            <span class="quark-save-modal__tree-caret" />
          )}
          {node.fid ? (
            <Checkbox
              checked={checkedFids.value.includes(String(node.fid))}
              onChange={(e: any) => onCheck(node, e.target.checked)}
            />
          ) : null}
          <span
            class={['quark-save-modal__tree-name', node.type === 'dir' && 'quark-save-modal__tree-name--dir']}
            title={node.name}
          >
            {node.name}
          </span>
          {node.type === 'dir' && <Tag size="small" class="quark-save-modal__tree-tag">文件夹</Tag>}
        </div>
        {node.type === 'dir' && expandedKeys.value.has(key)
          ? (node.children ?? []).map((child, i) => renderNode(child, `${key}-${i}`, depth + 1))
          : null}
      </div>
    )

    // ---- 保存 ----
    const saving = ref(false)
    const handleSave = async () => {
      if (!checkedFids.value.length) return
      saving.value = true
      try {
        const res = await adminQuarkSave(props.record.id, checkedFids.value, currentFid.value)
        if (res?.isSuccess()) {
          const results = res.getData()?.results ?? []
          const okItems = results.filter(r => r.ok)
          const failItems = results.filter(r => !r.ok)
          if (okItems.length) {
            rememberRecentDir({ fid: currentFid.value, name: currentName.value })
            recentDirs.value = loadRecentDirs()
            message.success(`已保存 ${okItems.length} 项到「${currentName.value}」`)
          }
          for (const fail of failItems.slice(0, 3)) {
            message.error(`「${fail.name}」保存失败：${fail.message || '未知错误'}`)
          }
          if (failItems.length > 3) message.error(`另有 ${failItems.length - 3} 项失败，详见控制台`)
          if (failItems.length) console.warn('[QuarkSave] 失败明细', failItems)
          props.onClose()
        }
      } finally {
        saving.value = false
      }
    }

    return () => (
      <div class="quark-save-modal">
        <div class="quark-save-modal__dirs">
          <div class="quark-save-modal__pane-title">保存到我的夸克网盘</div>
          {recentDirs.value.length > 0 && (
            <div class="quark-save-modal__recent">
              <span class="quark-save-modal__recent-label">最近使用</span>
              {recentDirs.value.map(dir => (
                <Button key={dir.fid} size="small" onClick={() => useRecentDir(dir)}>
                  {dir.name}
                </Button>
              ))}
            </div>
          )}
          <div class="quark-save-modal__breadcrumb">
            <button type="button" class="quark-save-modal__crumb" onClick={() => jumpTo(0)}>
              根目录
            </button>
            {pathStack.value.map((seg, i) => (
              <>
                <span class="quark-save-modal__crumb-sep">/</span>
                <button
                  type="button"
                  class={[
                    'quark-save-modal__crumb',
                    i === pathStack.value.length - 1 && 'quark-save-modal__crumb--current'
                  ]}
                  onClick={() => jumpTo(i + 1)}
                >
                  {seg.name}
                </button>
              </>
            ))}
          </div>
          <div class="quark-save-modal__folder-list">
            {foldersLoading.value ? (
              <div class="quark-save-modal__loading"><Spin /></div>
            ) : folders.value.length === 0 ? (
              <Empty description="暂无子文件夹" image={Empty.PRESENTED_IMAGE_SIMPLE} />
            ) : (
              folders.value.map(folder => (
                <button
                  key={folder.fid}
                  type="button"
                  class="quark-save-modal__folder"
                  onClick={() => enterFolder(folder)}
                >
                  📁 {folder.name}
                </button>
              ))
            )}
          </div>
        </div>
        <div class="quark-save-modal__tree">
          <div class="quark-save-modal__pane-title">选择要保存的资源</div>
          <div class="quark-save-modal__tree-body">
            {treeRoot.value
              ? (treeRoot.value.children ?? []).map((child, i) => renderNode(child, `node-${i}`, 0))
              : <Empty description="该资源尚无文件树" image={Empty.PRESENTED_IMAGE_SIMPLE} />}
          </div>
        </div>
        <div class="quark-save-modal__footer">
          <span class="quark-save-modal__summary">
            已选 {checkedFids.value.length} 项 → 「{currentName.value}」
          </span>
          <span class="quark-save-modal__footer-actions">
            <Button onClick={props.onClose}>取消</Button>
            <Button
              type="primary"
              loading={saving.value}
              disabled={checkedFids.value.length === 0}
              onClick={handleSave}
            >
              保存
            </Button>
          </span>
        </div>
      </div>
    )
  }
})
