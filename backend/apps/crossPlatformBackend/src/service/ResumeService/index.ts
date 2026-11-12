import { resumeRepository, } from '@/repository/ResumeRepository'
import { Model } from 'sequelize'

/**
 * 创建简历数据 (白名单字段, 不接受任意键透传)
 */
export interface CreateResumeData {
  userId: string
  data?: object
  img?: string
  title?: string
}

/**
 * 更新简历数据 (白名单字段, 不接受任意键透传)
 */
export interface UpdateResumeData {
  data?: object
  img?: string
  title?: string
}

/**
 * 简历列表项
 */
export interface ResumeListItem {
  id: string
  userId: string
  data: object
  title?: string
  createdAt?: Date
  updatedAt?: Date
}

/**
 * 简历 Service
 * 处理简历相关的业务逻辑
 */
export class ResumeService {
  /**
   * 将简历数据转换为普通对象
   * 处理 data 字段的 JSON 解析
   */
  private toPlain(resume: Model | null | any): ResumeListItem {
    if (!resume) {
      return { id: '', userId: '', data: {} }
    }

    // 转换为普通对象
    const base = (typeof resume.toJSON === 'function' ? resume.toJSON() : resume) as ResumeListItem & { data: string | object }

    // 处理 data 字段
    try {
      if (typeof base?.data === 'string') {
        base.data = JSON.parse(base.data || '{}')
      } else if (!base?.data || typeof base.data !== 'object') {
        base.data = {}
      }
    } catch {
      base.data = {}
    }

    return base
  }

  /**
   * 创建简历
   * @param data 简历数据
   * @returns 创建的简历
   */
  async create(data: CreateResumeData): Promise<ResumeListItem> {
    // 字段白名单 + data 对象转 JSON 字符串 (2026-11-12: 防字段注入)
    const createData: { userId: string; data?: string; img?: string; title?: string } = {
      userId: data.userId
    }
    if (data.data && typeof data.data === 'object') {
      createData.data = JSON.stringify(data.data)
    }
    if (data.img !== undefined) createData.img = data.img
    if (data.title !== undefined) createData.title = data.title

    const resume = await resumeRepository.create(createData)
    // @ts-ignore
    return this.toPlain(resume)
  }

  /**
   * 获取用户简历列表
   * @param userId 用户ID
   * @param current 当前页
   * @param size 每页大小
   * @returns 标准分页格式 { records, total, size, current, pages }
   */
  async getResumeList(userId: string, current: number, size: number) {
    const result = await resumeRepository.findByUserId(userId, current, size)

    // 直接返回标准分页格式，records 需要做 toPlain 转换
    return {
      records: result.records.map((r) => this.toPlain(r)),
      total: result.total,
      size: result.size,
      current: result.current,
      pages: result.pages
    }
  }

  /**
   * 获取简历详情
   * @param id 简历ID
   * @param userId 用户ID
   * @returns 简历详情或null
   */
  async getResumeDetail(id: string, userId: string): Promise<ResumeListItem | null> {
    const resume = await resumeRepository.findByIdAndUserId(id, userId)
    if (!resume) {
      return null
    }
    return this.toPlain(resume)
  }

  /**
   * 更新简历
   * @param id 简历ID
   * @param userId 用户ID
   * @param data 更新数据
   * @returns 更新后的简历或null
   */
  async update(id: string, userId: string, data: UpdateResumeData): Promise<ResumeListItem | null> {
    // 字段白名单 (data/img/title): 忽略任何 userId 等注入字段 (2026-11-12 越权修复)
    const updateData: { data?: string; img?: string; title?: string } = {}
    if (data.data && typeof data.data === 'object') {
      updateData.data = JSON.stringify(data.data)
    }
    if (data.img !== undefined) updateData.img = data.img
    if (data.title !== undefined) updateData.title = data.title

    const count = await resumeRepository.updateByIdAndUserId(id, userId, updateData)

    if (count === 0) {
      return null
    }

    // 返回更新后的数据
    const latest = await resumeRepository.findByIdAndUserId(id, userId)
    // @ts-ignore
    return latest ? this.toPlain(latest) : null
  }

  /**
   * 删除简历
   * @param id 简历ID
   * @param userId 用户ID
   * @returns 删除的记录数
   */
  async deleteResume(id: string, userId: string): Promise<number> {
    return await resumeRepository.deleteByIdAndUserId(id, userId)
  }

  /**
   * 公开简历列表（SSG build 阶段专用，2026-10-26 分层整改 B3：
   * PublicController 原直调 repository 违反 §8.1，收敛为 service 转发）
   * @param limit 拉取上限
   */
  async findPublicList(limit: number) {
    return await resumeRepository.findPublicList(limit)
  }

  /**
   * 公开简历详情（SSG 用；不区分不存在与未公开由 controller 统一 404）
   */
  async findPublicById(id: string) {
    return await resumeRepository.findPublicById(id)
  }
}

export const resumeService = new ResumeService()
