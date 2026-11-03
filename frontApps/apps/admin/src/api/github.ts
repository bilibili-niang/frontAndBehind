/**
 * GitHub 绑定 API
 *
 * 账号安全绑定相关接口（profile 页 GitHub 绑定/解绑/状态查询）
 */

import { reqResolve } from '@pkg/utils'
import type { ResponseChain } from '@pkg/utils'
import request from '@/api/request'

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
