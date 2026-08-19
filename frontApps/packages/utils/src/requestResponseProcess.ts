/**
 * 请求响应处理工具
 * 统一处理 API 响应，支持链式调用和自动 toast 提示
 */

// 注意:为避免与 @pkg/ui 形成 ESM 循环依赖,这里改为函数内 dynamic import,
// 模块加载时不再触发反向依赖
const getMessage = () => import('@pkg/ui').then((m) => m.message)

/**
 * API 响应基础格式
 *
 * 兼容两种常见后端响应：
 * 1) { success, data?, message? }（最简）
 * 2) { code, success, data, msg }（后端默认 ResponseData）
 */
export interface ApiResponse<T = any> {
  success: boolean
  /** 部分后端可能在失败时不返回 data，data 可能为 null/undefined */
  data?: T | null
  message?: string
  error?: string
  msg?: string
}

/**
 * reqResolve 配置选项
 */
export interface ReqResolveOptions {
  /** 成功提示信息（传入空字符串表示不显示成功提示） */
  successMsg?: string
  /** 失败提示信息 */
  errorMsg?: string
  /** 是否显示成功提示，默认 true */
  showSuccess?: boolean
}

/**
 * 获取错误信息
 */
function getErrorMessage(res: any): string {
  if (!res) return '未知错误'
  return res.error || res.message || res.msg || res.Message || '请求失败'
}

/**
 * 判断 API 是否成功
 */
function isApiSuccess(res: any): boolean {
  return res && res.success === true
}

/**
 * 链式调用包装器
 * 支持 .get()、.ok()、.fail() 方法
 */
export class ResponseChain<T = any> {
  private data: T | null = null
  private error: Error | null = null

  constructor(data: T | null, error?: Error) {
    this.data = data
    if (error) {
      this.error = error
    }
  }

  /**
   * 获取嵌套字段值
   * @param path 字段路径，如 'data.user.name'
   * @param defaultValue 默认值（当字段不存在时返回）
   */
  get<R = any>(path: string, defaultValue: R): R {
    if (this.error || this.data === null) {
      return defaultValue
    }

    const keys = path.split('.')
    let current: any = this.data

    for (const key of keys) {
      if (current === null || current === undefined) {
        return defaultValue
      }
      current = current[key]
    }

    return current !== null && current !== undefined ? current : defaultValue
  }

  /**
   * 获取原始响应数据
   */
  getData(): T | null {
    return this.data
  }

  /**
   * 获取错误信息
   */
  getError(): Error | null {
    return this.error
  }

  /**
   * 判断请求是否成功
   */
  isSuccess(): boolean {
    return this.error === null && this.data !== null
  }

  /**
   * 处理成功情况
   * @param callback 成功时的回调函数
   */
  ok<R = any>(callback: (data: T) => R): R | undefined {
    if (this.error === null && this.data !== null) {
      return callback(this.data)
    }
    return undefined
  }

  /**
   * 处理失败情况
   * @param callback 失败时的回调函数
   */
  fail<R = any>(callback: (error: Error) => R): R | undefined {
    if (this.error) {
      return callback(this.error)
    }
    return undefined
  }
}

/**
 * reqResolve 函数重载类型
 */
export interface ReqResolveResult<T> extends Promise<ResponseChain<T>> {
  reqToast(options?: ReqResolveOptions): Promise<ResponseChain<T> | null>
}

/**
 * 包装 API Promise，统一处理响应并添加链式方法
 *
 * @param apiPromise API 请求的 Promise
 * @returns Promise，带有 .get()、.ok()、.fail()、.reqToast() 链式方法
 *
 * @example
 * // 基础用法
 * const res = await reqResolve(getUserListApi())
 * if (res.isSuccess()) {
 *   const users = res.getData()
 * }
 *
 * @example
 * // 获取嵌套字段
 * const path = await reqResolve(getConfigApi())
 *   .get<string>('data.path', '')
 *
 * @example
 * // 使用 ok/fail
 * const res = await reqResolve(createUserApi(data))
 * res.ok(data => console.log('成功:', data))
 * res.fail(err => console.error('失败:', err.message))
 *
 * @example
 * // 配合 reqToast 自动显示提示
 * reqResolve(updateUserApi(id, data))
 *   .reqToast({ successMsg: '更新成功', errorMsg: '更新失败' })
 *   .then(res => {
 *     if (res?.isSuccess()) refreshList()
 *   })
 */
export function reqResolve<T = any>(apiPromise: Promise<any>): ReqResolveResult<T> {
  const promise = new Promise<ResponseChain<T>>((resolve, reject) => {
    apiPromise
      .then((res: ApiResponse<T>) => {
        if (isApiSuccess(res)) {
          resolve(new ResponseChain<T>(res.data ?? null as any))
        } else {
          const errorMessage = getErrorMessage(res)
          reject(new Error(errorMessage))
        }
      })
      .catch((err: any) => {
        const errorMessage = getErrorMessage(err)
        reject(new Error(errorMessage))
      })
  }) as ReqResolveResult<T>

  // 添加 reqToast 方法
  ;(promise as any).reqToast = function (options: ReqResolveOptions = {}) {
    const { successMsg = '操作成功', errorMsg = '操作失败', showSuccess = true } = options

    // 透传原 promise 类型，避免破坏链式签名
    return promise.then(async (chain) => {
      if (showSuccess && successMsg !== '') {
        const message = await getMessage()
        message.success(successMsg)
      }
      return chain
    }).catch(async (err: any) => {
      const msg = err?.message || getErrorMessage(err) || errorMsg
      const message = await getMessage()
      message.error(msg)
      return null as any
    }) as ReqResolveResult<T>
  }

  return promise as ReqResolveResult<T>
}

/**
 * 同步版本的包装器，适用于已获取到响应数据的场景
 */
export function wrapResponse<T = any>(data: T | null, error?: Error | string): ResponseChain<T> {
  const err = typeof error === 'string' ? new Error(error) : error
  return new ResponseChain<T>(data, err)
}

/**
 * 简化版的 reqResolve，直接返回 data 或 null
 * 失败时自动显示 toast 提示
 *
 * @param apiPromise API 请求的 Promise
 * @param options 配置选项
 * @returns Promise，成功时返回 data，失败时返回 null
 *
 * @example
 * // 成功不提示
 * const path = await reqResolveSimple(getConfigApi(), { showSuccess: false })
 *   .then(res => res?.path)
 *
 * @example
 * // 自定义提示
 * const user = await reqResolveSimple(createUserApi(data), {
 *   successMsg: '创建成功',
 *   errorMsg: '创建失败'
 * })
 */
export async function reqResolveSimple<T = any>(
  apiPromise: Promise<ApiResponse<T>>,
  options: ReqResolveOptions = {}
): Promise<T | null> {
  const { successMsg = '操作成功', errorMsg = '操作失败', showSuccess = true } = options
  const message = await getMessage()

  try {
    const res = await apiPromise

    if (isApiSuccess(res)) {
      if (showSuccess && successMsg !== '') {
        message.success(successMsg)
      }
      return res.data ?? null
    } else {
      const errorMessage = getErrorMessage(res) || errorMsg
      message.error(errorMessage)
      return null
    }
  } catch (err: any) {
    const errorMessage = getErrorMessage(err) || errorMsg
    message.error(errorMessage)
    return null
  }
}
