import { request } from '../client'

export const devErrorLogApi = {
  async getLogs(params: { current?: number; size?: number; [key: string]: any } = {}): Promise<any> {
    return request({
      path: '/api/dev-error-logs',
      params
    })
  },

  async clearLogs(): Promise<{ code: number; success: boolean; msg?: string; data: null }> {
    return request({
      path: '/api/dev-error-logs',
      method: 'DELETE'
    })
  }
}
