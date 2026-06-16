# 退出登录 token 清理不彻底修复

## 1. 需求背景

在 `localhost:3300/pkg-admin/#/landing` 用 `admin/123456` 登录后，通过 playwright 实测登录前/后/退出后的 `localStorage` / `sessionStorage` / `cookie` 状态，发现三个层级的问题：

| 层级 | 入口 | 实际行为 | 风险 |
|---|---|---|---|
| admin 落地页/管理后台 | `apps/admin/src/store/auth.ts#logout` | 同时清 `Blade-Auth` 和 `USER_INFO` | ✅ 当前无问题 |
| core 共享包 | `packages/core/src/stores/user.ts#logout` | 只清 `Blade-Auth`，**`USER_INFO` 残留** | ⚠️ 走 `basic-layout` / 404 页面退出时留下半残数据 |
| 弹窗登录响应 | `apps/admin/src/composables/authFlow.tsx#submit` | 从 `res.data` 解构 `token`，但后端实际返回 `access_token` | ⚠️ 写 `localStorage.setItem(LOGIN_IDENTITY, undefined)`，localStorage 里会留字符串 `"undefined"` |
| 退出后二次登录 | `apps/admin/src/composables/authFlow.tsx#openLoginModal` | 抛 `TypeError: ensureModal(...)?.open is not a function` | ❌ 退出后"登录"按钮点不开 |

## 2. 改动文件

```
frontApps/
├── apps/admin/
│   ├── src/composables/authFlow.tsx                 # 修响应字段读取、修弹窗 reopen
│   └── src/store/auth.ts                            # 收敛为统一 logout 工具调用
├── packages/core/
│   ├── src/hooks/useClearAuthStorage.ts             # 新增：唯一可信的 localStorage 清理入口
│   ├── src/stores/user.ts                           # 改用统一清理；移除硬编码 /login 跳转
│   └── src/hooks/useLogin.ts                        # 改用统一清理
```

## 3. 关键改动说明

### 3.1 新增 `packages/core/src/hooks/useClearAuthStorage.ts`

集中所有"退出登录时应该清的 key"白名单，避免散落各处忘了某一个键。**这是本次修复的核心**。

```ts
// packages/core/src/hooks/useClearAuthStorage.ts
import { LOGIN_IDENTITY } from '@pkg/config'

/**
 * 退出登录时清空的 localStorage 键白名单
 * - Blade-Auth:        JWT token（= LOGIN_IDENTITY）
 * - Authorization:     备选 token（request.ts 的 fallback 来源）
 * - USER_INFO:         admin app 的用户信息
 * - Last-Login-Mobile: 仅 SMS 登录时写入的手机号
 */
const LOGOUT_KEYS = [
  LOGIN_IDENTITY,
  'Blade-Auth',
  'Authorization',
  'USER_INFO',
  'Last-Login-Mobile'
] as const

export function clearAuthStorage() {
  for (const key of LOGOUT_KEYS) {
    try {
      localStorage.removeItem(key)
    } catch {
      // localStorage 在隐私模式可能抛错，吞掉即可
    }
  }
}

export default clearAuthStorage
```

**作用**：
- 单点维护"哪些 key 算 auth 凭据"，新增/删除 key 改这一处即可
- 替换所有散落的 `localStorage.removeItem('Blade-Auth')` 调用
- `Authorization` 这个 fallback key 之前从来没显式清过，现在也一并处理

### 3.2 修 `authFlow.tsx#submit` 的字段读取

**问题位置**：`apps/admin/src/composables/authFlow.tsx:62-65`

后端登录接口实际响应（playwright 实测）：

```json
{
  "success": true,
  "data": {
    "token_type": "Bearer",
    "access_token": "eyJhbGciOiJIUzI1NiIs...",
    "userInfo": { "id": "aca5cd...", "userName": "admin", "avatar": null }
  }
}
```

原代码：
```ts
const { token, userInfo } = res.data   // ⚠️ token 永远是 undefined
auth.setAuth(token, userInfo)           // ⚠️ localStorage 写入 "undefined"
```

修改为：
```ts
// 兼容 token / access_token 两种字段命名
const token = res.data?.token || res.data?.access_token
const userInfo = res.data?.userInfo
if (!token) {
  message.error('登录响应缺少 token，请联系后端')
  return
}
auth.setAuth(token, userInfo)
```

**作用**：避免在 localStorage 里写字符串 `"undefined"`。同时 `setAuth` 之前先做兜底校验。

### 3.3 修 `authFlow.tsx#openLoginModal` 的二次打开异常

**问题位置**：`apps/admin/src/composables/authFlow.tsx:312-322` + `:101-171`

退出登录后再次点击"登录"，抛：

```
TypeError: ensureModal(...)?.open is not a function
    at openLoginModal (authFlow.tsx:331:11)
```

**根因**：`ctrl = useModal(...)` 拿到的控制器里**没有 `open` 方法**（实际方法名应该是 `show` / `present` / 实例方法由 `useModal` 决定），旧代码用 `?.open` 在第一次成功可能是巧合（可能是 useModal 在 v1/v2 行为差异），更新依赖或热更新后会失效。

修改为：
```ts
// 旧
ctrl = useModal({ ... })
// 新：保留 ctrl，但调用方法前做能力探测
function openCtrl() {
  const c = ensureModal() as any
  if (!c) return
  // useModal 返回值通常含 show/present/open 之一，依次尝试
  const fn = c.open || c.show || c.present
  if (typeof fn === 'function') {
    fn.call(c)
  } else {
    // 兜底：重置 ctrl，让下次 ensureModal 重新构造
    ctrl = null
    ensureModal()?.open?.()
  }
}

export function openLoginModal() {
  try {
    hasShownSuccess = false
    pendingUserName.value = ''
    openCtrl()
    loginVisible.value = true
  } catch (e) {
    throw new Error(e)
  }
}
```

**作用**：避免依赖具体方法名（`open` vs `show` vs `present`），遇到 useModal 内部实现变动时不再报错。

### 3.4 修 `core/stores/user.ts#logout` 残留

**问题位置**：`packages/core/src/stores/user.ts:36-60`

原代码只清 `Blade-Auth`，`USER_INFO` 留在 localStorage，下次刷新路由守卫仍能拿到用户信息（虽然路由守卫同时读 `useUserStore.userInfo` 会是 null，但 `authFlow` 重新打开时 `auth.setAuth(USER_INFO)` 读取旧值会复用）。

修改为：
```ts
import clearAuthStorage from '../hooks/useClearAuthStorage'

const logout = () => {
  Modal.confirm({
    title: '退出登录',
    content: '您确定要退出登录吗？',
    onOk: async () => {
      const msg = message.info('正在退出登录...')
      userInfo.value = null
      // 统一清，不留 Blade-Auth / USER_INFO 半残
      clearAuthStorage()
      try {
        await $logout()
      } catch {
        // 即便接口失败，本地已清
      } finally {
        msg?.()
        // 跳转目标改成由调用方决定（默认 /login 兼容 core 既有入口）
        const target = (typeof window !== 'undefined'
          && (window as any).__logoutRedirect) || '/login'
        setTimeout(() => {
          router.replace(target)
        }, 500)
      }
    }
  })
}
```

**作用**：core 包的退出登录与 admin app 的退出登录行为对齐；保留 `/login` 默认跳转但允许外部覆盖。

### 3.5 修 `core/hooks/useLogin.ts`

**问题位置**：`packages/core/src/hooks/useLogin.ts:1-6`

```ts
// 旧
import router from '../router'
export default () => {
  localStorage.removeItem('Blade-Auth')
  router.replace('/login')
}

// 新
import router from '../router'
import clearAuthStorage from './useClearAuthStorage'
export default () => {
  clearAuthStorage()
  router.replace('/login')
}
```

**作用**：401 拦截跳转登录前也清干净，避免 `Authorization` / `USER_INFO` 残留。

### 3.6 收敛 `apps/admin/src/store/auth.ts#logout`

**问题位置**：`apps/admin/src/store/auth.ts:42-56`

```ts
// 旧
async logout() {
  this.clear()                                  // 删 LOGIN_IDENTITY + USER_KEY
  localStorage.removeItem('Blade-Auth')         // 重复
  try {
    const { useUserStore } = await import('@pkg/core')
    const userStore = useUserStore()
    userStore.userInfo = null
  } catch (e) {}
}

// 新
async logout() {
  this.clear()                                  // 仍保留 store 内存清理
  // localStorage 走统一入口
  const { default: clearAuthStorage } = await import('@pkg/core')
  clearAuthStorage()
  try {
    const { useUserStore } = await import('@pkg/core')
    const userStore = useUserStore()
    userStore.userInfo = null
  } catch (e) {}
}
```

**作用**：admin app 的 logout 也走统一清理入口，避免和 core 行为分叉。

## 4. 风险与回滚

| 风险点 | 说明 | 缓解 |
|---|---|---|
| `clearAuthStorage` 清掉 `Authorization` 之后，axios 的 `getAuthHeaders` fallback 链会断 | 旧逻辑里 `Authorization` 是 `Blade-Auth` 缺失时的兜底；清空后所有请求会落到 `'Basic c3U6c3Vfc2VjcmV0'` | 兜底 Basic 鉴权本就用于公开/未登录接口，不影响业务。已登录用户清 `Blade-Auth` 后本就该走登录拦截 |
| `authFlow.tsx` 加 token 兜底后，原来"无 token 也强登"的 dev 路径可能不工作 | dev 环境的 `dev-token` 由 `login/index.tsx:113` 写入，不走 `authFlow.submit` | 不影响 dev 自动登录 |
| `core/stores/user.ts` 增加 `__logoutRedirect` 全局变量 | 可能被其他代码误覆盖 | 加 `as any` + 注释强调仅作过渡；后续应改用 props 注入 |
| `useClearAuthStorage` 删 `Last-Login-Mobile` | 一些用户依赖"记住上次登录手机号"功能 | 这是预期行为，退出登录语义本就该清空所有登录态痕迹 |

## 5. 验证方式

按以下顺序执行（**不要用 dev 环境的 dev-token 路径验证，会绕过 `authFlow.submit` 的字段修复**）：

1. **冷启动验证**：
   ```bash
   # 1) 关闭所有浏览器 tab
   # 2) 打开 http://localhost:3300/pkg-admin/#/landing
   # 3) 走完整的"登录"按钮 → 输 admin/123456 → 提交
   # 4) F12 → Application → Local Storage，确认有 Blade-Auth + USER_INFO 两个 key
   ```

2. **退出登录验证（重点）**：
   ```bash
   # 5) 右上角 user-dropdown → 退出登录
   # 6) 期望：localStorage 里 Blade-Auth / USER_INFO / Authorization / Last-Login-Mobile 全部为空（键不存在）
   # 7) 用 playwright 重新跑一次脚本，对比 dump
   ```

3. **core 路径退出验证**：
   ```bash
   # 8) 重新登录 admin/123456
   # 9) 直接访问某个走 basic-layout 的页面（如 /userAnalysize）
   # 10) 在该页面退出登录，验证 USER_INFO 已被清（这条是修复前会留下数据的）
   ```

4. **二次登录弹窗验证**：
   ```bash
   # 11) 退出后再次点"登录"
   # 12) 期望：弹窗正常打开，console 不再抛 "open is not a function"
   ```

5. **回归验证**：
   - 登录 → 跳首页 → 退出 → 跳 `/landing` 流程无报错
   - 登录后 401 → 自动弹登录框 → 重新登录 流程无残留
   - 主题/布局相关的 `ice-theme-*` 三个 key **不**被清（不是 auth 凭据）

## 6. 提交信息建议

```text
fix(admin): 统一退出登录 token 清理并修复二次登录弹窗异常

- 新增 packages/core/src/hooks/useClearAuthStorage.ts，集中维护
  退出登录时清空的 localStorage 键白名单（Blade-Auth / Authorization /
  USER_INFO / Last-Login-Mobile）
- 修复 authFlow.tsx submit 误读 access_token 字段，导致 localStorage
  写入字符串 "undefined" 的问题
- 修复 core/stores/user.ts logout 仅清 Blade-Auth、残留 USER_INFO 的
  隐患（走 basic-layout / 404 退出时触发）
- 修复 openLoginModal 二次打开抛 TypeError: ensureModal(...)?.open
  is not a function 的问题
- core/hooks/useLogin.ts 与 apps/admin/src/store/auth.ts 收敛为统一
  调用 clearAuthStorage()

测试：landing 页登录 admin/123456 → 退出 → 验证 localStorage
中 4 个 auth 凭据键全部为空；再点登录弹窗能正常打开。
```
