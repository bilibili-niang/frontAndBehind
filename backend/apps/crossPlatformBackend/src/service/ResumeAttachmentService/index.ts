/**
 * ResumeAttachment Service
 *
 * Story: ENG-103
 * 来源：.docs/08-21/12-Resume-Share-P1交付包.md §3.3
 *
 * 业务规则：
 *   - 单文件 5MB 上限
 *   - mime 白名单：pdf / jpeg / png
 *   - 简历必须存在且属于当前用户
 *   - 删除仅本人操作
 */

import { resumeAttachmentRepository } from '@/repository/ResumeAttachmentRepository'
import { resumeRepository } from '@/repository/ResumeRepository'
import { BusinessError } from '@behind/utils'

const MAX_SIZE = 5 * 1024 * 1024
const ALLOWED_MIME = ['application/pdf', 'image/jpeg', 'image/png']

export interface CreateAttachmentInput {
  resumeId: string
  fileName: string
  fileUrl: string
  mimeType: string
  size: number
  uploadedBy: string
}

export default class ResumeAttachmentService {
  async upload(input: CreateAttachmentInput) {
    if (!input.fileName?.trim()) throw new BusinessError('文件名不能为空', 400)
    if (input.size <= 0) throw new BusinessError('文件为空', 400)
    if (input.size > MAX_SIZE) throw new BusinessError(`文件超过 5MB 上限（当前 ${(input.size / 1024 / 1024).toFixed(2)}MB）`, 413)
    if (!ALLOWED_MIME.includes(input.mimeType)) {
      throw new BusinessError(`不支持的文件类型：${input.mimeType}（仅允许 pdf / jpeg / png）`, 415)
    }

    const resume = await resumeRepository.findByIdAndUserId(input.resumeId, input.uploadedBy)
    if (!resume) throw new BusinessError('简历不存在或无权访问', 404)

    return resumeAttachmentRepository.create({
      resumeId: input.resumeId,
      fileName: input.fileName.trim(),
      fileUrl: input.fileUrl,
      mimeType: input.mimeType,
      size: input.size,
      uploadedBy: input.uploadedBy
    } as any)
  }

  async list(resumeId: string, userId: string) {
    const resume = await resumeRepository.findByIdAndUserId(resumeId, userId)
    if (!resume) throw new BusinessError('简历不存在或无权访问', 404)
    return resumeAttachmentRepository.findByResumeId(resumeId)
  }

  async remove(id: string, userId: string) {
    const att = await resumeAttachmentRepository.findById(id)
    if (!att) throw new BusinessError('附件不存在', 404)
    if ((att as any).uploadedBy !== userId) throw new BusinessError('无权操作', 403)
    return resumeAttachmentRepository.delete(id)
  }
}

export const resumeAttachmentService = new ResumeAttachmentService()