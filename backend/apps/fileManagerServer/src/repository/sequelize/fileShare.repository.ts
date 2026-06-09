/**
 * @file 文件共享数据访问层
 * @description 提供 file_share 表的 CRUD 操作
 */
import FileShareModel from '../../schema/fileShare'
import { BaseSequelizeRepository, type PaginatedResult, type PaginationParams } from './base.repository'
import { Op } from 'sequelize'

export interface FileShareRecord {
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

export interface CreateFileShareParams {
  name: string
  displayName?: string
  type: 'file' | 'text'
  size?: number
  modifiedTime?: Date
  extension?: string
  content?: string
  filePath?: string
}

export interface UpdateFileShareParams {
  displayName?: string
  content?: string
  size?: number
  modifiedTime?: Date
}

export class FileShareSequelizeRepository extends BaseSequelizeRepository<FileShareModel> {
  constructor() {
    super(FileShareModel)
  }

  /**
   * 获取所有共享记录，按创建时间倒序
   */
  async findAll(params?: PaginationParams): Promise<PaginatedResult<FileShareModel>> {
    return this.paginate({
      order: [['created_at', 'DESC']]
    }, params)
  }

  /**
   * 根据 ID 获取记录
   */
  async findById(id: string): Promise<FileShareModel | null> {
    return this.model.findByPk(id)
  }

  /**
   * 根据文件名查找记录
   */
  async findByName(name: string): Promise<FileShareModel | null> {
    return this.model.findOne({
      where: { name }
    })
  }

  /**
   * 获取文件类型的共享记录
   */
  async findByType(type: 'file' | 'text', params?: PaginationParams): Promise<PaginatedResult<FileShareModel>> {
    return this.paginate({
      where: { type },
      order: [['created_at', 'DESC']]
    }, params)
  }

  /**
   * 搜索记录（按名称或显示名称）
   */
  async search(keyword: string, params?: PaginationParams): Promise<PaginatedResult<FileShareModel>> {
    return this.paginate({
      where: {
        [Op.or]: [
          { name: { [Op.like]: `%${keyword}%` } },
          { displayName: { [Op.like]: `%${keyword}%` } }
        ]
      },
      order: [['created_at', 'DESC']]
    }, params)
  }

  /**
   * 创建共享记录
   */
  async create(params: CreateFileShareParams): Promise<FileShareModel> {
    return this.model.create({
      name: params.name,
      display_name: params.displayName || params.name,
      type: params.type,
      size: params.size || 0,
      modified_time: params.modifiedTime || new Date(),
      extension: params.extension || '',
      content: params.content || null,
      file_path: params.filePath || null
    })
  }

  /**
   * 更新共享记录
   */
  async update(id: string, params: UpdateFileShareParams): Promise<FileShareModel | null> {
    const instance = await this.model.findByPk(id)
    if (!instance) return null

    const updateData: any = {}
    if (params.displayName !== undefined) updateData.display_name = params.displayName
    if (params.content !== undefined) updateData.content = params.content
    if (params.size !== undefined) updateData.size = params.size
    if (params.modifiedTime !== undefined) updateData.modified_time = params.modifiedTime

    await instance.update(updateData)
    return instance.reload()
  }

  /**
   * 删除共享记录
   */
  async delete(id: string): Promise<boolean> {
    const instance = await this.model.findByPk(id)
    if (!instance) return false
    await instance.destroy()
    return true
  }

  /**
   * 获取记录总数
   */
  async count(type?: 'file' | 'text'): Promise<number> {
    if (type) {
      return this.model.count({ where: { type } })
    }
    return this.model.count()
  }

  /**
   * 将数据库记录转换为 API 响应格式
   */
  toShareFile(model: FileShareModel): FileShareRecord {
    return {
      id: String(model.id),
      name: model.name,
      displayName: model.displayName || model.name,
      type: model.type as 'file' | 'text',
      size: Number(model.size) || 0,
      modifiedTime: model.modifiedTime?.toISOString() || new Date().toISOString(),
      createdTime: model.createdAt?.toISOString() || new Date().toISOString(),
      extension: model.extension || '',
      content: model.content || undefined,
      filePath: model.filePath || undefined
    }
  }
}

export const fileShareSequelizeRepo = new FileShareSequelizeRepository()
