import { z } from 'koa-swagger-decorator'
import { commonResponse } from '@/controller/common'

// 创建简历的请求
const resumeCreateReq = z.object({
  userId: z.string(),
  data: z.object({}).passthrough(),
  img: z.string().optional(),
  title: z.string().optional()
})

// 创建简历的响应
const resumeCreateRes = commonResponse({
  data: z.object({
    id: z.number(),
    userId: z.string(),
    data: z.object({}).passthrough(),
    img: z.string().optional(),
    title: z.string().optional(),
    createdAt: z.string(),
    updatedAt: z.string()
  })
})

// 获取简历列表的响应
const resumeListRes = commonResponse({
  data: z.object({
    count: z.number(),
    rows: z.array(z.object({
      id: z.number(),
      userId: z.string(),
      data: z.object({}).passthrough(),
      img: z.string().optional(),
      title: z.string().optional(),
      createdAt: z.string(),
      updatedAt: z.string()
    }))
  })
})

// 简历ID参数类型
const resumeIdParam = z.string() // 路径参数是字符串

// 获取简历详情的响应
const resumeDetailRes = commonResponse({
  data: z.object({
    id: z.number(),
    userId: z.string(),
    data: z.object({}).passthrough(),
    img: z.string().optional(),
    title: z.string().optional(),
    createdAt: z.string(),
    updatedAt: z.string()
  })
})

// 更新简历的请求
const resumeUpdateReq = z.object({
  userId: z.string().optional(),
  data: z.object({}).passthrough().optional(),
  img: z.string().optional(),
  title: z.string().optional()
})

// 更新简历的响应
const resumeUpdateRes = commonResponse({
  data: z.object({
    id: z.number(),
    userId: z.string(),
    data: z.object({}).passthrough(),
    img: z.string().optional(),
    title: z.string().optional(),
    createdAt: z.string(),
    updatedAt: z.string()
  })
})

// 不需要额外的删除参数类型
// 直接通过路径参数获取ID

// 删除简历的响应
const resumeDeleteRes = commonResponse({
  data: z.null()
})

// ============================================================================
// 公开简历响应（Phase 4 SSG 用）
// ============================================================================
// ⚠️ 安全警告：
//   当前 resume 表没有 isPublic 字段。
//   即使开启 RESUME_PUBLIC_V2_ENABLED，本接口会返回所有未删除简历的基础字段。
//   schema 升级（加 isPublic 字段 + Repository 改 where: { isPublic: 1 }）后才能真正"公开过滤"。
//   详见 PUBLIC_API_README.md
// ============================================================================

// 公开列表的单条记录（仅含基础字段）
const resumePublicListItem = z.object({
  id: z.union([z.string(), z.number()]),
  title: z.string().nullable(),
  img: z.string().nullable().optional(),
  updatedAt: z.string().optional()
})

// 公开列表响应
const resumePublicListRes = commonResponse({
  data: z.object({
    records: z.array(resumePublicListItem),
    total: z.number().int()
  })
})

// 公开列表查询参数
const resumePublicListQuery = z.object({
  limit: z.coerce
    .number()
    .default(1000)
    .transform((val: number) => Math.min(5000, Math.max(1, val)))
})

// 公开详情响应（当前版本与基础 schema 字段保持一致，详细内容字段由前端决定）
const resumePublicDetailRes = commonResponse({
  data: z.object({}).passthrough()
})

export type ResumeCreateReq = z.infer<typeof resumeCreateReq>
export type ResumeCreateRes = z.infer<typeof resumeCreateRes>
export type ResumeListRes = z.infer<typeof resumeListRes>
export type ResumeDetailRes = z.infer<typeof resumeDetailRes>
export type ResumeUpdateReq = z.infer<typeof resumeUpdateReq>
export type ResumeUpdateRes = z.infer<typeof resumeUpdateRes>
export type ResumeDeleteRes = z.infer<typeof resumeDeleteRes>
export type IResumePublicListQuery = z.infer<typeof resumePublicListQuery>
export type ResumePublicListItem = z.infer<typeof resumePublicListItem>

export {
  resumeCreateReq,
  resumeCreateRes,
  resumeListRes,
  resumeIdParam,
  resumeDetailRes,
  resumeUpdateReq,
  resumeUpdateRes,
  resumeDeleteRes,
  resumePublicListRes,
  resumePublicListQuery,
  resumePublicDetailRes
}