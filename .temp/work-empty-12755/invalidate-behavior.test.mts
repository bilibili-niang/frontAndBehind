/**
 * worksCache 失效模块行为验证(纯逻辑,不连库):
 * 1. 无缓存时 invalidate 不炸且触发 rebuild
 * 2. 有缓存时 invalidate 置 at=0 + 触发 rebuild
 * 3. registerWorksRebuild 覆盖式注册
 * 4. 模拟 ShareService 的 getWorksAggregate 链路:失效→过期分支命中→后台重算→新值覆盖
 */
import {
  worksCacheState,
  registerWorksRebuild,
  invalidateWorksCache,
} from '../../backend/apps/crossPlatformBackend/src/service/Share/shared/worksCache'

let rebuildCalls = 0
registerWorksRebuild(() => { rebuildCalls++ })

// 1. 无缓存 invalidate
invalidateWorksCache()
if (rebuildCalls !== 1) throw new Error(`用例1失败: rebuild 调用 ${rebuildCalls} 次`)
console.log('用例1 通过:无缓存 invalidate 不炸且触发 rebuild')

// 2. 有缓存 invalidate
worksCacheState.cache = { works: [{ workKey: 'e:tmdb:1', items: [], rep: {}, hot: 0, latestCreatedAt: null, members: [{ id: 's1' }] }], at: Date.now(), refreshing: null }
invalidateWorksCache()
if (worksCacheState.cache!.at !== 0) throw new Error('用例2失败: at 未置 0')
if (rebuildCalls !== 2) throw new Error(`用例2失败: rebuild 调用 ${rebuildCalls} 次`)
console.log('用例2 通过:有缓存 invalidate 置 at=0 且触发 rebuild')

// 3. 模拟 getWorksAggregate 过期分支(照 ShareService 实现同构):
//    at=0 → 过期命中 → 后台重算(40ms 模拟) → 完成覆盖缓存
const stale = Date.now() - worksCacheState.cache!.at >= 5 * 60 * 1000
if (!stale) throw new Error('用例3失败: at=0 未命中过期判断')
if (worksCacheState.cache!.refreshing) throw new Error('用例3失败: refreshing 应为空')
worksCacheState.cache!.refreshing = new Promise<void>((resolve) => {
  setTimeout(() => {
    worksCacheState.cache = { works: [{ workKey: 'e:tmdb:2', items: [], rep: {}, hot: 0, latestCreatedAt: null, members: [{ id: 's2' }] }], at: Date.now(), refreshing: null }
    resolve()
  }, 40)
})
const served = worksCacheState.cache.works // 重算期间读路径拿旧值
if (served[0].workKey !== 'e:tmdb:1') throw new Error('用例3失败: 重算期间未返回旧值')
await new Promise((r) => setTimeout(r, 60))
if (worksCacheState.cache.works[0].workKey !== 'e:tmdb:2') throw new Error('用例3失败: 重算完成后缓存未更新')
if (worksCacheState.cache.at === 0) throw new Error('用例3失败: 新缓存 at 应为完成时刻')
console.log('用例3 通过:失效→SWR 旧值→后台重算→新值覆盖 全链路')

// 4. 覆盖式注册
let last = ''
registerWorksRebuild(() => { last = 'new' })
invalidateWorksCache()
if (last !== 'new') throw new Error('用例4失败: 未覆盖注册')
console.log('用例4 通过:registerWorksRebuild 覆盖式注册')

console.log('全部通过')
