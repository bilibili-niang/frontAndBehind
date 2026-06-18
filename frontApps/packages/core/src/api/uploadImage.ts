import request from './request'

/**
 * 上传文件
 * @param file 文件对象
 * @returns 上传结果
 */
export const requestUploadFile = (file: File) => {
  const formData = new FormData()
  formData.append('file', file)
  return request({
    url: '/upload/image',
    method: 'post',
    data: formData,
    headers: {
      'Content-Type': 'multipart/form-data'
    }
  })
}
