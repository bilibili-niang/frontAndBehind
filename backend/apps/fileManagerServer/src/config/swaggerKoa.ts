import process from 'node:process'

export const swaggerSpec = {
  info: {
    title: process.env.PROJECT_NAME || '@pkg/file-manager-server',
    version: 'v1.0'
  },
  servers: [
    { url: '/', description: 'API 前缀由后端 router.prefix 统一管理' }
  ]
}
