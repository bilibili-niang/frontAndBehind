import fs from 'fs'
import path from 'path'
import os from 'os'
import { fileShareService } from './fileShareService'
import { uploadStatusSequelizeRepo } from '../repository/sequelize'

export interface ChunkUploadPayload {
  fileId: string
  fileName: string
  chunkIndex: number
  chunks: number
  chunkSize: number
  fileSize: number
  mimeType?: string
}

const CHUNK_ROOT_DIR = path.join(os.tmpdir(), 'superutils-chunks')
const MERGED_DIR = path.join(CHUNK_ROOT_DIR, 'merged')
const EXPIRED_MS = 24 * 60 * 60 * 1000

function ensureDir(dirPath: string) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true })
  }
}

function parsePositiveInt(value: unknown, fieldName: string): number {
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new Error(`${fieldName} is invalid`)
  }
  return parsed
}

class ChunkUploadService {
  constructor() {
    ensureDir(CHUNK_ROOT_DIR)
    ensureDir(MERGED_DIR)
  }

  normalizePayload(raw: Record<string, unknown>): ChunkUploadPayload {
    const fileId = String(raw.fileId || '').trim()
    const fileName = String(raw.fileName || '').trim()
    if (!fileId) throw new Error('fileId is required')
    if (!fileName) throw new Error('fileName is required')

    return {
      fileId,
      fileName,
      chunkIndex: parsePositiveInt(raw.chunkIndex, 'chunkIndex'),
      chunks: parsePositiveInt(raw.chunks, 'chunks'),
      chunkSize: parsePositiveInt(raw.chunkSize, 'chunkSize'),
      fileSize: parsePositiveInt(raw.fileSize, 'fileSize'),
      mimeType: raw.mimeType ? String(raw.mimeType) : undefined,
    }
  }

  async saveChunk(chunkBuffer: Buffer, payload: ChunkUploadPayload) {
    if (!chunkBuffer?.length) {
      throw new Error('chunk is empty')
    }
    if (payload.chunkIndex >= payload.chunks) {
      throw new Error('chunkIndex out of range')
    }

    const chunkDir = this.getChunkDir(payload.fileId)
    ensureDir(chunkDir)

    const chunkPath = this.getChunkPath(payload.fileId, payload.chunkIndex)
    fs.writeFileSync(chunkPath, chunkBuffer)

    const status = await uploadStatusSequelizeRepo.createOrUpdate({
      fileId: payload.fileId,
      fileName: payload.fileName,
      fileSize: payload.fileSize,
      chunks: payload.chunks,
      status: 'uploading',
      mimeType: payload.mimeType,
      chunkSize: payload.chunkSize,
      uploadedChunks: await this.getUploadedChunks(payload.fileId),
    })

    const updated = await uploadStatusSequelizeRepo.addChunk(payload.fileId, payload.chunkIndex)
    const model = updated || status
    if (model.status === 'completed') {
      await uploadStatusSequelizeRepo.updateStatus(payload.fileId, 'uploading')
      const refreshed = await uploadStatusSequelizeRepo.findByFileId(payload.fileId)
      return uploadStatusSequelizeRepo.toRecord(refreshed || model)
    }

    return uploadStatusSequelizeRepo.toRecord(model)
  }

  async getStatus(fileId: string) {
    const record = await uploadStatusSequelizeRepo.findByFileId(fileId)
    if (!record) return null
    return uploadStatusSequelizeRepo.toRecord(record)
  }

  async mergeChunks(fileId: string, fileName: string, chunks: number, fileSize: number) {
    const status = await this.getStatus(fileId)
    if (!status) {
      throw new Error('upload status not found')
    }

    const uploadedChunks = status.uploadedChunks
    if (uploadedChunks.length !== chunks) {
      throw new Error(`chunks not complete: ${uploadedChunks.length}/${chunks}`)
    }

    const mergedPath = path.join(MERGED_DIR, `${fileId}-${path.basename(fileName)}`)
    try {
      const writeStream = fs.createWriteStream(mergedPath)
      for (let index = 0; index < chunks; index++) {
        const chunkPath = this.getChunkPath(fileId, index)
        if (!fs.existsSync(chunkPath)) {
          throw new Error(`chunk ${index} not found`)
        }
        await new Promise<void>((resolve, reject) => {
          const readStream = fs.createReadStream(chunkPath)
          readStream.on('error', reject)
          writeStream.on('error', reject)
          readStream.on('end', resolve)
          readStream.pipe(writeStream, { end: false })
        })
      }
      await new Promise<void>((resolve, reject) => {
        writeStream.on('error', reject)
        writeStream.end(() => resolve())
      })
    } catch (error) {
      if (fs.existsSync(mergedPath)) {
        fs.unlinkSync(mergedPath)
      }
      throw error
    }

    try {
      const stats = fs.statSync(mergedPath)
      if (fileSize > 0 && stats.size !== fileSize) {
        fs.unlinkSync(mergedPath)
        throw new Error(`merged file size mismatch: ${stats.size}/${fileSize}`)
      }

      const saved = await fileShareService.registerUploadedFile(fileName, mergedPath)
      await uploadStatusSequelizeRepo.updateStatus(fileId, 'completed')
      await this.cleanupChunks(fileId)

      return saved
    } finally {
      if (fs.existsSync(mergedPath)) {
        fs.unlinkSync(mergedPath)
      }
    }
  }

  async cancelUpload(fileId: string) {
    await uploadStatusSequelizeRepo.updateStatus(fileId, 'cancelled')
    await this.cleanupChunks(fileId)
    await uploadStatusSequelizeRepo.deleteByFileId(fileId)
  }

  async cleanupExpiredUploads() {
    const expired = await uploadStatusSequelizeRepo.findExpired(new Date(Date.now() - EXPIRED_MS))
    for (const item of expired) {
      await this.cleanupChunks(item.fileId)
      await uploadStatusSequelizeRepo.deleteByFileId(item.fileId)
    }
    return expired.length
  }

  private async getUploadedChunks(fileId: string): Promise<number[]> {
    const status = await this.getStatus(fileId)
    return status?.uploadedChunks || []
  }

  private getChunkDir(fileId: string) {
    return path.join(CHUNK_ROOT_DIR, fileId)
  }

  private getChunkPath(fileId: string, chunkIndex: number) {
    return path.join(this.getChunkDir(fileId), `${chunkIndex}.chunk`)
  }

  private async cleanupChunks(fileId: string) {
    const dir = this.getChunkDir(fileId)
    if (fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  }
}

export const chunkUploadService = new ChunkUploadService()
