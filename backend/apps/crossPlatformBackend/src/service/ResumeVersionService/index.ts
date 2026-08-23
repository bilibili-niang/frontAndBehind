/**
 * ResumeVersion Service
 *
 * Story: ENG-102
 * 来源：.docs/08-21/12-Resume-Share-P1交付包.md §3.2
 *
 * 业务规则：
 *   - 每次 updateResume 时由调用方在事务内插入快照
 *   - 保留最近 10 个版本，多余的物理删除
 *   - 回滚：把 snapshot 写回 Resume，并新建一条 "rollback" 类型快照
 */

import { ResumeVersion } from '@/schema'
import { resumeVersionRepository } from '@/repository/ResumeVersionRepository'
import { resumeRepository } from '@/repository/ResumeRepository'
import { BusinessError } from '@behind/utils'
import seq from '@/config/db'

const MAX_VERSIONS = 10

export interface CreateSnapshotInput {
  resumeId: string
  snapshot: Record<string, unknown>
  operatorId?: string
  changeNote?: string
}

export default class ResumeVersionService {
  /** 创建一条快照（必须在事务内调用，避免与 update 不同步） */
  async createSnapshot(input: CreateSnapshotInput, transaction?: any) {
    const lastVersion = await resumeVersionRepository.findLatestVersion(input.resumeId)
    return resumeVersionRepository.create({
      resumeId: input.resumeId,
      snapshot: input.snapshot,
      version: lastVersion + 1,
      operatorId: input.operatorId || null,
      changeNote: input.changeNote || null
    } as any, { transaction })
  }

  /** 列出某简历的所有版本（按版本号倒序） */
  async listByResumeId(resumeId: string) {
    return resumeVersionRepository.findByResumeId(resumeId)
  }

  /** 裁剪至最新 N 条（事务内调用） */
  async trim(resumeId: string, transaction?: any) {
    return resumeVersionRepository.trimToLatest(resumeId, MAX_VERSIONS)
  }

  /** 回滚到指定版本 */
  async rollback(versionId: string, operatorId: string) {
    const ver = await resumeVersionRepository.findById(versionId)
    if (!ver) throw new BusinessError('版本不存在', 404)
    const snapshot = (ver as any).snapshot as Record<string, unknown>
    const resumeId = (ver as any).resumeId as string

    return seq.transaction(async (t) => {
      // 1. 写回 Resume
      await resumeRepository.update(resumeId, {
        data: (snapshot.data as any) ?? null,
        title: (snapshot.title as any) ?? null,
        img: (snapshot.img as any) ?? null,
        isPublic: (snapshot.isPublic as any) ?? 0
      } as any)

      // 2. 新增一条 rollback 快照
      const latest = await resumeVersionRepository.findLatestVersion(resumeId)
      const created = await resumeVersionRepository.create({
        resumeId,
        snapshot: { ...snapshot, _rollbackFrom: versionId },
        version: latest + 1,
        operatorId,
        changeNote: `rollback to ${(ver as any).version}`
      } as any, { transaction: t })

      // 3. 裁剪
      await resumeVersionRepository.trimToLatest(resumeId, MAX_VERSIONS)

      return created
    })
  }
}

export const resumeVersionService = new ResumeVersionService()