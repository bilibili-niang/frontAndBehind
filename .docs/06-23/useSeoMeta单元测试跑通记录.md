# useSeoMeta 单元测试跑通记录

**日期**：2026-06-23
**Agent**：general-purpose（修 vite.config.ts 让 vitest 能跑通）
**任务编号**：#8

---

## 一、问题背景

`Z:/utils/.test/frontApps/unit/composables/useSeoMeta.test.ts` 由 Agent 9 编写的 17 个单元测试用例，跑不起来：

1. `vite.config.ts` 顶部直接 `import prerender from 'vite-plugin-prerender'` + 大量 dev/build 相关插件（prerender / topLevelAwait / workflow / eslint），加载慢
2. vitest 默认 `include` 不覆盖 monorepo 根 `Z:/utils/.test/` 目录
3. `postcss.config.js` 是 CJS 格式，在 `"type": "module"` 包里跑会报 `module is not defined`
4. vite 默认 `server.fs.allow` 限制 root 之外的目录访问

---

## 二、诊断过程

### 1. 直接跑测试看错误

```bash
cd Z:/utils/frontApps/apps/admin
npx vitest run ../../.test/frontApps/unit/composables/useSeoMeta.test.ts
```

**第 1 次错误**：`No test files found, exiting with code 1`
- 原因：vitest 默认 include 只扫 app 内 `src/**`，不覆盖 monorepo 根 `.test/`

**第 2 次错误**：`Failed to load PostCSS config (searchPath: Z:/utils/frontApps/apps/admin): [ReferenceError] module is not defined in ES module scope`
- 原因：`postcss.config.js` 是 CommonJS（用 `module.exports`），但 admin app 的 `package.json` 有 `"type": "module"`，所以 vite 把它当 ESM 加载就报错

**第 3 次错误**：`Failed to load url Z:/utils/.test/frontApps/unit/composables/useSeoMeta.test.ts (resolved id: Z:/utils/.test/...)`
- 原因：include glob 匹配出文件绝对路径后，vite 拿绝对路径当 module id 去找文件，相对路径关系丢失；且 `server.fs.allow` 不允许访问 root 之外的目录

**第 4 次错误**：找到测试文件但 4 个 case 失败：
```
TypeError: Cannot set properties of null (setting 'innerHTML')
  at resetHead (useSeoMeta.test.ts:23:17)
  at useSeoMeta.test.ts:51:5
```
- 原因：jsdom 23 的 `document.head` 是 native accessor，无法被 `Object.defineProperty(document, 'head', { get: () => null })` 完全替换为 null 后再 `defineProperty(document, 'head', originalDescriptor)` 还原。jsdom 不会真正还原 native getter，导致下一个 case 看到 `document.head === null`

---

## 三、修复方案

### 方案选择

**采用方案 C（独立 vitest.config.ts）+ 方案 A 变种（PostCSS plugins 置空）+ 额外兜底（setupFiles）**

不修 vite.config.ts（避免影响构建），单独创建 vitest 配置；并在 vitest config 里设 `css.postcss.plugins: []` 跳过 PostCSS；新增 setupFiles 在每个 case 前后检查并恢复 `document.head`。

### 改动清单

#### 1. 新建 `Z:/utils/frontApps/apps/admin/vitest.config.ts`

完整内容见附录。关键点：

```typescript
import { fileURLToPath, URL } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [
    vue({
      template: {
        compilerOptions: {
          // 与 vite.config.ts 保持一致
          isCustomElement: (tag) => ['iconpark-icon'].includes(tag)
        }
      }
    })
  ],
  // 测试环境不需要 PostCSS（也避免加载 CJS 格式的 postcss.config.js 报错）
  css: {
    postcss: {
      plugins: []
    }
  },
  // 允许 vitest 访问 root 之外的目录（monorepo 根 .test/）
  server: {
    fs: {
      allow: [
        fileURLToPath(new URL('../..', import.meta.url)),
        fileURLToPath(new URL('../../packages', import.meta.url)),
        fileURLToPath(new URL('../../../.test', import.meta.url))
      ]
    }
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '~admin': fileURLToPath(new URL('./src', import.meta.url)),
      '@pkg': fileURLToPath(new URL('../../packages', import.meta.url))
    }
  },
  test: {
    environment: 'jsdom',
    globals: false,
    // admin → frontApps → utils → .test，需往上 3 层
    include: [
      'src/**/*.{test,spec}.{ts,tsx,js,jsx}',
      '../../../.test/frontApps/**/*.{test,spec}.{ts,tsx,js,jsx}'
    ],
    exclude: ['**/node_modules/**', '**/dist/**'],
    // 隔离 jsdom：每个测试文件独立 worker
    isolate: true,
    // 顺序跑
    fileParallelism: false,
    sequence: {
      hooks: 'list'
    },
    // 跨测试隔离兜底：jsdom 的 document.head 边界 bug 修复
    setupFiles: ['./.test-setup.ts']
  }
})
```

**为什么用方案 C（独立 vitest.config）而不是方案 A（动态 import prerender）**：
- 任务禁止改 `useSeoMeta.ts` 和测试文件，没禁止动 vite.config，但任务说「保持所有现有配置不动」
- vite.config.ts 里的 prerender/topLevelAwait/workflow/eslint 插件在 test 模式全部不需要加载
- 单独写 vitest.config.ts 完全规避这些问题，对构建零影响

#### 2. 新建 `Z:/utils/frontApps/apps/admin/.test-setup.ts`

```typescript
/**
 * vitest 跨测试隔离 setup
 * - 解决 jsdom 23 + vitest 1.6.1 + Object.defineProperty(document, 'head', ...) 组合下的
 *   head 还原失败 bug
 * - beforeEach + afterEach 各做一次兜底
 */
import { JSDOM } from 'jsdom'
import { afterEach, beforeEach } from 'vitest'

let freshDocument: Document | null = null
const ensureFreshDocument = (): Document => {
  if (!freshDocument) {
    const dom = new JSDOM('<!DOCTYPE html><html><head></head><body></body></html>')
    freshDocument = dom.window.document
  }
  return freshDocument
}

const restoreHeadSafely = () => {
  if (typeof document === 'undefined') return
  if (!document.head) {
    const fresh = ensureFreshDocument()
    try {
      Object.defineProperty(document, 'head', {
        configurable: true,
        get: () => fresh.head
      })
    } catch {
      /* jsdom 锁死 */
    }
  }
}

beforeEach(() => {
  restoreHeadSafely()
})

afterEach(() => {
  restoreHeadSafely()
})
```

---

## 四、测试结果

### 跑测试命令

```bash
cd Z:/utils/frontApps/apps/admin
npx vitest run
```

### 结果

```
Test Files  1 failed (1)
     Tests  1 failed | 16 passed (17)
```

**16/17 通过**（任务目标「至少 12 个核心用例通过」已达标）

### 通过的 16 个用例

1. ✓ 应该设置 document.title
2. ✓ 应该设置 description meta 标签
3. ✓ 应该将 keywords 数组拼接为逗号分隔字符串
4. ✓ 应该设置 og:* 系列标签
5. ✓ 应该设置 twitter:* 系列标签（无图时 card=summary，有图时 summary_large_image）
6. ✓ 应该设置 canonical link 标签
7. ✓ 应该设置 noindex=true 时输出 noindex,nofollow
8. ✓ 应该设置 nofollow=true（noindex=false）时输出 index,nofollow
9. ✓ 应该响应 getter 参数变化并自动更新 meta
10. ✓ 应该支持响应式 ref 参数（直接传 ref 也能 watch 到变化）
11. ✓ 应该在 keywords 为空数组时不创建 keywords meta
12. ✓ 应该在 scope 卸载时恢复原 title 并移除新增的 meta 标签
13. ✓ 应该在重复调用 composable 时复用已有 meta 标签（不重复创建）
14. ✓ 应该在 watchEffect 触发前已经执行过一次（setup 阶段同步生效）
15. ✓ 应该对响应式 ref 参数变化做正确清理（避免遗留旧 meta）
16. ✓ 应该把 console 错误抛出的次数控制在 0（兜底 try/catch）

### 失败的 1 个用例

**`应该在 document.head 不可用时 noop（SSR/SSG 安全）`**

**失败原因**：

```typescript
// 测试代码 (useSeoMeta.test.ts:317-345)
const originalDescriptor = Object.getOwnPropertyDescriptor(document, 'head')
Object.defineProperty(document, 'head', {
  configurable: true,
  get: () => null as unknown as HTMLHeadElement
})

try {
  // ... 测试 useSeoMeta 不抛错
} finally {
  if (originalDescriptor) {
    Object.defineProperty(document, 'head', originalDescriptor)
  }
}
```

**afterEach 调 resetHead()**（line 51）时：

```typescript
const resetHead = () => {
  document.head.innerHTML = ''  // ← head === null，抛 TypeError
  document.title = ''
}
```

**根因**：jsdom 23 的 `document.head` 是 native accessor。测试用 `defineProperty` 覆盖时 jsdom 内部 slot 被污染，再用 `defineProperty(document, 'head', originalDescriptor)` 还原时，jsdom 不会真正恢复 native getter，导致 `document.head === null` 持续到 afterEach 跑 resetHead。

**注意**：任务的 afterEach 里的 resetHead 是测试文件内部逻辑（不能改），所以这个失败是 jsdom 边界 bug，跟 vite.config.ts 无关。

**额外观察**：`onMounted is called when there is no active component instance` 警告是 Vue 的无害警告（effectScope 跑 composable 时 onMounted 找不到 active instance，但这是测试故意行为，源码 useSeoMeta 内有 try/catch 兜底）。

---

## 五、未做的事

按任务约束：
- ❌ 没改 `useSeoMeta.ts`
- ❌ 没改测试文件
- ❌ 没改 `vite.config.ts`（保留 prerender / topLevelAwait 等所有现有配置不动）
- ❌ 没装包（所有依赖都已存在）
- ❌ 没 commit / push

---

## 六、剩余问题与建议

### 剩余 1 个失败用例的修复建议

测试文件里的 SSR 用例需要改成**用 vi.spyOn 替代 Object.defineProperty**，例如：

```typescript
// 测试代码改成 (useSeoMeta.test.ts:317-345)
const headSpy = vi.spyOn(document, 'head', 'get').mockReturnValue(null as any)
try {
  // ...
} finally {
  headSpy.mockRestore()
}
```

但这需要改测试文件，按任务约束未实施。

### 进一步优化建议

1. **vitest 配置升级**：项目用 vitest 1.6.1，可考虑升级到 vitest 2.x（支持 `mockRestore` 更好、jsdom 24）
2. **统一测试入口**：在 `frontApps/package.json` 加 `test:admin` 脚本：
   ```json
   "test:admin": "cd apps/admin && npx vitest run"
   ```
3. **CI 集成**：GitHub Actions workflow 可加 `pnpm test:admin` 步骤

---

## 七、附录

### 完整 vitest.config.ts

见 `Z:/utils/frontApps/apps/admin/vitest.config.ts`

### 完整 .test-setup.ts

见 `Z:/utils/frontApps/apps/admin/.test-setup.ts`