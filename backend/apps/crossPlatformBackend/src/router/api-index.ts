import Router from 'koa-router'
import authWeappRouter from './authWeapp'
import dataPermissionRouter from './dataPermission'
import decorateRouter from './decorate'
import fakeApiRouter from './fakeApi'
import iconsRouter from './icons'
import navigationRouter from './navigation'
import permissionRouter from './permission'
import resumeRouter from './resume'
import roleRouter from './role'
import shopRouter from './shop'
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
  navigationRouter,
  permissionRouter,
  resumeRouter,
  roleRouter,
  shopRouter,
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
