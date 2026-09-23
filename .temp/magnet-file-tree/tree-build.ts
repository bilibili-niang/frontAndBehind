/**
 * torrent info dict → share.fileTree 列结构（与网盘探测 buildFileTreeColumn 同契约）
 *
 * 树节点 { name, type:'dir'|'file', size?, children? }；上限对齐 platformProbers/probeLimits：
 * 条目 20000（超出截断标 truncated）、深度 100。
 * 根的取法（对齐网盘「单文件夹包裹的分享，根即该文件夹」）：
 *  - 单文件种子：根即文件本身
 *  - 多文件且所有 path 首段相同（发布壳目录）：根 = 该壳目录
 *  - 其余：根 = info.name 虚拟目录
 * fileCount（文件+目录总数）/totalSize 无论树是否截断都取元数据精确值。
 */

export interface FileTreeNode {
  name: string
  type: 'dir' | 'file'
  size?: number
  children?: FileTreeNode[]
}

export interface FileTreeColumn {
  version: number
  tree: FileTreeNode | null
  fileCount: number | null
  totalSize: number | null
  probedAt: string
  truncated: boolean
}

const MAX_ENTRIES = 20000
const MAX_DEPTH = 100

const dec = (v: unknown): string => (Buffer.isBuffer(v) ? v.toString('utf8') : String(v ?? ''))

interface MetaFile {
  path: string[]
  size: number
}

function collectFiles(info: Record<string, any>): MetaFile[] {
  const files: MetaFile[] = []
  if (Array.isArray(info.files)) {
    for (const f of info.files) {
      if (!Array.isArray(f?.path) || !f.path.length) continue
      const size = Number(f.length)
      if (!Number.isFinite(size) || size < 0) continue
      files.push({ path: f.path.map(dec), size })
    }
  } else if (Number.isFinite(Number(info.length))) {
    files.push({ path: [dec(info.name) || 'file'], size: Number(info.length) })
  }
  return files
}

export function buildTreeFromInfo(info: Record<string, any>): FileTreeColumn | null {
  const files = collectFiles(info)
  if (!files.length) return null
  const probedAt = new Date().toISOString()

  // 单文件种子：根即文件
  if (files.length === 1 && files[0].path.length === 1) {
    return { version: 1, tree: { name: files[0].path[0], type: 'file', size: files[0].size }, fileCount: 1, totalSize: files[0].size, probedAt, truncated: false }
  }

  // 精确计数（树可能截断，fileCount/totalSize 以元数据为准）
  let totalSize = 0
  const dirSet = new Set<string>()
  for (const f of files) {
    totalSize += f.size
    for (let i = 1; i < f.path.length; i++) dirSet.add(f.path.slice(0, i).join('/'))
  }
  const fileCount = files.length + dirSet.size

  const shell = files.every((f) => f.path.length >= 2) && files.every((f) => f.path[0] === files[0].path[0])
  const rootName = shell ? files[0].path[0] : dec(info.name) || 'torrent'
  const root: FileTreeNode = { name: rootName, type: 'dir', children: [] }

  let budget = MAX_ENTRIES - 1 // 根占一个
  let truncated = false
  build: for (const f of files) {
    const segs = shell ? f.path.slice(1) : f.path
    let cur = root
    for (let i = 0; i < segs.length - 1; i++) {
      let child = cur.children!.find((c) => c.type === 'dir' && c.name === segs[i])
      if (!child) {
        if (budget <= 0) {
          truncated = true
          break build
        }
        child = { name: segs[i], type: 'dir', children: [] }
        cur.children!.push(child)
        budget--
      }
      cur = child
    }
    if (budget <= 0) {
      truncated = true
      break
    }
    cur.children!.push({ name: segs[segs.length - 1], type: 'file', size: f.size })
    budget--
  }

  const sortRec = (node: FileTreeNode, depth: number) => {
    if (!node.children || depth > MAX_DEPTH) return
    node.children.sort((a, b) => (a.type === b.type ? (a.name < b.name ? -1 : 1) : a.type === 'dir' ? -1 : 1))
    for (const c of node.children) sortRec(c, depth + 1)
  }
  sortRec(root, 0)

  return { version: 1, tree: root, fileCount, totalSize, probedAt, truncated }
}

/** ed2k 单文件直建树（文件名/大小来自链接段，零网络） */
export function buildTreeFromEd2k(name: string, size: number): FileTreeColumn {
  return { version: 1, tree: { name, type: 'file', size }, fileCount: 1, totalSize: size, probedAt: new Date().toISOString(), truncated: false }
}
