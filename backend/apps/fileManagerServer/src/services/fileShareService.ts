/**
 * 文件共享服务
 * 提供局域网文件共享功能：列表、上传、下载、删除
 * 使用数据库存储记录，文件系统存储实际文件
 */

import path from 'path'
import fs from 'fs'
import os from 'os'
import { fileShareSequelizeRepo, FileShareRecord } from '../repository/sequelize/fileShare.repository'

// 共享文件存放目录（实际文件存储位置）
const SHARE_DIR = path.join(os.tmpdir(), 'superutils-file-share')

export interface ShareFile {
  id: string
  name: string
  displayName: string
  type: 'file' | 'text'
  size: number
  modifiedTime: string
  createdTime: string
  extension: string
  content?: string
  filePath?: string
}

export interface FileListResult {
  files: ShareFile[]
  folder: string
}

export interface AccessInfo {
  ip: string
  port: number
}

function ensureShareDir(): void {
  if (!fs.existsSync(SHARE_DIR)) {
    fs.mkdirSync(SHARE_DIR, { recursive: true })
  }
}

function getFileType(ext: string): 'file' | 'text' {
  const textExts = ['txt', 'md', 'json', 'xml', 'html', 'css', 'js', 'ts', 'log']
  return textExts.includes(ext.toLowerCase()) ? 'text' : 'file'
}

class FileShareService {
  /**
   * 获取共享文件列表（从数据库）
   */
  async getFileList(): Promise<FileListResult> {
    ensureShareDir()

    // 从数据库获取所有记录
    const result = await fileShareSequelizeRepo.findAll({ pageSize: 1000 })

    // 转换为 ShareFile 格式
    const files: ShareFile[] = result.records.map(record =>
      fileShareSequelizeRepo.toShareFile(record)
    )

    return {
      files,
      folder: SHARE_DIR
    }
  }

  /**
   * 获取访问信息（当前机器 IP 和共享端口）
   */
  async getAccessInfo(): Promise<AccessInfo> {
    const networkInterfaces = os.networkInterfaces()
    let ipv4 = '127.0.0.1'

    for (const name of Object.keys(networkInterfaces)) {
      const iface = networkInterfaces[name]
      if (!iface) continue
      for (const info of iface) {
        if (info.family === 'IPv4' && !info.internal) {
          ipv4 = info.address
          break
        }
      }
    }

    // 共享端口固定为 30999
    return {
      ip: ipv4,
      port: 30999
    }
  }

  /**
   * 上传文件（保存到文件系统，同时创建数据库记录）
   */
  async uploadFile(
    fileName: string,
    fileBuffer: Buffer
  ): Promise<ShareFile> {
    ensureShareDir()

    // 防止路径遍历攻击
    const safeName = path.basename(fileName)
    const ext = path.extname(safeName).slice(1).toLowerCase()
    const baseName = path.basename(safeName, path.extname(safeName))

    // 如果文件已存在，添加时间戳避免覆盖
    let finalName = safeName
    let finalPath = path.join(SHARE_DIR, safeName)
    if (fs.existsSync(finalPath)) {
      const timestamp = Date.now()
      finalName = `${baseName}_${timestamp}.${ext}`
      finalPath = path.join(SHARE_DIR, finalName)
    }

    // 保存文件到文件系统
    fs.writeFileSync(finalPath, fileBuffer)

    // 获取文件信息
    const stats = fs.statSync(finalPath)
    const fileType = getFileType(ext)

    // 创建数据库记录
    const record = await fileShareSequelizeRepo.create({
      name: finalName,
      displayName: safeName,
      type: fileType,
      size: stats.size,
      modifiedTime: stats.mtime,
      extension: ext,
      filePath: finalPath
    })

    return fileShareSequelizeRepo.toShareFile(record)
  }

  /**
   * 直接登记已经写入磁盘的文件，避免再次整文件读入内存。
   */
  async registerUploadedFile(
    fileName: string,
    sourcePath: string
  ): Promise<ShareFile> {
    ensureShareDir()

    const safeName = path.basename(fileName)
    const ext = path.extname(safeName).slice(1).toLowerCase()
    const baseName = path.basename(safeName, path.extname(safeName))

    let finalName = safeName
    let finalPath = path.join(SHARE_DIR, safeName)
    if (fs.existsSync(finalPath)) {
      const timestamp = Date.now()
      finalName = `${baseName}_${timestamp}.${ext}`
      finalPath = path.join(SHARE_DIR, finalName)
    }

    fs.renameSync(sourcePath, finalPath)

    const stats = fs.statSync(finalPath)
    const fileType = getFileType(ext)
    const record = await fileShareSequelizeRepo.create({
      name: finalName,
      displayName: safeName,
      type: fileType,
      size: stats.size,
      modifiedTime: stats.mtime,
      extension: ext,
      filePath: finalPath
    })

    return fileShareSequelizeRepo.toShareFile(record)
  }

  /**
   * 创建文本记录（仅存储在数据库）
   */
  async createTextRecord(displayName: string, content: string): Promise<ShareFile> {
    const ext = 'txt'
    const name = `${displayName}.${ext}`

    // 创建数据库记录（文件类型为 text，无 filePath）
    const record = await fileShareSequelizeRepo.create({
      name,
      displayName,
      type: 'text',
      size: Buffer.byteLength(content, 'utf-8'),
      modifiedTime: new Date(),
      extension: ext,
      content
    })

    return fileShareSequelizeRepo.toShareFile(record)
  }

  /**
   * 更新文本记录
   */
  async updateTextRecord(id: string, displayName?: string, content?: string): Promise<ShareFile | null> {
    const record = await fileShareSequelizeRepo.findById(id)
    if (!record) return null

    if (record.type !== 'text') {
      throw new Error('Only text records can be updated via this method')
    }

    const updateParams: any = {}
    if (displayName !== undefined) {
      updateParams.displayName = displayName
      // 更新文件名
      const ext = record.extension || 'txt'
      updateParams.name = `${displayName}.${ext}`
    }
    if (content !== undefined) {
      updateParams.content = content
      updateParams.size = Buffer.byteLength(content, 'utf-8')
      updateParams.modifiedTime = new Date()
    }

    const updated = await fileShareSequelizeRepo.update(id, updateParams)
    if (!updated) return null

    return fileShareSequelizeRepo.toShareFile(updated)
  }

  /**
   * 删除文件/记录
   */
  async deleteFile(fileName: string): Promise<boolean> {
    try {
      // 先查找数据库记录
      const record = await fileShareSequelizeRepo.findByName(fileName)
      if (!record) {
        // 兼容旧逻辑：如果数据库没有，尝试删除文件
        const safeName = path.basename(fileName)
        const filePath = path.join(SHARE_DIR, safeName)
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath)
        }
        return true
      }

      // 删除文件系统中的文件（如果存在）
      if (record.filePath && fs.existsSync(record.filePath)) {
        fs.unlinkSync(record.filePath)
      }

      // 删除数据库记录
      await fileShareSequelizeRepo.delete(String(record.id))

      return true
    } catch (error) {
      console.error('[FileShareService] 删除文件失败:', error)
      return false
    }
  }

  /**
   * 根据 ID 删除记录
   */
  async deleteRecord(id: string): Promise<boolean> {
    try {
      const record = await fileShareSequelizeRepo.findById(id)
      if (!record) return false

      // 删除文件系统中的文件（如果存在）
      if (record.filePath && fs.existsSync(record.filePath)) {
        fs.unlinkSync(record.filePath)
      }

      // 删除数据库记录
      await fileShareSequelizeRepo.delete(id)

      return true
    } catch (error) {
      console.error('[FileShareService] 删除记录失败:', error)
      return false
    }
  }

  /**
   * 获取文件内容（从文件系统读取）
   */
  async getFileContent(fileName: string): Promise<Buffer | null> {
    try {
      const safeName = path.basename(fileName)
      const filePath = path.join(SHARE_DIR, safeName)

      if (fs.existsSync(filePath)) {
        return fs.readFileSync(filePath)
      }

      // 尝试从数据库获取文件路径
      const record = await fileShareSequelizeRepo.findByName(fileName)
      if (record?.filePath && fs.existsSync(record.filePath)) {
        return fs.readFileSync(record.filePath)
      }

      return null
    } catch (error) {
      console.error('[FileShareService] 读取文件内容失败:', error)
      return null
    }
  }

  /**
   * 获取共享目录路径
   */
  getShareDir(): string {
    return SHARE_DIR
  }

  /**
   * 根据 ID 获取记录
   */
  async getRecordById(id: string): Promise<ShareFile | null> {
    const record = await fileShareSequelizeRepo.findById(id)
    if (!record) return null
    return fileShareSequelizeRepo.toShareFile(record)
  }
}

export const fileShareService = new FileShareService()
