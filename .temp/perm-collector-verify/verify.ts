/** 权限收集器扫描验证（P0 验收）：纯内存 collect()，不连库 */
import { permissionCollectorService } from '../../backend/apps/crossPlatformBackend/src/service/PermissionCollectorService'

const collected = permissionCollectorService.collect()
console.log('total:', collected.length)
const manage = collected.filter(c => c.code === 'permission:manage')
console.log('permission:manage:', JSON.stringify(manage, null, 2))
console.log('sample:', collected.slice(0, 8).map(c => `${c.code} <- ${c.remark}`).join('\n'))
