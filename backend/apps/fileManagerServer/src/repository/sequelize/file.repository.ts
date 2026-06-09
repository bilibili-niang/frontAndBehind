import { Op, QueryTypes } from 'sequelize'
import FileModel from '../../schema/file'
import { BaseSequelizeRepository, type PaginatedResult, type PaginationParams } from './base.repository'

export interface FileSearchFilters {
  name?: string
  path?: string
  extension?: string
  extensionIn?: string[]
  isHidden?: boolean
  minSize?: number
  maxSize?: number
  pathPrefixes?: string[]
  directoryKeyword?: string  // 按目录名模糊搜索
  directoryPaths?: string[]  // 在指定目录路径下搜索
}

export interface FileSearchParams extends PaginationParams {
  sortBy?: 'name' | 'size' | 'modifiedTime' | 'createdTime'
  sortOrder?: 'asc' | 'desc'
}

export interface FilePathItem {
  id: bigint
  path: string
  name: string
}

export interface FileCounts {
  total: number
  byExtension: Record<string, number>
  totalSize: number
}

export class FileSequelizeRepository extends BaseSequelizeRepository<FileModel> {
  constructor() {
    super(FileModel)
  }

  async findById(id: bigint): Promise<FileModel | null> {
    return this.model.findByPk(id)
  }

  async findByPathAndName(path: string, name: string): Promise<FileModel | null> {
    return this.model.findOne({
      where: { path, name }
    })
  }

  async searchFiles(
    filters?: FileSearchFilters,
    params?: FileSearchParams
  ): Promise<PaginatedResult<FileModel>> {
    const where: any = {}

    if (filters?.name) {
      where.name = { [Op.like]: `%${filters.name}%` }
    }

    if (filters?.path) {
      where.path = { [Op.startsWith]: filters.path }
    }

    if (filters?.extensionIn && filters.extensionIn.length > 0) {
      where.extension = { [Op.in]: filters.extensionIn }
    } else if (filters?.extension) {
      where.extension = filters.extension
    }

    if (filters?.pathPrefixes && filters.pathPrefixes.length > 0) {
      const prefixConditions = filters.pathPrefixes.map((p: string) => ({ [Op.startsWith]: p }))
      if (prefixConditions.length === 1) {
        where.path = prefixConditions[0]
      } else {
        where.path = { [Op.or]: prefixConditions }
      }
    }

    // 支持 directoryKeyword - 按目录名模糊搜索
    if (filters?.directoryKeyword) {
      // 使用正则提取文件所在目录，然后按目录名匹配
      // 例如：path = "C:/Users/admin/Documents/file.txt"，提取目录 "C:/Users/admin/Documents"
      const keyword = filters.directoryKeyword.toLowerCase()
      where[Op.and] = where[Op.and] || []
      // 使用 LIKE 匹配包含关键词的路径
      where.path = { [Op.like]: `%${keyword}%` }
    }

    // 支持 directoryPaths - 在指定目录路径下搜索
    if (filters?.directoryPaths && filters.directoryPaths.length > 0) {
      const dirConditions = filters.directoryPaths.map((p: string) => ({
        path: { [Op.like]: `${p}%` }
      }))
      if (dirConditions.length === 1) {
        where.path = { ...where.path, ...dirConditions[0].path }
      } else {
        where[Op.or] = [...(Array.isArray(where[Op.or]) ? where[Op.or] : []), ...dirConditions]
      }
    }

    if (filters?.isHidden !== undefined) {
      where.is_hidden = filters.isHidden
    }

    if (filters?.minSize !== undefined || filters?.maxSize !== undefined) {
      where.size = {}
      if (filters.minSize !== undefined) {
        where.size[Op.gte] = filters.minSize
      }
      if (filters.maxSize !== undefined) {
        where.size[Op.lte] = filters.maxSize
      }
    }

    const sortBy = params?.sortBy ?? 'modified_time'
    const sortOrder = params?.sortOrder ?? 'desc'

    const sortFieldMap: Record<string, string> = {
      'name': 'name',
      'size': 'size',
      'modifiedTime': 'modified_time',
      'createdTime': 'created_time'
    }

    const order = [[sortFieldMap[sortBy] || sortBy, sortOrder]]

    return this.paginate({
      where,
      order
    }, params)
  }

  /**
   * 按分类获取文件（支持 directoryKeyword 和 directoryPaths）
   */
  async getFilesByCategory(
    category: string,
    params?: FileSearchParams,
    directoryPaths?: string[],
    directoryKeyword?: string
  ): Promise<PaginatedResult<FileModel>> {
    const where: any = {}

    // 根据分类匹配扩展名
    const categoryExtensions: Record<string, string[]> = {
      image: ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'ico', 'tiff', 'raw'],
      document: ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'rtf', 'md', 'csv'],
      code: ['js', 'ts', 'jsx', 'tsx', 'vue', 'html', 'css', 'scss', 'sass', 'less', 'json', 'xml', 'yaml', 'yml', 'py', 'java', 'c', 'cpp', 'h', 'go', 'rs', 'rb', 'php'],
      video: ['mp4', 'avi', 'mkv', 'mov', 'wmv', 'flv', 'webm', 'm4v'],
      audio: ['mp3', 'wav', 'flac', 'aac', 'ogg', 'wma', 'm4a'],
      archive: ['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz'],
      executable: ['exe', 'msi', 'bat', 'cmd', 'sh', 'dmg', 'deb', 'rpm', 'app'],
    }

    const extensions = categoryExtensions[category.toLowerCase()]
    if (extensions) {
      where.extension = { [Op.in]: extensions }
    } else {
      // 如果不是预定义分类，当作扩展名直接匹配
      where.extension = { [Op.iLike]: category }
    }

    // 支持 directoryKeyword
    if (directoryKeyword) {
      where.path = { [Op.like]: `%${directoryKeyword}%` }
    }

    // 支持 directoryPaths
    if (directoryPaths && directoryPaths.length > 0) {
      const dirConditions = directoryPaths.map((p: string) => ({
        path: { [Op.like]: `${p}%` }
      }))
      if (dirConditions.length === 1) {
        where.path = { ...where.path, ...dirConditions[0].path }
      } else {
        where[Op.or] = dirConditions
      }
    }

    const sortBy = params?.sortBy ?? 'name'
    const sortOrder = params?.sortOrder ?? 'asc'

    const sortFieldMap: Record<string, string> = {
      'name': 'name',
      'size': 'size',
      'modifiedTime': 'modified_time',
      'createdTime': 'created_time'
    }

    const order = [[sortFieldMap[sortBy] || sortBy, sortOrder]]

    return this.paginate({
      where,
      order
    }, params)
  }

  async addFile(data: {
    name: string
    path: string
    extension?: string | null
    size: number
    createdTime: Date
    modifiedTime: Date
    accessedTime: Date
    hash?: string | null
    isHidden?: boolean
    isReadonly?: boolean
    isSystem?: boolean
    attributes?: string | null
  }): Promise<FileModel> {
    return this.model.create({
      name: data.name,
      path: data.path,
      extension: data.extension,
      size: data.size,
      created_time: data.createdTime,
      modified_time: data.modifiedTime,
      accessed_time: data.accessedTime,
      hash: data.hash,
      is_hidden: data.isHidden ?? false,
      is_readonly: data.isReadonly ?? false,
      is_system: data.isSystem ?? false,
      attributes: data.attributes
    })
  }

  async updateFile(
    id: bigint,
    data: {
      name?: string
      path?: string
      extension?: string | null
      size?: number
      createdTime?: Date
      modifiedTime?: Date
      accessedTime?: Date
      hash?: string | null
      isHidden?: boolean
      isReadonly?: boolean
      isSystem?: boolean
      attributes?: string | null
    }
  ): Promise<FileModel> {
    const updateData: any = {}
    if (data.name !== undefined) updateData.name = data.name
    if (data.path !== undefined) updateData.path = data.path
    if (data.extension !== undefined) updateData.extension = data.extension
    if (data.size !== undefined) updateData.size = data.size
    if (data.createdTime !== undefined) updateData.created_time = data.createdTime
    if (data.modifiedTime !== undefined) updateData.modified_time = data.modifiedTime
    if (data.accessedTime !== undefined) updateData.accessed_time = data.accessedTime
    if (data.hash !== undefined) updateData.hash = data.hash
    if (data.isHidden !== undefined) updateData.is_hidden = data.isHidden
    if (data.isReadonly !== undefined) updateData.is_readonly = data.isReadonly
    if (data.isSystem !== undefined) updateData.is_system = data.isSystem
    if (data.attributes !== undefined) updateData.attributes = data.attributes

    await this.model.update(updateData, { where: { id } })
    const updated = await this.model.findByPk(id)
    if (!updated) throw new Error('File not found')
    return updated
  }

  async upsertFile(data: {
    name: string
    path: string
    extension?: string | null
    size: number
    createdTime: Date
    modifiedTime: Date
    accessedTime: Date
    hash?: string | null
    isHidden?: boolean
    isReadonly?: boolean
    isSystem?: boolean
    attributes?: string | null
  }): Promise<FileModel> {
    const [instance, created] = await this.model.findOrCreate({
      where: { path: data.path, name: data.name },
      defaults: {
        name: data.name,
        path: data.path,
        extension: data.extension,
        size: data.size,
        created_time: data.createdTime,
        modified_time: data.modifiedTime,
        accessed_time: data.accessedTime,
        hash: data.hash,
        is_hidden: data.isHidden ?? false,
        is_readonly: data.isReadonly ?? false,
        is_system: data.isSystem ?? false,
        attributes: data.attributes
      }
    })
    if (!created) {
      await instance.set({
        extension: data.extension,
        size: data.size,
        created_time: data.createdTime,
        modified_time: data.modifiedTime,
        accessed_time: data.accessedTime,
        hash: data.hash,
        is_hidden: data.isHidden ?? false,
        is_readonly: data.isReadonly ?? false,
        is_system: data.isSystem ?? false,
        attributes: data.attributes
      })
      await instance.save()
    }
    return instance
  }

  async deleteFile(id: bigint): Promise<FileModel> {
    const instance = await this.model.findByPk(id)
    if (!instance) throw new Error('File not found')
    await instance.destroy()
    return instance
  }

  async findByIds(ids: bigint[]): Promise<FileModel[]> {
    if (ids.length === 0) return [];
    return this.model.findAll({
      where: { id: ids }
    });
  }

  async getAllFilePaths(): Promise<FilePathItem[]> {
    const results = await this.model.findAll({
      attributes: ['id', 'path', 'name']
    })
    return results.map(r => ({
      id: r.id as bigint,
      path: r.path,
      name: r.name
    }))
  }

  async getFileCounts(): Promise<FileCounts> {
    const total = await this.model.count()
    
    const byExtension: Record<string, number> = {}
    const allFiles = await this.model.findAll({
      attributes: ['extension'],
      where: {
        extension: { [Op.ne]: '' }
      }
    })
    
    allFiles.forEach(file => {
      const ext = file.extension || ''
      byExtension[ext] = (byExtension[ext] || 0) + 1
    })

    const sizeStats = await this.model.sum('size')

    return {
      total,
      byExtension,
      totalSize: sizeStats || 0
    }
  }

  async getDirectorySuggestions(prefix?: string): Promise<string[]> {
    const where: any = {}
    if (prefix) {
      where.path = { [Op.startsWith]: prefix }
    }

    const results = await this.model.findAll({
      where,
      attributes: ['path'],
      group: ['path'],
      order: [['path', 'asc']]
    })

    return results.map(r => r.path)
  }

  async getCategoryExtensions(): Promise<string[]> {
    const results = await this.model.findAll({
      where: {
        extension: { [Op.ne]: '' }
      },
      attributes: ['extension'],
      group: ['extension'],
      order: [['extension', 'asc']]
    })

    return results.map(r => r.extension!).filter(Boolean) as string[]
  }

  /**
   * 按文件分类统计数量（image/document/code/video/audio/archive/executable/all）
   */
  async getCountsByCategory(): Promise<Record<string, number>> {
    const sql = `
      SELECT
        SUM(CASE WHEN extension IN ('jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'ico') THEN 1 ELSE 0 END) as image,
        SUM(CASE WHEN extension IN ('pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'rtf', 'md') THEN 1 ELSE 0 END) as document,
        SUM(CASE WHEN extension IN ('js', 'ts', 'jsx', 'tsx', 'vue', 'html', 'css', 'scss', 'sass', 'less') THEN 1 ELSE 0 END) as code,
        SUM(CASE WHEN extension IN ('mp4', 'avi', 'mkv', 'mov', 'wmv', 'flv', 'webm') THEN 1 ELSE 0 END) as video,
        SUM(CASE WHEN extension IN ('mp3', 'wav', 'flac', 'aac', 'ogg', 'wma', 'm4a') THEN 1 ELSE 0 END) as audio,
        SUM(CASE WHEN extension IN ('zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz') THEN 1 ELSE 0 END) as archive,
        SUM(CASE WHEN extension IN ('exe', 'msi', 'bat', 'cmd', 'sh') THEN 1 ELSE 0 END) as executable,
        COUNT(*) as all
      FROM files
    `;
    const rows = await this.model.sequelize!.query(sql, { type: QueryTypes.SELECT }) as any[];
    const row: Record<string, any> = rows[0] || {};
    return {
      image: Number(row?.image || 0),
      document: Number(row?.document || 0),
      code: Number(row?.code || 0),
      video: Number(row?.video || 0),
      audio: Number(row?.audio || 0),
      archive: Number(row?.archive || 0),
      executable: Number(row?.executable || 0),
      all: Number(row?.all || 0),
    };
  }

  /**
   * 清除所有文件数据
   */
  async clearAllData(): Promise<void> {
    await this.model.destroy({ where: {} })
  }
}

export const fileSequelizeRepo = new FileSequelizeRepository()
