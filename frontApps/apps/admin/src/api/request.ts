/* eslint-disable */
import axios, { AxiosError, type AxiosInstance, type AxiosRequestConfig, type InternalAxiosRequestConfig } from 'axios'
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

/**
 * 业务侧 request 类型：与 axios AxiosInstance 完全兼容，
 * 但默认返回值（response.interceptors 已解包 response.data）
 * 直接是 ResponseData<T>，与后端响应契约一致。
 */
export type AppRequest = Omit<AxiosInstance, 'request' | 'get' | 'post' | 'put' | 'delete' | 'patch' | 'head' | 'options'> & {
  <T = any, D = any>(config: AxiosRequestConfig<D>): ResponseBody<T>
  <T = any, D = any>(url: string, config?: AxiosRequestConfig<D>): ResponseBody<T>
  request<T = any, D = any>(config: AxiosRequestConfig<D>): ResponseBody<T>
  get<T = any, D = any>(url: string, config?: AxiosRequestConfig<D>): ResponseBody<T>
  delete<T = any, D = any>(url: string, config?: AxiosRequestConfig<D>): ResponseBody<T>
  head<T = any, D = any>(url: string, config?: AxiosRequestConfig<D>): ResponseBody<T>
  options<T = any, D = any>(url: string, config?: AxiosRequestConfig<D>): ResponseBody<T>
  post<T = any, D = any>(url: string, data?: D, config?: AxiosRequestConfig<D>): ResponseBody<T>
  put<T = any, D = any>(url: string, data?: D, config?: AxiosRequestConfig<D>): ResponseBody<T>
  patch<T = any, D = any>(url: string, data?: D, config?: AxiosRequestConfig<D>): ResponseBody<T>
  postForm<T = any, D = any>(url: string, data?: D, config?: AxiosRequestConfig<D>): ResponseBody<T>
  putForm<T = any, D = any>(url: string, data?: D, config?: AxiosRequestConfig<D>): ResponseBody<T>
  patchForm<T = any, D = any>(url: string, data?: D, config?: AxiosRequestConfig<D>): ResponseBody<T>
}

export const getAuthHeaders = () => {
  const raw = localStorage.getItem('Blade-Auth') || ''
  const bearer = /^Bearer\s+/i.test(raw) ? raw : ''
  const pure = raw.replace(/^Bearer\s+/i, '') || ''
  return {
    Authorization: bearer || localStorage.getItem('Authorization') || 'Basic c3U6c3Vfc2VjcmV0',
    'Blade-Auth': pure || null
  }
}

const request: AppRequest = axios.create({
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
}) as AppRequest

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
  }

  return config
})

/**
 * @description 响应收到后的拦截器
 * @returns {AxiosResponse} payload
 */
request.interceptors.response.use(async (response: any) => {
  return Promise.resolve(response.data)
}, err)

export default request
