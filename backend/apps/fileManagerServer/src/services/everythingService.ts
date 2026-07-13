/**
 * @file Everything 服务
 * @description 封装 Everything 命令行工具（ES.exe），提供文件搜索功能。
 *              通过 NTFS MFT 实时索引，替代传统的文件系统遍历扫描。
 */

import { execFile, spawn, type ChildProcess } from 'child_process'
import { promisify } from 'util'
import path from 'path'

const execFileAsync = promisify(execFile)

/** 搜索选项 */
export interface SearchOptions {
  /** 搜索关键词（支持 Everything 语法） */
  query: string
  /** 限定目录 */
  path?: string
  /** 文件扩展名（多个用分号分隔，如 "mp4;avi;mkv"） */
  extension?: string
  /** 最小大小（MB） */
  minSize?: number
  /** 最大大小（MB） */
  maxSize?: number
  /** 结果数量限制 */
  limit?: number
  /** 分页偏移 */
  offset?: number
}

/** 文件搜索结果 */
export interface FileResult {
  /** 文件名 */
  name: string
  /** 完整路径（如 D:\Videos\test.mp4） */
  path: string
  /** 扩展名（不含点号） */
  extension: string
  /** 文件大小（字节） */
  size: number
  /** 修改时间 */
  dateModified: Date
  /** 创建时间 */
  dateCreated: Date
}

/** Everything 索引状态 */
export interface IndexStatus {
  /** Everything 是否在运行 */
  isRunning: boolean
  /** Everything 是否就绪（IPC 可用） */
  isReady: boolean
  /** Everything 版本号 */
  version: string
}

/**
 * Everything 服务（单例）
 *
 * 通过 ES.exe 命令行工具查询 Everything 的文件索引。
 * Everything 通过读取 NTFS MFT 实时维护文件索引，比传统扫描快 100 倍+。
 *
 * @example
 * ```typescript
 * const everything = EverythingService.getInstance()
 * await everything.start()
 *
 * const files = await everything.search({
 *   query: '*.mp4',
 *   path: 'D:\\Videos',
 *   minSize: 100,
 *   limit: 50
 * })
 * ```
 */
export class EverythingService {
  private static instance: EverythingService

  /** ES.exe 路径 */
  private readonly esPath: string
  /** Everything.exe 路径 */
  private readonly everythingPath: string
  /** Everything 进程 */
  private everythingProcess: ChildProcess | null = null
  /** 是否就绪 */
  private isReady = false

  private constructor() {
    this.everythingPath = path.join(
      __dirname,
      '../tools/everything/everything.exe'
    )
    this.esPath = path.join(
      __dirname,
      '../tools/everything/es.exe'
    )
  }

  /**
   * 获取单例实例
   */
  static getInstance(): EverythingService {
    if (!EverythingService.instance) {
      EverythingService.instance = new EverythingService()
    }
    return EverythingService.instance
  }

  /**
   * 启动 Everything
   *
   * 检查是否已在运行，如果未运行则启动便携版 Everything。
   * 等待 IPC 就绪后标记为 ready。
   */
  async start(): Promise<void> {
    // 检查是否已在运行
    if (await this.isRunning()) {
      console.log('[Everything] 已在运行中')
      this.isReady = true
      return
    }

    console.log('[Everything] 启动中...')

    // 启动 Everything（便携模式）
    this.everythingProcess = spawn(this.everythingPath, [], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true
    })

    this.everythingProcess.unref()

    // 等待 IPC 就绪
    await this.waitForReady()
    this.isReady = true

    console.log('[Everything] 启动成功')
  }

  /**
   * 检查 Everything 是否在运行
   */
  private async isRunning(): Promise<boolean> {
    try {
      const { stdout } = await execFileAsync('tasklist', [
        '/FI', 'IMAGENAME eq Everything.exe',
        '/FO', 'CSV',
        '/NH'
      ])
      return stdout.includes('Everything.exe')
    } catch {
      return false
    }
  }

  /**
   * 搜索文件
   *
   * @param options - 搜索选项
   * @returns 文件结果列表
   * @throws 如果 Everything 未就绪或搜索失败
   *
   * @example
   * ```typescript
   * // 搜索所有 mp4 文件
   * const files = await everything.search({ query: '*.mp4' })
   *
   * // 在指定目录搜索大于 100MB 的文件
   * const files = await everything.search({
   *   query: '*',
   *   path: 'D:\\Videos',
   *   minSize: 100
   * })
   * ```
   */
  async search(options: SearchOptions): Promise<FileResult[]> {
    if (!this.isReady) {
      throw new Error('Everything 未就绪，请先调用 start()')
    }

    const args = this.buildArgs(options)

    try {
      const { stdout } = await execFileAsync(this.esPath, args, {
        timeout: 10000,
        encoding: 'utf-8'
      })

      return this.parseResults(stdout)
    } catch (error: any) {
      console.error('[Everything] 搜索失败:', error.message)
      throw new Error(`Everything 搜索失败: ${error.message}`)
    }
  }

  /**
   * 构建 ES.exe 参数
   */
  private buildArgs(options: SearchOptions): string[] {
    const args: string[] = []

    // 输出完整路径、大小、日期
    args.push('-full-path', '-size', '-date-modified', '-date-created')

    // 限定目录
    if (options.path) {
      args.push('-path', options.path)
    }

    // 结果限制
    if (options.limit) {
      args.push('-max-results', String(options.limit))
    }

    // 分页
    if (options.offset) {
      args.push('-offset', String(options.offset))
    }

    // 搜索条件
    let searchQuery = options.query || ''

    if (options.extension) {
      searchQuery += ` ext:${options.extension}`
    }

    if (options.minSize !== undefined) {
      searchQuery += ` size:>${options.minSize}MB`
    }

    if (options.maxSize !== undefined) {
      searchQuery += ` size:<${options.maxSize}MB`
    }

    args.push(searchQuery.trim())

    return args
  }

  /**
   * 解析 ES.exe 输出
   *
   * 格式: path|size|dateModified|dateCreated
   */
  private parseResults(output: string): FileResult[] {
    if (!output || !output.trim()) {
      return []
    }

    return output
      .split('\n')
      .filter(line => line.trim())
      .map(line => {
        const parts = line.split('|')
        if (parts.length < 4) return null

        const [filePath, size, dateModified, dateCreated] = parts
        const ext = path.extname(filePath).slice(1).toLowerCase()
        const name = path.basename(filePath)

        return {
          name,
          path: filePath,
          extension: ext,
          size: parseInt(size, 10) || 0,
          dateModified: new Date(dateModified),
          dateCreated: new Date(dateCreated)
        }
      })
      .filter((item): item is FileResult => item !== null)
  }

  /**
   * 等待 Everything IPC 就绪
   */
  private async waitForReady(timeout = 15000): Promise<void> {
    const startTime = Date.now()

    while (Date.now() - startTime < timeout) {
      try {
        await execFileAsync(this.esPath, ['-version'], { timeout: 2000 })
        return
      } catch {
        await new Promise(r => setTimeout(r, 500))
      }
    }

    throw new Error('Everything 启动超时')
  }

  /**
   * 停止 Everything
   */
  async stop(): Promise<void> {
    if (this.everythingProcess) {
      this.everythingProcess.kill()
      this.everythingProcess = null
    }
    this.isReady = false
  }

  /**
   * 获取索引状态
   */
  async getIndexStatus(): Promise<IndexStatus> {
    const isRunning = await this.isRunning()
    let version = ''

    if (isRunning) {
      try {
        const { stdout } = await execFileAsync(this.esPath, ['-version'], {
          timeout: 2000
        })
        version = stdout.trim()
      } catch {}
    }

    return {
      isRunning,
      isReady: this.isReady,
      version
    }
  }
}
