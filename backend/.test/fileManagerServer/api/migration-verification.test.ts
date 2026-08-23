/**
 * ORM 迁移验证测试
 * 验证数据访问层迁移到 sequelize-typescript ORM 后的基本功能
 */

import { describe, it, expect, beforeAll } from 'vitest'
import path from 'path'

// 由于测试在 .test/ 目录下，需要特殊处理路径别名
const srcRoot = path.resolve(__dirname, '../../apps/fileManagerServer/src')

describe('ORM 迁移验证', () => {
  describe('@behind/common mysql 模块', () => {
    it('应该导出 ensureMySqlDatabaseExists', async () => {
      const { ensureMySqlDatabaseExists } = await import('@behind/common')
      expect(typeof ensureMySqlDatabaseExists).toBe('function')
    })

    it('应该导出 createMySqlPool', async () => {
      const { createMySqlPool } = await import('@behind/common')
      expect(typeof createMySqlPool).toBe('function')
    })

    it('应该导出 query/queryOne/execute', async () => {
      const { query, queryOne, execute } = await import('@behind/common')
      expect(typeof query).toBe('function')
      expect(typeof queryOne).toBe('function')
      expect(typeof execute).toBe('function')
    })
  })

  describe('新式 Sequelize Repository', () => {
    it('应该能导入 fileFavoriteSequelizeRepo', async () => {
      const { fileFavoriteSequelizeRepo } = await import(`${srcRoot}/repository/sequelize`)
      expect(fileFavoriteSequelizeRepo).toBeDefined()
      expect(typeof fileFavoriteSequelizeRepo.findAll).toBe('function')
      expect(typeof fileFavoriteSequelizeRepo.create).toBe('function')
    })

    it('应该能导入 mockRouteSequelizeRepo', async () => {
      const { mockRouteSequelizeRepo } = await import(`${srcRoot}/repository/sequelize`)
      expect(mockRouteSequelizeRepo).toBeDefined()
      expect(typeof mockRouteSequelizeRepo.upsertRecord).toBe('function')
      expect(typeof mockRouteSequelizeRepo.deleteByMethodAndPath).toBe('function')
    })

    it('应该能导入 fileSequelizeRepo', async () => {
      const { fileSequelizeRepo } = await import(`${srcRoot}/repository/sequelize`)
      expect(fileSequelizeRepo).toBeDefined()
      expect(typeof fileSequelizeRepo.getCountsByCategory).toBe('function')
    })
  })

  describe('新式 Service', () => {
    it('应该能导入 appConfigService', async () => {
      const { appConfigService } = await import(`${srcRoot}/services/appConfigService`)
      expect(appConfigService).toBeDefined()
      expect(typeof appConfigService.getDatabaseStats).toBe('function')
      expect(typeof appConfigService.maintainDatabase).toBe('function')
      expect(typeof appConfigService.getFileSearchExtraSettings).toBe('function')
      expect(typeof appConfigService.saveFileSearchExtraSettings).toBe('function')
    })

    it('应该能导入 notificationService', async () => {
      const { notificationService } = await import(`${srcRoot}/services/notificationService`)
      expect(notificationService).toBeDefined()
      expect(typeof notificationService.getNotificationPage).toBe('function')
      expect(typeof notificationService.getUnreadCount).toBe('function')
    })

    it('应该能导入 configService', async () => {
      const { ConfigService } = await import(`${srcRoot}/services/configService`)
      expect(ConfigService).toBeDefined()
      const instance = new ConfigService()
      expect(typeof instance.testDatabaseConnection).toBe('function')
      expect(typeof instance.getDatabaseStats).toBe('function')
    })
  })

  describe('文件结构验证', () => {
    it('databaseService.ts 应该被删除', async () => {
      const fs = await import('fs')
      const dbServicePath = path.join(srcRoot, 'services/databaseService.ts')
      expect(fs.existsSync(dbServicePath)).toBe(false)
    })

    it('mysqlCompatDb.ts 应该被删除', async () => {
      const fs = await import('fs')
      const mysqlCompatPath = path.join(srcRoot, 'services/mysqlCompatDb.ts')
      expect(fs.existsSync(mysqlCompatPath)).toBe(false)
    })

    it('sqljs.ts 应该被删除', async () => {
      const fs = await import('fs')
      const sqljsPath = path.join(srcRoot, 'utils/sqljs.ts')
      expect(fs.existsSync(sqljsPath)).toBe(false)
    })

    it('孤儿老式 Repository 应该被删除', async () => {
      const fs = await import('fs')
      const repoDir = path.join(srcRoot, 'repository')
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
        'statsRepository.ts'
      ]
      for (const repo of deletedRepos) {
        const repoPath = path.join(repoDir, repo)
        expect(fs.existsSync(repoPath)).toBe(false)
      }
    })

    it('孤儿 Service 目录应该被删除', async () => {
      const fs = await import('fs')
      const servicesDir = path.join(srcRoot, 'services')
      const deletedDirs = ['appConfig', 'tools']
      for (const dir of deletedDirs) {
        const dirPath = path.join(servicesDir, dir)
        expect(fs.existsSync(dirPath)).toBe(false)
      }
    })
  })
})
