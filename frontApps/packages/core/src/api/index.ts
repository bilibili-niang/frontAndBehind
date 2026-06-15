export * from './request'
// API 模块入口
// 业务相关 API 已移除，保留通用请求模块

// 账号管理 API（接口待实现，当前返回空数据占位）
export const $accountList = (_params: any) => Promise.resolve({
  success: true,
  data: { records: [], total: 0, current: 1, size: 20 },
  msg: 'success',
  code: 200
})
export const $accountCreate = (_data: any) => Promise.resolve({ success: true, data: null, msg: 'success', code: 200 })
export const $accountDelete = (_id: string) => Promise.resolve({ success: true, data: null, msg: 'success', code: 200 })
