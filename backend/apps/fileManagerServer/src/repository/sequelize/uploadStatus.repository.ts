import UploadStatusModel from '../../schema/uploadStatus'
import { BaseSequelizeRepository } from './base.repository'
import { Op } from 'sequelize'

export interface UploadStatusRecord {
  id: string
  fileId: string
  fileName: string
  fileSize: number
  chunks: number
  uploadedChunks: number[]
  status: 'uploading' | 'paused' | 'completed' | 'expired' | 'cancelled'
  createdAt: string
  updatedAt: string
  fileHash?: string
  mimeType?: string
  chunkSize?: number
}

export interface CreateUploadStatusParams {
  fileId: string
  fileName: string
  fileSize: number
  chunks: number
  uploadedChunks?: number[]
  status?: UploadStatusRecord['status']
  fileHash?: string
  mimeType?: string
  chunkSize?: number
}

export class UploadStatusSequelizeRepository extends BaseSequelizeRepository<UploadStatusModel> {
  constructor() {
    super(UploadStatusModel)
  }

  async createOrUpdate(params: CreateUploadStatusParams): Promise<UploadStatusModel> {
    const existing = await this.findByFileId(params.fileId)
    if (existing) {
      await existing.update({
        file_name: params.fileName,
        file_size: params.fileSize,
        chunks: params.chunks,
        uploaded_chunks: JSON.stringify(params.uploadedChunks || []),
        status: params.status || existing.status,
        file_hash: params.fileHash || null,
        mime_type: params.mimeType || null,
        chunk_size: params.chunkSize || null,
      })
      return existing.reload()
    }

    return this.model.create({
      file_id: params.fileId,
      file_name: params.fileName,
      file_size: params.fileSize,
      chunks: params.chunks,
      uploaded_chunks: JSON.stringify(params.uploadedChunks || []),
      status: params.status || 'uploading',
      file_hash: params.fileHash || null,
      mime_type: params.mimeType || null,
      chunk_size: params.chunkSize || null,
    })
  }

  async findByFileId(fileId: string): Promise<UploadStatusModel | null> {
    return this.model.findOne({
      where: { file_id: fileId }
    })
  }

  async updateStatus(fileId: string, status: UploadStatusRecord['status']): Promise<void> {
    const record = await this.findByFileId(fileId)
    if (!record) return
    await record.update({ status })
  }

  async addChunk(fileId: string, chunkIndex: number): Promise<UploadStatusModel | null> {
    const record = await this.findByFileId(fileId)
    if (!record) return null

    const uploadedChunks = this.parseChunks(record.uploadedChunks)
    if (!uploadedChunks.includes(chunkIndex)) {
      uploadedChunks.push(chunkIndex)
      uploadedChunks.sort((a, b) => a - b)
      await record.update({
        uploaded_chunks: JSON.stringify(uploadedChunks),
        status: uploadedChunks.length >= Number(record.chunks) ? 'completed' : record.status
      })
    }

    return record.reload()
  }

  async deleteByFileId(fileId: string): Promise<boolean> {
    const record = await this.findByFileId(fileId)
    if (!record) return false
    await record.destroy()
    return true
  }

  async findExpired(beforeDate: Date): Promise<UploadStatusModel[]> {
    return this.model.findAll({
      where: {
        updated_at: { [Op.lt]: beforeDate },
        status: { [Op.in]: ['uploading', 'paused', 'expired', 'cancelled'] }
      }
    })
  }

  toRecord(model: UploadStatusModel): UploadStatusRecord {
    return {
      id: String(model.id),
      fileId: model.fileId,
      fileName: model.fileName,
      fileSize: Number(model.fileSize) || 0,
      chunks: Number(model.chunks) || 0,
      uploadedChunks: this.parseChunks(model.uploadedChunks),
      status: model.status,
      createdAt: model.createdAt?.toISOString() || new Date().toISOString(),
      updatedAt: model.updatedAt?.toISOString() || new Date().toISOString(),
      fileHash: model.fileHash || undefined,
      mimeType: model.mimeType || undefined,
      chunkSize: model.chunkSize ? Number(model.chunkSize) : undefined,
    }
  }

  private parseChunks(value: string | null | undefined): number[] {
    if (!value) return []
    try {
      const parsed = JSON.parse(value)
      return Array.isArray(parsed) ? parsed.map((item) => Number(item))
                                           .filter((item) => Number.isInteger(item) && item >= 0) : []
    } catch {
      return []
    }
  }
}

export const uploadStatusSequelizeRepo = new UploadStatusSequelizeRepository()
