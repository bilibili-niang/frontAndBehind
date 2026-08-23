/**
 * ORM 迁移验证测试
 * 直接运行，不依赖测试框架
 */

import path from 'path'
import fs from 'fs'
import { pathToFileURL } from 'url'

// Windows 兼容：使用 file:// URL
function toFileUrl(filePath: string): string {
  return pathToFileURL(filePath).href
}

const srcRoot = path.resolve(__dirname, '../../apps/fileManagerServer/src')

async function test(name: string, fn: () => Promise<void> | void) {
  try {
    await fn()
    console.log(`✅ ${name}`)
    return true
  } catch (e: any) {
    console.log(`❌ ${name}`)
    console.log(`   Error: ${e.message}`)
    return false
  }
}

async function main() {
  console.log('🔍 开始 ORM 迁移验证测试\n')

  let passed = 0
  let failed = 0

  // 测试 @behind/common mysql 模块
  console.log('📦 测试 @behind/common mysql 模块')
  if (await test('ensureMySqlDatabaseExists 导出', async () => {
    const { ensureMySqlDatabaseExists } = await import('@behind/common')
    if (typeof ensureMySqlDatabaseExists !== 'function') throw new Error('Not a function')
  })) passed++; else failed++

  if (await test('createMySqlPool 导出', async () => {
    const { createMySqlPool } = await import('@behind/common')
    if (typeof createMySqlPool !== 'function') throw new Error('Not a function')
  })) passed++; else failed++

  if (await test('query/queryOne/execute 导出', async () => {
    const { query, queryOne, execute } = await import('@behind/common')
    if (typeof query !== 'function') throw new Error('query not a function')
    if (typeof queryOne !== 'function') throw new Error('queryOne not a function')
    if (typeof execute !== 'function') throw new Error('execute not a function')
  })) passed++; else failed++

  // 测试新式 Sequelize Repository
  console.log('\n📦 测试新式 Sequelize Repository')
  if (await test('fileFavoriteSequelizeRepo 导入', async () => {
    const mod = await import(toFileUrl(path.join(srcRoot, 'repository/sequelize/index.ts')))
    const fileFavoriteSequelizeRepo = (mod as any).fileFavoriteSequelizeRepo
    if (!fileFavoriteSequelizeRepo) throw new Error('fileFavoriteSequelizeRepo not exported')
    if (typeof fileFavoriteSequelizeRepo.findAll !== 'function') throw new Error('findAll not a function')
    if (typeof fileFavoriteSequelizeRepo.create !== 'function') throw new Error('create not a function')
  })) passed++; else failed++

  if (await test('mockRouteSequelizeRepo 导入', async () => {
    const mod = await import(toFileUrl(path.join(srcRoot, 'repository/sequelize/index.ts')))
    const mockRouteSequelizeRepo = (mod as any).mockRouteSequelizeRepo
    if (!mockRouteSequelizeRepo) throw new Error('mockRouteSequelizeRepo not exported')
    if (typeof mockRouteSequelizeRepo.upsertRecord !== 'function') throw new Error('upsertRecord not a function')
  })) passed++; else failed++

  if (await test('fileSequelizeRepo 导入', async () => {
    const mod = await import(toFileUrl(path.join(srcRoot, 'repository/sequelize/index.ts')))
    const fileSequelizeRepo = (mod as any).fileSequelizeRepo
    if (!fileSequelizeRepo) throw new Error('fileSequelizeRepo not exported')
    if (typeof fileSequelizeRepo.getCountsByCategory !== 'function') throw new Error('getCountsByCategory not a function')
  })) passed++; else failed++

  // 测试新式 Service
  console.log('\n📦 测试新式 Service')
  if (await test('appConfigService 导入', async () => {
    const mod = await import(toFileUrl(path.join(srcRoot, 'services/appConfigService.ts')))
    const appConfigService = (mod as any).appConfigService
    if (!appConfigService) throw new Error('appConfigService not exported')
    if (typeof appConfigService.getDatabaseStats !== 'function') throw new Error('getDatabaseStats not a function')
    if (typeof appConfigService.maintainDatabase !== 'function') throw new Error('maintainDatabase not a function')
  })) passed++; else failed++

  if (await test('notificationService 导入', async () => {
    const mod = await import(toFileUrl(path.join(srcRoot, 'services/notificationService.ts')))
    const NotificationService = (mod as any).NotificationService
    if (!NotificationService) throw new Error('NotificationService not exported')
    const instance = new NotificationService()
    if (typeof instance.getNotificationPage !== 'function') throw new Error('getNotificationPage not a function')
  })) passed++; else failed++

  if (await test('ConfigService 导入', async () => {
    const mod = await import(toFileUrl(path.join(srcRoot, 'services/configService.ts')))
    const ConfigService = (mod as any).ConfigService
    if (!ConfigService) throw new Error('ConfigService not exported')
    const instance = new ConfigService()
    if (typeof instance.testDatabaseConnection !== 'function') throw new Error('testDatabaseConnection not a function')
  })) passed++; else failed++

  // 文件结构验证
  console.log('\n📁 测试文件结构')
  const deletedFiles = [
    { path: 'services/databaseService.ts', name: 'databaseService.ts' },
    { path: 'services/mysqlCompatDb.ts', name: 'mysqlCompatDb.ts' },
    { path: 'utils/sqljs.ts', name: 'sqljs.ts' },
  ]

  for (const file of deletedFiles) {
    if (await test(`${file.name} 已删除`, () => {
      const fullPath = path.join(srcRoot, file.path)
      if (fs.existsSync(fullPath)) throw new Error('File still exists')
    })) passed++; else failed++
  }

  const deletedRepos = [
    'apiDocRepository.ts',
    'debugLogRepository.ts',
    'excludeRuleRepository.ts',
    'mockRouteRepository.ts',
    'notificationRepository.ts',
    'searchHistoryRepository.ts',
    'toolsRepository.ts',
    'appConfigRepository.ts',
    'favoriteRepository.ts',
    'statsRepository.ts',
  ]

  if (await test('所有孤儿老式 Repository 已删除', () => {
    for (const repo of deletedRepos) {
      const repoPath = path.join(srcRoot, 'repository', repo)
      if (fs.existsSync(repoPath)) throw new Error(`${repo} still exists`)
    }
  })) passed++; else failed++

  const deletedDirs = [
    'services/appConfig',
    'services/tools',
  ]

  if (await test('所有孤儿 Service 目录已删除', () => {
    for (const dir of deletedDirs) {
      const dirPath = path.join(srcRoot, dir)
      if (fs.existsSync(dirPath)) throw new Error(`${dir} still exists`)
    }
  })) passed++; else failed++

  // 总结
  console.log(`\n${'='.repeat(50)}`)
  console.log(`测试完成: ${passed} 通过, ${failed} 失败`)
  console.log('='.repeat(50))

  if (failed > 0) {
    process.exit(1)
  }
}

main().catch(e => {
  console.error('Test runner error:', e)
  process.exit(1)
})
