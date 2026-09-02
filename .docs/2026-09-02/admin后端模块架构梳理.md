# admin 后端模块架构梳理

> 日期：2026-09-02
> 作者：Claude（crossPlatformBackend 全仓扫描）
> 状态：已批准

## 范围

`backend/apps/crossPlatformBackend/src/` 全部模块，含 controller / service / router / middleware / cron / realtime / utils。扫描依据：

- Controller 清单：`ls controller/`
- 路由挂载：`grep applyRoute router/`
- 实际路由前缀：[router/index.ts](backend/apps/crossPlatformBackend/src/router/index.ts)（无前缀，[api-index.ts](backend/apps/crossPlatformBackend/src/router/api-index.ts)（`/api` 前缀）合计 28 个路由模块
- 数据库：[config/db.ts](backend/apps/crossPlatformBackend/src/config/db.ts) 注册 21 张表

## 顶层架构

| 层 | 文件数 | 入口 |
|----|--------|------|
| Controller | 31 文件 / 26 个 class | 装饰器 `@routeConfig`（koa-swagger-decorator）|
| Service | 27 文件 / 19 个模块 | 业务逻辑层 |
| Router | 28 子模块 | [index.ts](backend/apps/crossPlatformBackend/src/router/index.ts) 聚合 + [api-index.ts](backend/apps/crossPlatformBackend/src/router/api-index.ts) `/api` 前缀 |
| Repository | 24 个 | 继承 `BaseRepository<T>`，走 Sequelize ORM |
| Schema | 21 个 Model | 全部走 `sequelize-typescript` 装饰器 |
| Middleware | 7 文件 | jwtMiddleware / errorHandler / rateLimit / permission / seoCronAuth / userMiddleware / loggerMiddleware |
| Cron | 5 文件 | 调度器 + 4 个 Job |
| Realtime | 5 文件 | WebSocket 网关 |
| Utils | 6 文件 | initialize / seo / fake / database-check / port-manager |

## 模块全景（按功能逻辑 8 类划分）

### 一、用户与权限（RBAC 核心）

| 模块 | Controller | Service | 表 |
|------|-----------|---------|----|
| 用户 | [User/index.ts](backend/apps/crossPlatformBackend/src/controller/User/index.ts) | [UserService](backend/apps/crossPlatformBackend/src/service/UserService/index.ts) | user、user_roles、auth_weapp、illegal_request |
| 用户档案 | [UserProfile/index.ts](backend/apps/crossPlatformBackend/src/controller/UserProfile/index.ts) | [UserProfileService](backend/apps/crossPlatformBackend/src/service/UserProfileService/index.ts) | user |
| 角色 | [Role/index.ts](backend/apps/crossPlatformBackend/src/controller/Role/index.ts) | [PermissionService](backend/apps/crossPlatformBackend/src/service/PermissionService/index.ts) | roles、role_permissions |
| 权限 | [Permission/index.ts](backend/apps/crossPlatformBackend/src/controller/Permission/index.ts) | [PermissionService](backend/apps/crossPlatformBackend/src/service/PermissionService/index.ts) | permissions |
| 菜单 | [Menu/index.ts](backend/apps/crossPlatformBackend/src/controller/Menu/index.ts) | [PermissionService](backend/apps/crossPlatformBackend/src/service/PermissionService/index.ts) | menus |

鉴权链路：[middleware/permission/index.ts](backend/apps/crossPlatformBackend/src/middleware/permission/index.ts) 读 `permissions.name` 比对 `@RequirePermission('xxx')`。

### 二、内容分享（核心业务）

| 模块 | Controller | Service | 表 |
|------|-----------|---------|----|
| 分享主体 | [Share/ShareController.ts](backend/apps/crossPlatformBackend/src/controller/Share/ShareController.ts) | [ShareService](backend/apps/crossPlatformBackend/src/service/Share/ShareService/index.ts) | share |
| 分享分类 | [Share/ShareCategoryController.ts](backend/apps/crossPlatformBackend/src/controller/Share/ShareCategoryController.ts) | [ShareCategoryService](backend/apps/crossPlatformBackend/src/service/Share/ShareCategoryService/index.ts) | shareCategory |
| 链接健康检测 | [Share/ShareLinkCheckController.ts](backend/apps/crossPlatformBackend/src/controller/Share/ShareLinkCheckController.ts) | [ShareLinkCheckService](backend/apps/crossPlatformBackend/src/service/Share/ShareLinkCheckService/index.ts) + [LinkCheck](backend/apps/crossPlatformBackend/src/service/Share/LinkCheck/index.ts) | share |
| 导航 | [Navigation/index.ts](backend/apps/crossPlatformBackend/src/controller/Navigation/index.ts) | [NavigationService](backend/apps/crossPlatformBackend/src/service/NavigationService/index.ts) | navigation |
| 系统页面 | [SystemPage/index.ts](backend/apps/crossPlatformBackend/src/controller/SystemPage/index.ts) | [SystemPageService](backend/apps/crossPlatformBackend/src/service/SystemPageService/index.ts) | system_page、custom_page |

### 三、网盘爬取（PanCrawl 完整链路）

| 模块 | Controller | Service | 表 |
|------|-----------|---------|----|
| 爬取任务 | [PanCrawlController.ts](backend/apps/crossPlatformBackend/src/controller/PanCrawl/PanCrawlController.ts) | [PanCrawlService](backend/apps/crossPlatformBackend/src/service/PanCrawl/PanCrawlService/index.ts) | pan_crawl_task |
| 搜索 provider | [SearchProviderController.ts](backend/apps/crossPlatformBackend/src/controller/PanCrawl/SearchProviderController.ts) | [providerRegistry/providerConfigService](backend/apps/crossPlatformBackend/src/service/PanCrawl/search/providerRegistry.ts) | pan_crawl_search_provider |
| 关键词采集器 | — | [movieKeywordCollector](backend/apps/crossPlatformBackend/src/service/PanCrawl/search/movieKeywordCollector.ts) | — |
| 链接提取器 | — | [panLinkExtractor](backend/apps/crossPlatformBackend/src/service/PanCrawl/search/panLinkExtractor.ts) | — |

4 个 provider（Uapi/SerpApi/Bocha/Bing/duckduckgo）全部位于 `service/PanCrawl/search/*Provider.ts`。调度入口：cron 调 [PanCrawlJob](backend/apps/crossPlatformBackend/src/cron/jobs/panCrawl.job.ts)。

### 四、定时任务与运维

| 模块 | Controller | Service | 表 |
|------|-----------|---------|----|
| 调度管理 | [Cron/CronController.ts](backend/apps/crossPlatformBackend/src/controller/Cron/CronController.ts) | [CronService](backend/apps/crossPlatformBackend/src/service/Cron/CronService.ts) | cron_job、cron_log、cron_config |
| 调度日志查询 | — | [CronLogService](backend/apps/crossPlatformBackend/src/service/Cron/CronLogService.ts) | cron_log |
| 调度执行 logger | — | [CronLogger](backend/apps/crossPlatformBackend/src/service/Cron/CronLogger.ts) | cron_log（双写）|
| 4 个 Job | — | [cron/jobs/*.job.ts](backend/apps/crossPlatformBackend/src/cron/jobs/) | — |
| 设备 | — | [DeviceService](backend/apps/crossPlatformBackend/src/service/DeviceService/index.ts) | — |

4 个 Job：`panCrawl` / `shareMaintain` / `seoPush` / `dataClean`，调度核心在 [cron/scheduler.ts](backend/apps/crossPlatformBackend/src/cron/scheduler.ts) + [cron/index.ts](backend/apps/crossPlatformBackend/src/cron/index.ts)。

### 五、SEO 推送

| 模块 | Controller | Service | 表 |
|------|-----------|---------|----|
| Sitemap/Ping | [SeoController/index.ts](backend/apps/crossPlatformBackend/src/controller/SeoController/index.ts) | [SeoCronService](backend/apps/crossPlatformBackend/src/service/SeoCronService/index.ts) | seo_push_log、seo_url_list |
| robots/protocol | [SeoProtocolController/index.ts](backend/apps/crossPlatformBackend/src/controller/SeoProtocolController/index.ts) | — | — |
| 4 个引擎 | — | [utils/seo/engines/*](backend/apps/crossPlatformBackend/src/utils/seo/engines/) | seo_push_log |
| 双层鉴权 | — | [seoCronAuth.ts](backend/apps/crossPlatformBackend/src/middleware/seoCronAuth.ts) | — |

### 六、简历与小程序

| 模块 | Controller | Service | 表 |
|------|-----------|---------|----|
| 简历主表 | [Resume/index.ts](backend/apps/crossPlatformBackend/src/controller/Resume/index.ts) | [ResumeService](backend/apps/crossPlatformBackend/src/service/ResumeService/index.ts) | resume |
| 简历公开页 | [Resume/PublicController.ts](backend/apps/crossPlatformBackend/src/controller/Resume/PublicController.ts) | ResumeService（共享）| resume |
| 简历 AI | [Resume/ResumeAiController.ts](backend/apps/crossPlatformBackend/src/controller/Resume/ResumeAiController.ts) | [ai/AiSummaryProvider](backend/apps/crossPlatformBackend/src/service/ai/AiSummaryProvider.ts) + Mock 实现 | resume |
| 小程序登录 | [AuthWeapp/index.ts](backend/apps/crossPlatformBackend/src/controller/AuthWeapp/index.ts) | [AuthWeappService](backend/apps/crossPlatformBackend/src/service/AuthWeappService/index.ts) | auth_weapp |

### 七、工具与基础设施

| 模块 | Controller | Service | 说明 |
|------|-----------|---------|------|
| 工具聚合 | [Tool/index.ts](backend/apps/crossPlatformBackend/src/controller/Tool/index.ts) | [ToolService](backend/apps/crossPlatformBackend/src/service/ToolService/index.ts) + [service/tool](backend/apps/crossPlatformBackend/src/service/tool/index.ts) | 翻译/非法请求记录 |
| 文件上传 | [Upload/index.ts](backend/apps/crossPlatformBackend/src/controller/Upload/index.ts) | [UploadService](backend/apps/crossPlatformBackend/src/service/UploadService/index.ts) | 文件上传 |
| 图标 | [Icons/index.ts](backend/apps/crossPlatformBackend/src/controller/Icons/index.ts) | — | 图标管理 |
| 天气 | [WeatherForGaode/index.ts](backend/apps/crossPlatformBackend/src/controller/WeatherForGaode/index.ts) | [WeatherForGaodeService](backend/apps/crossPlatformBehind/src/service/WeatherForGaodeService/index.ts)（实为 crossPlatformBackend） | 高德 API |
| 装修 | [Decorate/index.ts](backend/apps/crossPlatformBackend/src/controller/Decorate/index.ts) | [DecorateService](backend/apps/crossPlatformBackend/src/service/DecorateService/index.ts) | 页面装修 |
| 假接口（开发） | [FakeApi/index.ts](backend/apps/crossPlatformBackend/src/controller/FakeApi/index.ts) | [FakeApiService](backend/apps/crossPlatformBehind/src/service/FakeApiService/index.ts) | 假数据（仅 dev） |

### 八、实时通信与日志

| 模块 | Controller | Service | 消费方 |
|------|-----------|---------|--------|
| WebSocket 网关 | [realtime/wsGateway.ts](backend/apps/crossPlatformBackend/src/realtime/wsGateway.ts) | [realtime/eventBus.ts](backend/apps/crossPlatformBackend/src/realtime/eventBus.ts) + eventKey + subscriptionRegistry + protocol | PanCrawl/Share 等 |
| 应用日志 | [Log/index.ts](backend/apps/crossPlatformBackend/src/controller/Log/index.ts) | [LogService/index.ts](backend/apps/crossPlatformBackend/src/service/LogService/index.ts) | app_log 表 |
| 测试接口 | [Test/TestController.ts](backend/apps/crossPlatformBackend/src/controller/Test/TestController.ts) | — | — |
| 通用 | [common/index.ts](backend/apps/crossPlatformBackend/src/controller/common/index.ts) | — | — |

注：`Log`、`Test`、`common` 三个 controller **未注册到 router/index.ts**（不挂载 = 死代码/内部类库），但 `LogService` 仍被其他模块 import 用作 app_log 写入工具。

## 死代码 / 待审视

| 项 | 状态 | 处理建议 |
|----|------|---------|
| `controller/Log/index.ts` | 未挂载 | 待评估是否下线 |
| `controller/Test/TestController.ts` | 未挂载 | 测试专用，确认是否需要 |
| `controller/common/index.ts` | 未挂载 | 公共复用，看是否沉到 utils |
| `service/LogService/index.ts` 空 | 已被 [AuthWeappService](backend/apps/crossPlatformBackend/src/service/AuthWeappService/index.ts) 引用写 app_log | 保留 |

## 中间件 7 件套

| 文件 | 用途 |
|------|------|
| [jwtMiddleware.ts](backend/apps/crossPlatformBackend/src/middleware/jwtMiddleware.ts) | 双 Token 校验（`Authorization` Bearer + `Blade-Auth` JWT） |
| [permission/index.ts](backend/apps/crossPlatformBackend/src/middleware/permission/index.ts) | `@RequirePermission` / `@RequireRole` 装饰器执行器 |
| [errorHandler/](backend/apps/crossPlatformBackend/src/middleware/errorHandler/) | 统一错误响应 `{code,success,msg,data}` |
| [rateLimit/](backend/apps/crossPlatformBackend/src/middleware/rateLimit/) | 接口限流 |
| [seoCronAuth.ts](backend/apps/crossPlatformBackend/src/middleware/seoCronAuth.ts) | Vercel Cron 双层鉴权 |
| [userMiddleware/](backend/apps/crossPlatformBackend/src/middleware/userMiddleware/) | 用户上下文注入 |
| [loggerMiddleware.ts](backend/apps/crossPlatformBackend/src/middleware/loggerMiddleware.ts) | 请求日志 |

## 请求流转示例（取 PanCrawl 创建任务）

```
POST /api/pan-crawl/create
  → middleware/jwtMust → middleware/permission('share:manage')
  → router/pan-crawl → PanCrawlController.createTask
  → PanCrawlService.createTask
      ├→ PanCrawlTaskRepository.create（写 pan_crawl_task）
      ├→ MovieKeywordCollector.collect（豆瓣/猫眼 HTTP）
      ├→ providerRegistry.getDefault() → UapiProvider.search（uapis.cn）
      ├→ panLinkExtractor.extractPanLinks（正则提取网盘 URL）
      ├→ ShareRepository.create（写 share 表）
      └→ realtime/eventBus.publish（WS 推前端）
```

## 后续行动

- [ ] 评估 `Log` / `Test` / `common` 三个未挂载 controller 去留
- [ ] 把菜单权限弱关联（menus.permission 字符串 ↔ permissions.name）整理一遍
- [ ] 全模块测试覆盖率见 `code-review-checklist`
