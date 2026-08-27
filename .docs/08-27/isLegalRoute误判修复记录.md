# isLegalRoute 误判修复（方案 C）

> **日期**：2026-08-27
> **作者**：AI（ZCode）
> **状态**：已实施（未提交 git）
> **关联**：[数据表冗余分析与清理报告.md](数据表冗余分析与清理报告.md) §附带发现

---

## 一、问题回顾

`illegal_request` 表记录了两类数据：
- ✅ 真实外部扫描（`/`、乱路径）——设计要抓的
- ❌ 自家 `/api/*` 接口误判——`isLegalRoute()` 只查 `indexRouter` 的路由栈，不知道 `api-index` 挂载的业务路由

根因：`persistIfIllegal` 挂载在 trace/debug/info/warn/error/fatal **每一级日志函数**上，业务接口一打日志就触发路由合法性检查，而检查器看不见 `/api` 路由。

## 二、方案 C 实施内容（3 个文件）

### 文件 1：`config/log4j.ts`（删耦合 + 白名单加 export）

| 位置 | 动作 |
|------|------|
| `ILLEGAL_ROUTE_WHITELIST`（:128） | 加 `export`（供 app/index.ts 复用） |
| `persistIfIllegal` 函数（:135-165） | **整体删除**（~30 行） |
| trace/debug/info/warn/error/fatal 6 个函数 | **删除** 6 处 `persistIfIllegal(...)` 调用，日志函数回归纯日志职责 |

净效果：~60 行耦合代码删除，日志函数不再有数据库副作用。

### 文件 2：`app/index.ts`（404 中间件直接落库）

顶部 import 加 `logIllegalRequest, ILLEGAL_ROUTE_WHITELIST`（from `@/config/log4j`）。

404 中间件（原来只打 trace 文件日志）改为：

```ts
.use((ctx) => {
  if (ctx.body !== undefined && ctx.status !== 404) return  // 路由已处理，跳过
  if (!ILLEGAL_ROUTE_WHITELIST.some(reg => reg.test(ctx.path))) {
    logIllegalRequest({...statusCode=404, level='warn', reason='no route matched'})
  }
  trace('未知url ' + ctx.request.url, {...})   // 保留纯文件日志
  // ...
})
```

### 文件 3：`router/index.ts`（删死代码）

`isLegalRoute` 函数（:60-82）整体删除 + `export { isLegalRoute }` 删除——调用方（log4j.ts persistIfIllegal）已清零。

## 三、链路验证结果

| 场景 | 预期 | 结果 |
|------|------|------|
| `/not-exist-abc`（非法路径） | 入库 | ✅ 已落库，reason='no route matched'，level='warn' |
| `/api/share/list`（合法业务路由） | 不入库 | ✅ 路由处理后 body 有值，404 中间件跳过 |
| `/favicon.ico`（白名单） | 不入库 | ✅ 白名单命中，跳过 |
| 静态文件 `.html/.css/.js` 等 | 不入库 | ✅ 白名单正则命中 |
| 存量 `/api/*` 误判数据 | 清除 | ✅ 已清理（原有记录，当前 0 条） |
| isLegalRoute / persistIfIllegal 残留 | 无 | ✅ 全项目 grep 零命中 |

## 四、改动影响评估

- 无接口变化、无表结构变化、无前端影响——纯后端内部行为修正
- 净效果：删 2 个函数 + 6 处挂载（~60 行耦合代码），404 中间件增 ~10 行
- 每条日志省一次路由表遍历（性能正面）
- `illegal_request` 表语义从"打过日志且路由判定存疑的请求"变为准确的"**未匹配任何路由的请求**"

## 五、后续

- [ ] 合并前跑 `pnpm adminBackend:typecheck`
