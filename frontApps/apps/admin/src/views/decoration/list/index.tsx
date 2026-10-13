import { defineAsyncComponent } from 'vue'
// 装修列表
import { RouteMeta } from '@/router/routeMeta'
// 装修库按需加载（2026-10-13 性能优化③）：eager routeMeta 会把本视图模块拖进入口，
// 异步包装后入口只留薄壳，装修库整包仅进入本页时才加载
const navigationList = defineAsyncComponent(() => import('@pkg/decoration').then(m => ({ default: m.navigationList })))


export const routeMeta: RouteMeta = {
  title: '导航管理',
  keepAlive: true,
  order: 3,
  role: 'admin'
}
