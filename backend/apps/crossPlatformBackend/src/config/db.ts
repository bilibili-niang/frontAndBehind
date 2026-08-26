import { Sequelize } from 'sequelize-typescript'
import User from '@/schema/user'
import Authority from '@/schema/authority'
import * as process from 'node:process'
import { info, error } from './log4j'
import Resume from '@/schema/resume'
import IllegalRequest from '@/schema/illegalRequest'
import Navigation from '@/schema/navigation'
import SystemPage from '@/schema/systemPage'
import CustomPage from '@/schema/customPage'
import AuthWeapp from '@/schema/authWeapp'
import Role from '@/schema/role'
import Permission from '@/schema/permission'
import UserRole from '@/schema/userRole'
import RolePermission from '@/schema/rolePermission'
import Menu from '@/schema/menu'
import DataPermission from '@/schema/dataPermission'
import SeoPushLog from '@/schema/SeoPushLog'
import SeoUrlList from '@/schema/SeoUrlList'
import ShareCategory from '@/schema/share/ShareCategory'
import ShareTag from '@/schema/share/ShareTag'
import Share from '@/schema/share/Share'
import ShareFavorite from '@/schema/share/ShareFavorite'
import ShareLike from '@/schema/share/ShareLike'
import ShareComment from '@/schema/share/ShareComment'
import ShareReport from '@/schema/share/ShareReport'
import PanCrawlTask from '@/schema/panCrawl/PanCrawlTask'
import PanCrawlResource from '@/schema/panCrawl/PanCrawlResource'
import CronJob from '@/schema/cron/CronJob'
import CronLog from '@/schema/cron/CronLog'
import CronConfig from '@/schema/cron/CronConfig'

// 根据环境确定数据库名称
const NODE_ENV = process.env.NODE_ENV || 'local' // 默认使用 local 环境
info(`NODE_ENV: ${NODE_ENV}`)

// 根据运行环境选择不同的数据库名称
const getDatabaseName = () => {
  // 优先使用环境变量配置的数据库名
  if (process.env.DATABASE_NAME) {
    return process.env.DATABASE_NAME
  }
  // 如果没有配置，根据环境使用默认数据库名
  if (NODE_ENV === 'local') {
    return 'birthdayDb_test'
  }
  // 如果是生产环境，使用正式环境数据库
  return 'birthdayDb'
}

// 获取最终使用的数据库名称
const DATABASE_NAME = getDatabaseName()

// 记录当前环境和使用的数据库
info(`当前运行环境: ${NODE_ENV}`)
info(`使用数据库: ${DATABASE_NAME}`)

//实例化对象
const seq = new Sequelize(DATABASE_NAME, process.env.USER_NAME, process.env.DATABASE_PASSWORD, {
  dialect: 'mysql',
  host: process.env.DATABASE_HOST || '127.0.0.1',
  port: Number(process.env.DATABASE_PORT),
  logging: false,
  models: [
    User,
    Authority,
    Resume,
    IllegalRequest,
    Navigation,
    SystemPage,
    CustomPage,
    AuthWeapp,
    Role,
    Permission,
    UserRole,
    RolePermission,
    Menu,
    DataPermission,
    SeoPushLog,
    SeoUrlList,
    ShareCategory,
    ShareTag,
    Share,
    ShareFavorite,
    ShareLike,
    ShareComment,
    ShareReport,
    PanCrawlTask,
    PanCrawlResource,
    CronJob,
    CronLog,
    CronConfig
  ],
  pool: {
    max: 5,
    min: 0,
    acquire: 30000,
    idle: 10000
  },
  dialectOptions: {
    connectTimeout: 5000
  },
  query: {
    raw: false
  }
})

// 验证连接
seq.authenticate()
  .then(() => {
    info('数据库连接成功')
  })
  .catch((err: unknown) => {
    error(`无法连接到数据库: ${err}`)
  })

export default seq
