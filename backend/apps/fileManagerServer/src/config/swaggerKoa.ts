import process from 'node:process'

export const swaggerSpec = {
  info: {
    title: process.env.PROJECT_NAME || '@pkg/file-manager-server',
    version: 'v1.0'
  },
  basePath: '/api',
  servers: [
    { url: '/api', description: 'API 前缀（实际请求走 /api）' }
  ]
}
