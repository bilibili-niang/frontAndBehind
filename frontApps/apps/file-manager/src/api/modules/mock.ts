import { request } from '../client'
import type { MockRouteItem, MockRoutesResponse } from '../types'

export const mockApi = {
  async getRoutes(): Promise<MockRoutesResponse> {
    return request({ path: '/api/mock/routes' })
  },

  async addRoute(route: MockRouteItem): Promise<{ success: boolean; message?: string }> {
    return request({
      path: '/api/mock/routes',
      method: 'POST',
      body: route
    })
  },

  async updateRoute(payload: {
    oldMethod: string
    oldPath: string
    method: string
    path: string
    response: any
  }): Promise<{ success: boolean; message?: string }> {
    return request({
      path: '/api/mock/routes',
      method: 'PUT',
      body: payload
    })
  },

  async deleteRoute(method: string, path: string): Promise<{ success: boolean; message?: string }> {
    return request({
      path: '/api/mock/routes',
      method: 'DELETE',
      body: { method, path }
    })
  }
}
