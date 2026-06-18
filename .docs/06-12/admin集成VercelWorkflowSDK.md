# Admin 前端集成 Vercel Workflow SDK

## 需求说明

在 admin 前端项目中集成 Vercel Workflow SDK，用于构建持久化、弹性和可观察的工作流。Workflow SDK 允许我们创建可以长时间运行、自动重试、并且支持暂停和恢复的工作流。

## 改动思路

1. **配置 Vite 插件**：在 `vite.config.ts` 中添加 workflow 插件，以支持 `"use workflow"` 和 `"use step"` 指令
2. **配置 TypeScript 支持**：在 `tsconfig.app.json` 中添加 workflow TypeScript 插件，提供更好的 IDE 提示
3. **创建示例工作流**：提供示例文件，展示 workflow 的基本用法
4. **编写文档**：详细说明如何使用 workflow SDK

## 修改的文件

### 1. `frontApps/apps/admin/vite.config.ts`
- **修改内容**：
  - 导入 `workflow` 插件：`import { workflow } from 'workflow/vite'`
  - 在 `plugins` 数组中添加 `workflow()` 插件配置
- **作用**：启用 workflow SDK 的代码转换功能，识别 `"use workflow"` 和 `"use step"` 指令

### 2. `frontApps/apps/admin/tsconfig.app.json`
- **修改内容**：在 `compilerOptions.plugins` 中添加 workflow 插件配置
  ```json
  "plugins": [
    {
      "name": "workflow"
    }
  ]
  ```
- **作用**：为 IDE 提供更好的智能提示和类型支持

### 3. `frontApps/apps/admin/src/workflows/example-workflows.ts`（新文件）
- **内容**：包含两个示例工作流：
  - `handleUserSignup`：用户注册流程
  - `processDataJob`：数据处理流程
- **作用**：展示 workflow SDK 的基本用法，包括工作流定义、步骤定义、延迟执行和错误处理

## Workflow SDK 核心概念

### 1. 工作流 (Workflow)
工作流是用 `"use workflow"` 指令标记的异步函数，它作为各个步骤的编排器。工作流可以长时间运行（几秒、几小时、几天甚至几个月），并且可以在不消耗服务器资源的情况下暂停执行。

### 2. 步骤 (Step)
步骤是用 `"use step"` 指令标记的异步函数，包含实际的业务逻辑。当在工作流中调用步骤时，它会被排队并在单独的请求中运行，同时工作流会被暂停。

### 3. 延迟执行 (Sleep)
使用 `sleep()` 函数可以暂停工作流的执行，而不会消耗任何服务器资源。延迟时间可以是几秒、几小时、几天或几个月。

### 4. 错误处理
- **自动重试**：默认情况下，步骤中抛出的未处理错误会自动重试
- **致命错误**：使用 `FatalError` 可以标记不应该重试的错误

## 使用示例

### 基本工作流定义

```typescript
import { sleep, FatalError } from 'workflow'

export async function myWorkflow(param: string) {
  'use workflow'
  
  const result = await myStep(param)
  await sleep('5s') // 暂停 5 秒
  
  return result
}

async function myStep(param: string) {
  'use step'
  
  if (!param) {
    throw new FatalError('参数无效')
  }
  
  return { success: true, param }
}
```

### 启动工作流

```typescript
import { start } from 'workflow/api'
import { myWorkflow } from './workflows/example-workflows'

// 异步启动工作流，不阻塞应用
await start(myWorkflow, ['参数值'])
```

## 重要特性

1. **持久化执行**：工作流状态会被持久化，即使服务器重启也能恢复
2. **自动重试**：步骤失败时会自动重试
3. **可观察性**：提供 CLI 和 Web UI 来观察工作流运行状态
4. **幂等性**：支持确保操作只执行一次
5. **Vercel 原生集成**：部署到 Vercel 时自动使用 Vercel World 作为后端

## Vercel 集成

### Vercel World

Vercel World 是为部署在 Vercel 上的应用程序提供的完全托管的工作流后端，无需任何配置即可提供可扩展的存储、分布式队列和自动身份验证。

当你部署到 Vercel 时，工作流会自动使用 Vercel World - 无需额外设置！

### 部署到 Vercel

只需要正常部署你的应用程序即可：

```bash
vercel deploy
```

Vercel 会自动：
- 选择 Vercel World 后端
- 使用 OIDC 令牌配置身份验证
- 配置存储和队列基础设施
- 按环境（生产、预览、开发）隔离数据

### Vercel 上的可观察性

工作流可观察性已内置到 Vercel 仪表板的项目页面中。

```bash
# 列出工作流运行（打开 Vercel 仪表板）
npx workflow inspect runs --backend vercel

# 启动 Web UI（打开 Vercel 仪表板）
npx workflow web --backend vercel
```

### Vercel 上的版本控制

在 Vercel 上，工作流运行会与启动它们的部署绑定在一起：
- 现有工作流运行会在其原始部署上继续执行，即使部署了新代码
- 新的工作流运行会在最新部署上启动
- 代码更改不会破坏正在进行的工作流

### Vercel 上的安全性

Vercel 上的工作流处理函数不能通过公共端点访问，只有通过 Vercel Queues 传递的消息才能触发执行，无需额外添加身份验证或授权逻辑。

## 开发和调试

### 本地开发

在本地开发时，使用本地 World：

```bash
# 打开本地 Web UI
npx workflow web
```

### Vercel 上的调试

```bash
# 查看 Vercel 上的工作流运行
npx workflow inspect runs --backend vercel
```

## 注意事项

1. **不要在工作流中直接执行 I/O 操作**：所有 I/O 操作应该放在步骤中
2. **避免随机性**：工作流函数应该是确定性的，避免使用 `Math.random()` 等随机函数
3. **保持工作流简单**：工作流应该只负责编排，复杂逻辑放在步骤中
4. **错误处理**：使用 `FatalError` 来标记不应该重试的错误
5. **Vercel 区域**：Vercel World 目前仅部署在 `iad1` 区域，为获得最佳性能，建议将应用程序部署到 `iad1`
6. **数据驻留**：工作流数据存储在 `iad1` 区域，与应用程序部署位置无关

## 相关资源

- Workflow SDK 官方文档：`node_modules/workflow/docs`
- 基础概念：`node_modules/workflow/docs/foundations`
- API 参考：`node_modules/workflow/docs/api-reference`
- Vercel Workflow 官方文档：https://vercel.com/docs/workflow
