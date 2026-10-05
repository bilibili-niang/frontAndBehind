/* eslint-disable */
import axios, { AxiosError, type AxiosInstance } from 'axios'
import { openLoginModal, waitForLogin } from '@/composables/authFlow'

declare module 'axios' {
  export interface AxiosRequestConfig {
    /** 不要求登录 */
    ignoreLogin?: boolean
    /** 不携带 JWT Token */
    noToken?: boolean
    /** 静默处理 401，不弹登录框（用于启动时验证 token 等场景） */
    silent401?: boolean
  }
}

export type RequestPagination<T = {}> = {
  /** 当前页码, 1 开始 */
  current: number
  /** 一页数量 */
  size: number
} & T

export type ResponseBody<D> = Promise<ResponseData<D>>

export type ResponseData<D> = {
  code: number
  success: boolean
  data: D
  msg: string
}

export type PaginationData<Record> = {
  countId: string
  current: number
  maxLimit: number
  optimizeCountSql: boolean
  orders: string[]
  pages: number
  records: Record[]
  searchCount: boolean
  size: number
  total: number
}

export type ResponsePaginationData<Record> = ResponseBody<PaginationData<Record>>

export const getAuthHeaders = () => {
  const raw = localStorage.getItem('Blade-Auth') || ''
  const bearer = /^Bearer\s+/i.test(raw) ? raw : ''
  const pure = raw.replace(/^Bearer\s+/i, '') || ''
  return {
    Authorization: bearer || localStorage.getItem('Authorization') || '',
    'Blade-Auth': pure || null
  }
}

// 覆盖 AxiosResponse 默认类型
declare module 'axios' {
  interface AxiosInstance extends Axios {
    // 自定义
    <T = any, R = ResponseData<T>, D = any>(config: AxiosRequestConfig<D>): Promise<R>

    <T = any, R = ResponseData<T>, D = any>(url: string, config?: AxiosRequestConfig<D>): Promise<R>

    // 默认
    // <T = any, R = AxiosResponse<T>, D = any>(config: AxiosRequestConfig<D>): Promise<R>
    // <T = any, R = AxiosResponse<T>, D = any>(url: string, config?: AxiosRequestConfig<D>): Promise<R>
    defaults: Omit<AxiosDefaults, 'headers'> & {
      headers: HeadersDefaults & {
        [key: string]: AxiosHeaderValue
      }
    }
  }
}

const request: AxiosInstance = axios.create({
  // 通过 any 规避类型报错，保持 Vite 环境变量读取
  // 优先使用 VITE_APP_BASE_API；否则 VITE_APP_REQUEST_BASE_URL；
  // 再否则 VITE_APP_PROXY_TARGET（仅在 development 下作兜底，避免生产构建误用本地 dev 地址）；
  // 最后回退为空串（请求走同源）
  baseURL:
    (import.meta as any).env?.VITE_APP_BASE_API ||
    (import.meta as any).env?.VITE_APP_REQUEST_BASE_URL ||
    ((import.meta as any).env?.MODE === 'development'
      ? (import.meta as any).env?.VITE_APP_PROXY_TARGET
      : '') ||
    '',
  timeout: 30000, // 请求超时时间
  headers: {
    ...getAuthHeaders()
  }
})

const err = async (error: AxiosError & { config?: any }) => {
  const status = error.response?.status
  const originalConfig = error.config || ({} as any)
  if (status === 401) {
    // silent401：静默处理 401，不弹登录框（用于启动时验证 token 等场景）
    if (!originalConfig.silent401) {
      // 触发全局登录弹窗
      openLoginModal()
      try {
        // 等待登录完成
        await waitForLogin()
        // 避免无限重试，只重试一次
        if (!originalConfig.__retried401) {
          originalConfig.__retried401 = true
          // 重新附加最新头信息
          Object.assign(originalConfig.headers ??= {}, getAuthHeaders())
          return request(originalConfig)
        }
      } catch {}
    }
  }
  return Promise.reject(error)
}

/**
 * @description 请求发起前的拦截器
 * @returns {AxiosRequestConfig} config
 */
request.interceptors.request.use(async (config: any) => {
  Object.assign(config.headers, getAuthHeaders())

  if (!config.noToken) {
    const raw = localStorage.getItem('Blade-Auth') || ''
    const bearer = /^Bearer\s+/i.test(raw) ? raw : `Bearer ${raw}`
    const pure = raw.replace(/^Bearer\s+/i, '')
    config.headers['Authorization'] = bearer
    config.headers['Blade-Auth'] = pure
  } else {
    config.headers['Blade-Auth'] = null
    delete config.headers['Blade-Auth']
    delete config.headers['Authorization']
  }

  return config
})

/**
 * @description 响应收到后的拦截器
 * @returns {AxiosResponse} payload
 */
request.interceptors.response.use(async (response: any) => {
  // 滑动续期（2026-10-05）：后端对过半衰期的有效令牌下发 X-Renewed-Token——
  // 静默持久化，活跃用户不再因 48h 硬过期被迫重登（下次请求自动携带新令牌）
  const renewed = response?.headers?.['x-renewed-token']
  if (renewed) {
    localStorage.setItem('Blade-Auth', String(renewed).replace(/^Bearer\s+/i, ''))
  }
  return Promise.resolve(response.data)
}, err)

export default request
