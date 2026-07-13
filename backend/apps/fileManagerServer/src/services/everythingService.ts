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
    // 使用 process.cwd() 获取项目根目录，确保路径正确
    const projectRoot = process.cwd()
    this.everythingPath = path.join(
      projectRoot,
      'tools/everything/everything.exe'
    )
    this.esPath = path.join(
      projectRoot,
      'tools/everything/es.exe'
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

    // 结果限制
    if (options.limit) {
      args.push('-n', String(options.limit))
    }

    // 分页
    if (options.offset) {
      args.push('-o', String(options.offset))
    }

    // 限定目录
    if (options.path) {
      args.push('-path', options.path)
    }

    // 显示选项：完整路径、大小、日期、CSV格式
    args.push('-filename-column', '-size', '-date-modified', '-date-created', '-csv')

    // 搜索条件（使用 Everything 语法）
    let searchQuery = options.query || ''

    // 构建过滤条件
    const filters: string[] = []

    if (options.extension) {
      filters.push(`ext:${options.extension}`)
    }

    if (options.minSize !== undefined) {
      filters.push(`size:>${options.minSize}MB`)
    }

    if (options.maxSize !== undefined) {
      filters.push(`size:<${options.maxSize}MB`)
    }

    // 组合查询条件
    if (filters.length > 0) {
      // 如果有过滤条件，使用过滤条件作为查询
      searchQuery = filters.join(' ')
      // 如果有用户查询，添加到过滤条件前面
      if (options.query && options.query !== '*') {
        searchQuery = options.query + ' ' + searchQuery
      }
    } else if (!searchQuery) {
      // 没有过滤条件且查询为空，使用 * 搜索所有文件
      searchQuery = '*'
    }

    // 增加结果数量限制，以便在过滤后仍有足够结果
    if (!options.limit || options.limit < 100) {
      args.push('-n', '500')
    }

    args.push(searchQuery.trim())

    return args
  }

  /**
   * 解析 ES.exe CSV 输出
   *
   * CSV 格式: "Filename","Size","Date Modified","Date Created"
   */
  private parseResults(output: string): FileResult[] {
    if (!output || !output.trim()) {
      return []
    }

    const lines = output.split('\n').filter(line => line.trim())

    // 跳过 CSV 标题行
    const startIndex = lines[0]?.startsWith('Filename') ? 1 : 0

    return lines
      .slice(startIndex)
      .map(line => {
        // 解析 CSV 行（处理带引号的字段）
        const parts = this.parseCsvLine(line)
        if (parts.length < 1) return null

        const filePath = parts[0]?.replace(/^"|"$/g, '') || ''
        if (!filePath) return null

        const sizeStr = parts[1]?.replace(/^"|"$/g, '') || ''
        const dateModifiedStr = parts[2]?.replace(/^"|"$/g, '') || ''
        const dateCreatedStr = parts[3]?.replace(/^"|"$/g, '') || ''

        const ext = path.extname(filePath).slice(1).toLowerCase()
        const name = path.basename(filePath)

        return {
          name,
          path: filePath,
          extension: ext,
          size: this.parseSize(sizeStr),
          dateModified: this.parseDate(dateModifiedStr),
          dateCreated: this.parseDate(dateCreatedStr)
        }
      })
      .filter((item): item is FileResult => {
        if (!item) return false
        const pathLower = item.path.toLowerCase()

        // 排除回收站目录
        if (pathLower.includes('$recycle.bin')) return false

        // 排除 node_modules 目录
        if (pathLower.includes('node_modules')) return false

        // 排除 .git 目录
        if (pathLower.includes('\\.git\\') || pathLower.includes('/.git/')) return false

        // 排除 .svn 目录
        if (pathLower.includes('\\.svn\\') || pathLower.includes('/.svn/')) return false

        // 排除 Windows 系统目录
        if (pathLower.startsWith('c:\\windows\\')) return false
        if (pathLower.startsWith('c:\\programdata\\')) return false

        // 排除以 . 开头的隐藏文件（如 ._xxx.png）
        if (item.name.startsWith('._')) return false

        return true
      })
  }

  /**
   * 解析 CSV 行
   */
  private parseCsvLine(line: string): string[] {
    const result: string[] = []
    let current = ''
    let inQuotes = false

    for (let i = 0; i < line.length; i++) {
      const char = line[i]

      if (char === '"') {
        inQuotes = !inQuotes
      } else if (char === ',' && !inQuotes) {
        result.push(current)
        current = ''
      } else {
        current += char
      }
    }
    result.push(current)

    return result
  }

  /**
   * 解析大小字符串
   */
  private parseSize(sizeStr: string): number {
    if (!sizeStr) return 0
    const num = parseInt(sizeStr.replace(/,/g, ''), 10)
    return isNaN(num) ? 0 : num
  }

  /**
   * 解析日期字符串
   * 格式: 2024/01/15 10:30:00 或 2024-01-15 10:30:00
   */
  private parseDate(dateStr: string): Date {
    if (!dateStr) return new Date()
    // 将斜杠替换为横杠以便解析
    const normalized = dateStr.replace(/\//g, '-')
    const date = new Date(normalized)
    return isNaN(date.getTime()) ? new Date() : date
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
