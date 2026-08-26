import Router from 'koa-router'
import authWeappRouter from './authWeapp'
import dataPermissionRouter from './dataPermission'
import decorateRouter from './decorate'
import fakeApiRouter from './fakeApi'
import iconsRouter from './icons'
import menuRouter from './menu'
import navigationRouter from './navigation'
import permissionRouter from './permission'
import resumeRouter from './resume'
import resumePublicRouter from './resume-public'
import resumeTemplateRouter from './resume-template'
import resumeVersionRouter from './resume-version'
import resumeAttachmentRouter from './resume-attachment'
import resumeAiRouter from './resume-ai'
import roleRouter from './role'
import seoRouter from './seo'
import shareRouter from './share'
import cronRouter from './cron'
import panCrawlRouter from './pan-crawl'
import staticRouter from './static'
import systemPageRouter from './systemPage'
import toolRouter from './tool'
import uploadRouter from './upload'
import userRouter from './user'
import userProfileRouter from './userProfile'
import weatherRouter from './wather'

const apiRouter = new Router({ prefix: '/api' })

const routers = [
  authWeappRouter,
  dataPermissionRouter,
  decorateRouter,
  fakeApiRouter,
  iconsRouter,
  menuRouter,
  navigationRouter,
  permissionRouter,
  resumeRouter,
  resumePublicRouter,
  resumeTemplateRouter,
  resumeVersionRouter,
  resumeAttachmentRouter,
  resumeAiRouter,
  roleRouter,
  seoRouter,
  shareRouter,
  cronRouter,
  panCrawlRouter,
  staticRouter,
  systemPageRouter,
  toolRouter,
  uploadRouter,
  userRouter,
  userProfileRouter,
  weatherRouter
]

routers.forEach(router => {
  if (router?.routes) {
    apiRouter.use(router.routes() as any)
  }
})

export default apiRouter
