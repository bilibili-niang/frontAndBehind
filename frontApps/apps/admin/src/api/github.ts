/**
 * GitHub 绑定 API
 *
 * 账号安全绑定相关接口（profile 页 GitHub 绑定/解绑/状态查询）
 */

import { reqResolve } from '@pkg/utils'
import type { ResponseChain } from '@pkg/utils'
import request from '@/api/request'

/** GitHub OAuth 专用后端基址：state/ticket 存在后端进程内存，授权入口、config 探测、
 *  票据交换必须与 GitHub 回调落在同一后端实例（本地开发回调固定在生产后端，故 dev 直连）。
 *  生产环境 VITE_GITHUB_OAUTH_BASE 未配置时回落 VITE_APP_BASE_API（同源为空串）。 */
export const GITHUB_OAUTH_BASE: string =
  import.meta.env.VITE_GITHUB_OAUTH_BASE || import.meta.env.VITE_APP_BASE_API || ''

export interface GithubBindStatus {
  bound: boolean
  githubLogin: string | null
}

/** 查询当前账号的 GitHub 绑定状态 */
export const getGithubBindStatus = (): Promise<ResponseChain<GithubBindStatus> | null> =>
  reqResolve(request.get('/api/auth/github/bind-status')).reqToast({ showSuccess: false, errorMsg: '获取绑定状态失败' })

/** 发起 GitHub 绑定：返回 GitHub 授权页地址（整页跳转），绑定态由服务端写入 state */
export const bindGithub = (syncProfile: boolean): Promise<ResponseChain<{ authorizeUrl: string }> | null> =>
  reqResolve(request.post('/api/auth/github/bind', null, { params: { syncProfile } })).reqToast({ showSuccess: false, errorMsg: '发起绑定失败' })

/** 解绑 GitHub 账号 */
export const unbindGithub = (): Promise<ResponseChain<null> | null> =>
  reqResolve(request.delete('/api/auth/github/bind')).reqToast({ successMsg: '已解绑', errorMsg: '解绑失败' })
