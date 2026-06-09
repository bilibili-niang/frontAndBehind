/**
 * 目录遍历抽象层
 *
 * 提供统一的目录遍历接口，支持两种实现：
 * 1. NativeWalker - 基于 Node.js fs 原生 API
 * 2. FsWalkWalker - 基于 @nodelib/fs.walk 高性能实现
 *
 * 默认使用 FsWalkWalker，支持降级到 NativeWalker。
 */

import fs from 'fs/promises'
import path from 'path'

export interface WalkEntry {
  /** 文件/目录完整路径 */
  fullPath: string
  /** 文件名 */
  name: string
  /** 是否为目录 */
  isDirectory: boolean
}

export interface WalkerOptions {
  /** 是否需要深度优先遍历 */
  deepFirst?: boolean
  /** 最大并发数 */
  concurrency?: number
  /** 过滤函数，返回 false 则跳过该条目 */
  filter?: (entry: WalkEntry) => boolean | Promise<boolean>
  /** 错误处理函数 */
  onError?: (error: Error, entryPath: string) => void
}

/**
 * 遍历器接口
 */
export interface IWalker {
  /** 遍历指定目录，返回所有符合条件的条目 */
  walk(rootPath: string, options?: WalkerOptions): Promise<WalkEntry[]>
  /** 遍历指定目录，回调每个条目（流式） */
  walkAsync(rootPath: string, visitor: (entry: WalkEntry) => Promise<void>, options?: WalkerOptions): Promise<void>
}

/**
 * 基于 Node.js 原生 fs API 的遍历器
 */
export class NativeWalker implements IWalker {
  async walk(rootPath: string, options: WalkerOptions = {}): Promise<WalkEntry[]> {
    const entries: WalkEntry[] = []
    await this.walkAsync(rootPath, async (entry) => {
      entries.push(entry)
    }, options)
    return entries
  }

  async walkAsync(
    rootPath: string,
    visitor: (entry: WalkEntry) => Promise<void>,
    options: WalkerOptions = {}
  ): Promise<void> {
    const { filter, onError, concurrency = 4 } = options

    const processDir = async (dirPath: string): Promise<void> => {
      let dirents: fs.Dirent[]
      try {
        dirents = await fs.readdir(dirPath, { withFileTypes: true })
      } catch (error) {
        onError?.(error instanceof Error ? error : new Error(String(error)), dirPath)
        return
      }

      // 分离文件和目录
      const files: string[] = []
      const dirs: string[] = []

      for (const dirent of dirents) {
        const fullPath = path.join(dirPath, dirent.name)
        const entry: WalkEntry = {
          fullPath,
          name: dirent.name,
          isDirectory: dirent.isDirectory()
        }

        // 应用过滤器
        if (filter) {
          try {
            const shouldInclude = await filter(entry)
            if (!shouldInclude) continue
          } catch (error) {
            onError?.(error instanceof Error ? error : new Error(String(error)), fullPath)
            continue
          }
        }

        if (dirent.isDirectory()) {
          dirs.push(fullPath)
        } else {
          files.push(fullPath)
        }
      }

      // 先处理文件
      for (const filePath of files) {
        await visitor({ fullPath: filePath, name: path.basename(filePath), isDirectory: false })
      }

      // 并行处理子目录（限制并发）
      for (let i = 0; i < dirs.length; i += concurrency) {
        const batch = dirs.slice(i, i + concurrency)
        await Promise.all(batch.map((d) => processDir(d)))
      }
    }

    await processDir(rootPath)
  }
}

/**
 * 基于 @nodelib/fs.walk 的高性能遍历器
 */
export class FsWalkWalker implements IWalker {
  async walk(rootPath: string, options: WalkerOptions = {}): Promise<WalkEntry[]> {
    const entries: WalkEntry[] = []
    await this.walkAsync(rootPath, async (entry) => {
      entries.push(entry)
    }, options)
    return entries
  }

  async walkAsync(
    rootPath: string,
    visitor: (entry: WalkEntry) => Promise<void>,
    options: WalkerOptions = {}
  ): Promise<void> {
    const { filter, onError } = options

    try {
      // 动态导入 @nodelib/fs.walk
      const { walkStream } = await import('@nodelib/fs.walk')

      await new Promise<void>((resolve, reject) => {
        const stream = walkStream(rootPath, {
          entryFilter: (entry) => {
            try {
              // dirent is available in entry
              const walkEntry: WalkEntry = {
                fullPath: entry.path,
                name: entry.name,
                isDirectory: entry.dirent?.isDirectory?.() ?? false
              }
              if (filter) {
                return filter(walkEntry) as boolean
              }
              return true
            } catch {
              return true
            }
          },
          errorFilter: (error) => {
            onError?.(error, error.path || rootPath)
            // 返回 true 表示跳过该错误继续遍历
            return true
          }
        })

        stream.on('data', async (entry) => {
          if (entry.dirent?.isFile?.()) {
            await visitor({
              fullPath: entry.path,
              name: entry.name,
              isDirectory: false
            })
          }
        })

        stream.on('error', (error) => {
          onError?.(error, rootPath)
          reject(error)
        })

        stream.on('end', () => {
          resolve()
        })
      })
    } catch {
      // 降级到 NativeWalker
      const nativeWalker = new NativeWalker()
      await nativeWalker.walkAsync(rootPath, visitor, options)
    }
  }
}

/**
 * 懒加载单例
 */
let _walker: IWalker | null = null

/**
 * 获取遍历器实例（默认使用 FsWalkWalker，失败时降级到 NativeWalker）
 */
export function getWalker(): IWalker {
  if (!_walker) {
    try {
      require.resolve('@nodelib/fs.walk')
      _walker = new FsWalkWalker()
    } catch {
      console.warn('[Walker] @nodelib/fs.walk 不可用，降级到原生实现')
      _walker = new NativeWalker()
    }
  }
  return _walker
}

/**
 * 重置单例（用于测试）
 */
export function resetWalker(): void {
  _walker = null
}