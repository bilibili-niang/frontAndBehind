/**
 * Mock 路由类型
 */

export interface MockRouteItem {
  id?: number
  method: string
  path: string
  response: any
}

export interface MockRoutesResponse {
  success: boolean
  routes: MockRouteItem[]
}
