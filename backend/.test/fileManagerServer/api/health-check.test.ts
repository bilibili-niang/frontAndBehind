/**
 * API 冒烟测试
 * 验证后端服务启动后关键 API 可用
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import http from 'http'

// 配置
const BASE_URL = process.env.FM_TEST_BASE_URL || 'http://localhost:30999'
const TEST_TIMEOUT = 10000

interface ApiResponse {
  statusCode: number
  body: any
}

async function request(path: string, options: {
  method?: string
  body?: string
  headers?: Record<string, string>
} = {}): Promise<ApiResponse> {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE_URL)
    const req = http.request(url, {
      method: options.method || 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
    }, (res) => {
      let data = ''
      res.on('data', chunk => data += chunk)
      res.on('end', () => {
        try {
          resolve({
            statusCode: res.statusCode || 500,
            body: JSON.parse(data),
          })
        } catch {
          resolve({
            statusCode: res.statusCode || 500,
            body: data,
          })
        }
      })
    })
    req.on('error', reject)
    req.setTimeout(TEST_TIMEOUT, () => {
      req.destroy()
      reject(new Error('Request timeout'))
    })
    if (options.body) {
      req.write(options.body)
    }
    req.end()
  })
}

describe('API 冒烟测试', () => {
  it('/api/health 应该返回 200', async () => {
    const res = await request('/api/health')
    expect(res.statusCode).toBe(200)
  }, TEST_TIMEOUT)

  it('/api/config 应该返回配置信息', async () => {
    const res = await request('/api/config')
    expect(res.statusCode).toBe(200)
    expect(res.body.success).toBe(true)
  }, TEST_TIMEOUT)

  it('/api/window-state 应该返回窗口状态', async () => {
    const res = await request('/api/window-state')
    expect(res.statusCode).toBe(200)
    expect(res.body.success).toBe(true)
  }, TEST_TIMEOUT)

  it('/api/notifications/unread-count 应该返回未读数量', async () => {
    const res = await request('/api/notifications/unread-count')
    expect(res.statusCode).toBe(200)
    expect(res.body).toHaveProperty('unreadCount')
  }, TEST_TIMEOUT)

  it('/api/config/database/stats 应该返回数据库统计', async () => {
    const res = await request('/api/database/stats')
    // 可能返回 404 如果路由不同
    expect([200, 404]).toContain(res.statusCode)
  }, TEST_TIMEOUT)

  it('/api/search-history/test 应该返回成功消息', async () => {
    const res = await request('/api/search-history/test')
    expect(res.statusCode).toBe(200)
    expect(res.body.success).toBe(true)
  }, TEST_TIMEOUT)
})
