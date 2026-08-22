import { ResumeAttachment } from '@/schema'
import { BaseRepository } from './BaseRepository'

export class ResumeAttachmentRepository extends BaseRepository<ResumeAttachment> {
  constructor() {
    super(ResumeAttachment)
  }

  async findByResumeId(resumeId: string): Promise<ResumeAttachment[]> {
    return await this.model.findAll({
      where: { resumeId },
      order: [['createdAt', 'DESC']]
    })
  }
}

export const resumeAttachmentRepository = new ResumeAttachmentRepository()