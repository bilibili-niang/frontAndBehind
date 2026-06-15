// 翻译为英文
import { request } from '@pkg/core'

export const $transform = async (data: object) => {
  return request({
    method: 'post',
    url: '/api/tool/translate',
    data,
  })
}