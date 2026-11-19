# admin 前后端架构深度分析与解耦抽离总案

> 日期：2026-11-19 ｜ 作者：WorkBuddy（AI 资深工程师）｜ 状态：深度探索定稿，待用户拍板实施批次
> 性质：全量深挖报告（4 路并行探索：后端 14 节全景 / 前端 14 节全景 / 11 业务域逐域对照 / A~E 横切面审计 + 人工复核关键证据），**替换**同日早间的浅版《admin前后端可解耦抽离方案.md》（该文档仅点状抽查，本文档全面覆盖后其结论仍有效但归档为附件视角）
> 规模基线（实测）：后端 60,503 行 TS（31 个 service 域 / 30 个 controller 域）· admin 前端 51,707 行（含 222 个 .vue；纯 TS/TSX 51,485）· @pkg/core 19,801 行 · @zandian/contracts 仅 266 行 · 仓库 1619 commits（近 30 天 403 个，迭代极快）
> **2026-11-19 二次复核**：全部关键证据已逐条对照实际代码复核，修正两处结论性误报（Resume 拼写漂移不存在、zod 请求侧运行时校验实际生效）与一批数字漂移，详见各节标注。

---

## 一、总评：解耦的真实格局

**这不该叫「可解耦抽离探索」，而应叫「契约治理第二期规划」。** 因为解耦机制本身已经存在且运转良好：

- `@zandian/contracts`（266 行）：4 个域（share/blog/workflow/realtime）纯数据契约，双端 link 引用，frozen-lockfile 实测可行
- 防漂移安全网：`constants-enum-parity.test.ts` 机器校验（曾实抓 GOOGLE=GDrive 漂移）
- 单一真源模式已被验证两轮：C02（11-04 四组契约）→ 11-18 补迁 META_SOURCES + WS 消息结构（顺手修了 workflow WS 解包真 bug）

**问题只有一个：覆盖速度追不上业务速度。** Market 域（11 月刚交付的最大域）几乎零契约化；2026-09 之前的基建层（响应信封/分页）残留 MyBatis 时代的三份逐字拷贝；权限重建（11-18）又引入了新的双端码空间。以下按「发现层级」从架构到细节全面展开。

---

## 二、架构层发现（每层给证据）

### 2.1 【架构级·最重要】同一后端已有三个消费方，契约下沉必须三端考量

| 消费方 | 位置 | 接入 contracts | 响应信封类型 |
|---|---|---|---|
| admin 前端 | frontApps/apps/admin | ✅ link 接入 | `api/request.ts:25-43` 手写（含 MyBatis 冗余字段） |
| mini-app | mini-app/apps/admin | ❌ **完全未接入**（Taro webpack5，接 link+alias 成本高，11-18 已拍板暂缓） | `src/api/request.ts:25-38` **与 admin 逐字相同**（同 5 个冗余字段；且 `api/discount-coupon/index.ts:26-29` 还在**手工拼造** countId/maxLimit 假数据） |
| C 端分享页 | admin app 内 share-public views | 复用 admin | 同 admin |

**影响**：Market 等新域契约下沉时，只覆盖 admin 端，mini-app 消费的 share 域任何字段变更仍会漂移。11-18 的决策（mini-app 暂不接）依然成立，但意味着 **contracts 的消费方矩阵要显式写进 AGENTS §9，每次契约变更标注影响哪几个消费方**。

### 2.2 【架构级】请求层双轨：admin 自有 axios 栈 vs @pkg/core axios 栈

- admin `api/request.ts`：**有 x-renewed-token 滑动续期**（`:145-152`）、401 弹登录+自动重试一次（`:94-116` __retried401）、三个自定义 config（ignoreLogin/noToken/silent401）
- core `api/request.ts`：**无续期、401 不重试**、两个自定义 config（无 ignoreLogin），getAuthHeaders 硬编码 Basic 兜底
- 两栈各自携带一份逐字相同的 `ResponseData`/`PaginationData` 类型（见 2.4）
- admin 页面几乎全走自有栈（`api/user/index.ts:1-2` 注释明说原因），core 的请求栈实际只剩 core 内部 views（account/log/task 等模板页）在用

**结论**：core 请求栈是「模板页遗留物」，admin 栈才是真源。解耦方向不是合并两栈（风险大收益小），而是**把类型真源抽到 contracts，两栈共同引用**；core 请求栈的退役可归入「core 模板页清理」专项。

### 2.3 【架构级】双路由守卫链口径不一致

- core `router/index.ts:140,160`：无权限 → `next('/404')`
- admin `router/index.ts:26-46`：独立注册 /403 页面，守卫语义为 403
- core 注释自认「角色校验统一由各 app 层守卫处理（admin 层 403），此处只做公开路径放行」（`:93`），但 `:140/:160` 仍保留会抢跑的 404 逻辑；admin 还专门写了「移除 core 同名匿名兜底再挂自己的」补丁代码（`:39-46`）

**结论**：core 守卫的权限分支是死而未埋的逻辑。应在 core 守卫里彻底删掉 404 抢跑分支（纯删死代码），让「公开路径放行 + 交给 app 层」的注释变成事实——这是零行为变更的清理（admin 已经在打补丁对抗它了）。

### 2.4 【虚假契约·全仓最大丑闻】响应信封三份拷贝 + 前后端文档互相矛盾

证据链（本轮最硬的发现）：

1. **三份前端类型逐字相同**：admin `api/request.ts:32-43` ≡ core `api/request.ts:30-43` ≡ mini-app `api/request.ts:25-38`，均声明 MyBatis-Plus 风格 10 字段（countId/maxLimit/optimizeCountSql/orders/searchCount/pages/records/total/current/size）
1a. **假字段拼造不止 mini-app 一处（复核补充）**：@pkg/core `hooks/usePagination/index.tsx:46-53` 与 `hooks/usePagination/utils.ts`（buildPagination）也在手工拼造 `countId:''`/`maxLimit:null`/`optimizeCountSql:true`/`searchCount:true` 假数据喂类型——core 模板页分页 hook 同样依赖虚假契约，P0 清理时须一并处理
2. **后端 zod 文档同样声明 10 字段**：`controller/User/type.ts:104-117` UserListRes（注：`@responses` 挂的响应 schema 库内不运行时校验——校验只覆盖 `@body`/`request.query` 请求侧，见横切 A 节修正）
3. **但后端运行时只返回 5 字段**：`controller/User/index.ts:129-140` 手拼 `{records,total,current,size,pages}` —— **文档 schema 与运行时行为直接矛盾**
4. **冗余字段业务消费为零**：admin src + core src 词边界 grep `countId/maxLimit/optimizeCountSql/searchCount/orders` —— **零个业务消费点**（唯一命中是 core usePagination 自身的假字段拼造，见 1a）；mini-app 反而在 `api/discount-coupon/index.ts:26-29` 手工拼造假字段喂类型
5. AGENTS §8.3 定了 `{code,success,msg,data}` + `records/total/current/size` 为全局契约，AGENTS §8.4 还留着 `total/page/pageSize ↔ records/total/current/size` 的映射教条（后端早已统一 current/size 口径，该条已过时）

**结论**：这不是「类型可以抽离」，而是「虚假契约必须拆除」。抽 contracts `response.ts` 时顺带删 5 个冗余字段是**纠错**而非变更；后端 User/type.ts 的 UserListRes 改用 paginationData 工厂即自动归真。

### 2.5 【架构级】后端错误处理三轨 + 错误类定义位置失控

- `ctxBody` 手拼 602 处 vs `successResponse` 仅 13 处（`@behind/utils` 工厂基本闲置）
- `BusinessError` 类**定义在 AiQuiz 业务域文件里**（`service/AiQuiz/index.ts:339`），却被 Blog/Share/Workflow/Market/Message/PanCrawl/Cron/Report 等 **34 个文件**跨域 import（覆盖 controller/Blog、controller/Quiz、controller/Share、controller/Workflow 及 15+ service 域）——通用基础设施长在业务文件里，是反向依赖的活化石
- 错误类家族分裂：EnvValidationError(config/env.ts) / LlmFatalError+LlmContentRejectedError(Llm/llmClient.ts) / BusinessRateError(AiQuiz) ——各自 `extends Error` 无共同基类、无统一 code 语义
- ResponseCode 枚举本身设计良好（`@behind/utils/error.ts:67`），但「Service 抛 Error 只有 message、controller 逐个 try/catch 手写 40 行样板」的模式让错误码体系名存实亡

**结论**：BusinessError 迁 `@behind/utils`（或 app 内 `config/errors.ts`）+ controller catch 收敛为工具函数，是后端内部解耦的第一优先级，不涉及前端。

### 2.6 【架构级】枚举真源「三处人工同步」旧问题在 Market 域完整重演

11-04 文档总结过根因：「backend 与 frontApps 是两个隔离 workspace，无物理手段共享，只能注释喊话」。Market 域（11 月新交付）没有吸取 C02 教训，完整复刻了同一病灶：

| 契约 | 前端 | 后端 | 漂移实况 |
|---|---|---|---|
| DIRECTION key 集 | `constants/market.ts:14` 含 `pan_market`（benchmark 空串+注释明说「无基准锚、无研判」） | `MarketService.ts` DIRECTION_BENCHMARKS **无** pan_market，但 `MarketService.ts:210` 手动触发处已显式放行 `direction !== 'pan_market'`（`runFromSubscription:518` 处则仍硬拒 pan_market——**同一服务两处校验口径不一致**） | **已漂移且后端自相矛盾**（邮件模板层 `mailTemplates.ts` DIRECTION_LABEL 还缺 pan_market，邮件里会裸显 key） |
| ACTION key 集 | `:65` ACTION_META | `mailTemplates.ts:46` ACTION_LABEL | key 一致、文案两套（展示层合理）；但 `reduce`「减仓/减持」已不一致 |
| CONVICTION | `:70`（强/中/弱） | `mailTemplates.ts:47`（把握较大/一般/把握较小） | 同上 |
| SOURCE 8 源 | `:93` SOURCE_NAME_META | `MarketController.ts:25` SOURCE_META | key→name 双写，后端多 kind/capabilities/tradeDateBasis/requiresReferer/sign 字段 |
| 行情/新闻行结构 | `api/market/index.ts:13,35` 手写 interface | `schema/market/*Attributes` | 14 字段逐字镜像 |
| 订阅 DTO | `api/market/index.ts:106-126` | `controller/Market/type.ts:8-37` zod | 请求契约双写 |

### 2.7 【架构级】权限码空间重建后的新双轨（本次新增，此前无文档覆盖）

11-18 权限重建引入四级粒度（page/section/action/api），当前实测状态：

- **前端构建期收集**：Vite 插件扫 routeMeta → `permission-manifest.json`，**172 个页面码全部唯一**（`admin:admin`/`blog:blog`/…自动派生 `域:页` 冒号格式，2026-11-19 01:44 生成）
- **后端运行期挂载**：`permMust(code)` 目前仅 9 处调用（8 处在 Permission 域 controller 挂 `PERMISSION_MANAGE` 同一个码 + 1 处 PermissionCollectorService 注释说明），routeMeta 显式 `permission:` 仅 4 处（decoration:systempage-list / permission:account / permission:list / permission:role）
- **码空间未对齐**：manifest 172 码（自动派生）vs 后端在用码 1 个（permission:manage）vs 前端显式声明 4 个（decoration:systempage-list / permission:account / permission:list / permission:role）——**三级数字互相矛盾**，渐进切换策略下暂时无害，但没有机器校验守「manifest 码 ⊆ 权限表」这条不变量，未来切换 permMust 时必炸
- 后端 PermissionCollectorService 扫 router.stack 收集 permCode 的机制与前端 Vite 插件是两套独立收集器（架构上是合理分工：构建期 vs 运行期），但**缺一张对账清单**

**结论**：权限码的「码值本身」适合进 contracts（`PERMISSION` 常量 + 四级 type 枚举）；两套收集器保留；新增一条 parity 测试守「前端 manifest 码集与后端权限表码集」对账。

### 2.8 【架构级·正面确认】明确不该解耦的（两轮探索一致结论）

| 逻辑 | 不动理由 |
|---|---|
| 日期格式化双口径 | 前端 UTC+8 展示（core date.ts）vs 后端库内墙钟（AGENTS §8.1 时区条款固化）。实测 admin 38 文件 96 处 formatDate 中绝大多数已走 core；页面私有实现 4 处（holidayUtils 封装 core、weatherApi 仅保留中文格式化包装、time-calculator timeMath 用 dayjs 直排、taskDisplay 封装 core——**复核修正：其中 2 处实际已 import core**，真正独立的仅 timeMath 的 formatDateTime，均为页面私有语义可接受）；强行统一会引入时区事故 |
| 权限判定机制 | 后端 permMust 强制鉴权 vs 前端 hasPermission UI 显隐，职责不同；仅码值共享 |
| 菜单/路由生成 | 前端 auto.ts 文件约定路由 vs 后端 Navigation 数据接口，非同一逻辑 |
| 校验正则 | 后端无格式校验（只做非空/唯一/bcrypt），无双写实锤 |
| core 模板页（account/log/task/test/user-info-settings） | admin 零消费的遗留物，属「core 减脂」专项而非解耦 |

---

## 三、业务域逐域对照结论（11 域全覆盖）

| 域 | 契约现状 | 关键实锤 | 评级 |
|---|---|---|---|
| **Market** | 行结构/订阅 DTO/枚举全双写 | pan_market 漂移；SOURCE_META 后端多 capabilities；`api/market/index.ts` 460 行单文件手写全部类型 | 🔴 最重灾区 |
| **User/Auth** | userInfo 缩窄版 | 前端 `LoginResponse.userInfo` 手写 3 字段（api/user/index.ts:14-21 注释自认对齐后端），后端 `LoginResult` 实有 4 字段（token/userInfo/roles/needChangePassword，UserService/index.ts:22-32）；**`needChangePassword` 与 `roles` 双重断链**：① controller 原样透传 service 结果但前端类型未声明；② `UserLoginRes` zod 文档同样漏了这两字段（type.ts:118-132 只写 token+userInfo）——文档与运行时再度脱节。前端全库 grep `needChangePassword` 零消费 → md5 老密码用户登录后无人引导改密，bcrypt 升级机制空转 | 🔴 |
| **Permission** | 码空间三数字矛盾 | 172 manifest 码 / 后端 1 码 / 前端显式 4 码；无对账机制（见 2.7） | 🟡 |
| **Resume** | 投递状态三处双写（**数字枚举，无拼写分裂——前轮误报已修正**） | 前端 `packages/resume/src/types/resume.ts` 手写 Resume 主实体契约（注释自认「与后端 resume 表契约对齐」）；DeliverController 投递状态为**数字枚举 0-4**（`DELIVERING/VIEWED/INTERVIEW/REJECTED/OFFER`，`DeliverController.ts:21`），后端 `DELIVER_STATUS_LABELS` + zod literal + 前端 `deliver/index.tsx` STATUS_OPTIONS 三处双写同一组 0-4 映射（文案「投递中/已查看/约面/已拒/offer」一致），拼写分裂不存在 | 🟡（双写是实，降级） |
| **Pan-crawl** | WS key 硬编码 | `store/pan-crawl.ts:132-135` 手拼 `pan-crawl:task:${id}:progress|status|resource|finished` 字符串（4 处），**无视后端已导出的 createPanCrawlEventKey + contracts WS_EVENT**（contracts/realtime.ts:14-38 白名单正则现成）；新增 phase 时前端无感知 | 🟡 |
| **Message** | 类型清单漂移 | 前端 MESSAGE_TYPE_LABELS（api/message/index.ts:13-20，5 key 含已下线 passcode-recovery 供历史回执）vs 后端 UserMessage schema type 列注释（`schema/user/UserMessage.ts:31` 只列 3 个）+ service 手写 type——**注释口径已落后**（workflow/file-tree-refresh 等运行中类型未进注释）；UserMessageItem 10 字段前端逐字段镜像 | 🟡 |
| **Blog** | 派生函数双写 | BLOG_CATEGORIES 已 contracts 化，但 `blogCategoryName` 前后端逐字各写一份（前端 constants/blog.ts:13 / 后端 config/blogEnums.ts:16，实现完全相同 `BLOG_CATEGORIES.find(...)?.name ?? ''`），isBlogCategory 守卫仅后端有 | 🟢→🟡 |
| **Workflow** | 已收敛（11-18 刚做完） | RUN_STATUS/STEP_STATUS/WS 消息结构已 contracts，解包 bug 已修；模板邮件 ConfigField 与 cron 的 TS2308 歧义靠 api/index.ts 显式消歧（模式可复制） | 🟢 |
| **Share** | 大部收敛（C02+META_SOURCES） | 残余：ShareDetailModal 仍硬编码状态文案（'已上架' 等）；WS 订阅 `share:` 前缀走 taskEventKey 已契约化 | 🟢→🟡 |
| **Quiz/AiQuiz** | 单向消费无对照 | 前端 api/aiQuiz.ts 手写类型，后端 AiQuiz 域有独立 zod； BusinessError 老家（见 2.5） | 🟡 |
| **PlayHistory** | 裸 request 风格 | api/playHistory.ts 4 处裸 request（无 reqResolve/reqToast，`:31` 注释申报 C03-a 例外：心跳高频上报防 toast 刷屏），C03 统一化时已申报豁免 | 🟡（有申报，轻微） |

**跨域横切发现（复核修正）**：状态词汇在**跨域**层面不统一——PanCrawl 用 `canceled`（单 L）、Workflow 用 `cancelled`（双 L）；share 用 status online/offline，workflow 用 status succeeded/failed，market 用 watched 布尔。各域**内部**双端是一致的（Resume 前轮误报「域内分裂」已修正：其投递状态是 0-4 数字枚举且双端一致）。不建议强行跨域全局统一，但 PanCrawl 与 Workflow 同属「任务取消」语义，拼写分裂容易在新代码里选错边，建议 P3 顺手在 contracts 留 `canceled`（PanCrawl 口径，DB 已存值）作为任务态词汇基准并注释说明与 workflow `cancelled` 的并存现状。

---

## 四、横切面审计（A~E）

### A. 类型系统健康度
- 后端 controller 层 any 密度 top3：MarketController(30)/CronController(25)/WorkflowController(24)——恰好是三个最新最大的域，zod 工厂推广没跟上业务增速；全库宽口径 any 计 1287 处（词边界口径 1072 处）
- **【前轮误报修正】zod 请求侧运行时校验实际生效**：`koa-swagger-decorator` 构造器硬编码 `validateRequest = true`（swagger-router.js:21），`@body(schema)`（全库 81 处）与 `request: { query: zodSchema }`（40 处）的 zod schema 都会在 validationMid 里 `.parse()` 并装配 `ctx.parsed`——**请求校验是活的**；「zod 仅文档」只对 **`@responses(...)` 响应侧**成立（库源码里 validateResponse 被注释禁用，且 261 行 contracts 里也只管请求/枚举不管响应）。前轮「.parse 仅 2 处」的 grep 只搜了业务代码、漏了装饰器库内执行点。真正的校验缺口是：Market/Workflow 等 controller 只挂 `@body` 未传 `request.query`（0 处 request 字段），其 GET 分页参数未经 zod 而走手写 normalizePage
- 前端 api 层整体克制，但 4 种返回类型风格并存：`reqResolve` ResponseChain（157 处主流）/ 裸 request 泛型（playHistory/user 等旧文件）/ Promise<ResponseData> 直返（1 处）/ ResponseBody 别名（2 处）
- 静默开关三种命名：admin 栈 `ignoreLogin`+`noToken`+`silent401` vs core 栈 `noToken`+`silent401` vs mini-app 同 core——同名 `noToken` 两栈行为不一致（admin 栈 noToken 时还会补 Basic 头逻辑不同）

### B. 错误处理一致性
- 前端 77 个 view tsx 文件自带 try/catch（另有 7 个 .ts 工具文件；C03 目标态是归零到 api 层）；api 层仅 2 处 catch
- 后端 40 行 controller try/catch 样板 ×30 个 controller；BusinessError 跨域 import 34 文件见 2.5
- 错误码契约：ResponseCode 枚举齐全（`@behind/utils/error.ts:67`）但**前端类型里没有对应联合类型**（admin/core 两端 request.ts 均为 `code: number` 裸类型），前端无法按码分支（如 409 冲突特殊提示）

### C. 日期处理（结论：维持双口径，仅补一处漏网）
- admin 38 个文件 96 处 formatDate 消费：绝大多数走 core UTC+8 口径 ✓；少量页面私有实现（可接受）；MessageBell 已确认走 @pkg/core ✓、weatherApi 已 import core 仅本地保留 formatDateChinese 中文格式化包装（可接受）
- 后端 @behind/common datetime 本地墙钟口径 ✓（与 DB 口径配套）
- 唯一风险点：新页面若直接用 `toLocaleString`（AGENTS §8.1 已禁）——grep 仅有 4 处数字千分位用途（ColorPicker/market quotes/market settings×2，`toLocaleString('zh-CN')` 用于金额/Token 千分位展示，非日期），无日期时区违规

### D. 分页体系三轨现状（治理文档后续追踪）
- 后端：paginationData 工厂 11 处已替换（11-19 治理 A 阶段）✓；但 User/type.ts 等更早的手写（含 10 字段假契约）未纳入该批——**治理有漏网**；`normalizePage` 小工具**全库重复定义 9 份**（MarketController/MarketGoldController/DeliverController/Resume index/WorkflowController/WorkflowTemplateController/MessageService/ShareReportService 8 处 `normalizePage` + Blog `normalizePageSize`，默认 max 各不相同 100/200/500/MAX_SAFE_INTEGER），与 @behind/common 的 `normalizePositiveInt`（backend/packages/shared，含同款 max 参数）完全同功能
- page/pageSize 旧口径残留精确化：ShareMetaAdminController.ts:145,180 两处裸 `ctx.query.page`；User/index.ts:125 与 SharePublicController（3 处 `q.current || q.page`）为兼容性兜底读取——旧口径主入口已收敛，残留 5 处（2 处主用 + 3 处兜底）
- AGENTS §17.4 教 normalizePage 手写示例（:466-473，**复核确认仍在**）；AGENTS §8.4 的 `total/page/pageSize ↔ records/total/current/size` 映射条目已过时（:266-268，后端已全统一 current/size），**规范文档需要删除该条**
- 前端：@pkg/core useSearchTable 统一传 current/size ✓；PaginationData 冗余字段业务零消费（实锤见 2.4，注意 core usePagination 假字段拼造例外）；RequestPagination<T> 定义两份（admin/core 同构）

### E. 配置与硬编码
- 前端 tools 域实际仅 1 处调后端（currency-converter fetch `/api/tool/exchange-rates`，后端 Tool/index.ts 有对应路由）——tools 域定位「本地计算」，这是例外而非破绽，但 fetch 裸调未走 request 栈（无 token/无错误统一处理），建议归入 api/tool.ts
- 后端外部 HTTP 客户端三套并存（精确分布）：`httpClient`（6 个 MetaProvider 文件用）/ `httpFetch`（PanCrawl 域 search providers 10 文件）/ 裸 fetch 24 文件（其中 marketParsers 10 个属 Market 域内部一致用法、seo/engines 5 个、其余 9 个散落 AuthGithub/AlertService/llmClient/GoldService/QuarkPlayService 等）——TMDB/GoogleBooks/bgm.tv 走 CF Workers 反代 + HMAC 模式统一 ✓；散乱程度可接受但三套工具函数并存是收敛候选
- 双端 env 变量清单无同名冲突；前端无硬编码后端地址绕过 proxy（VITE_APP_BASE_API 机制健康）

---

## 五、解耦总案（分五批，按风险/收益排序）

> 原则：全部沿用已验证两次的 contracts 单一真源模式 + parity 测试安全网；不新建包、不引 codegen、不动双收集器架构。

### 批次 P0：拆除虚假契约（收益最大、风险可控）
1. contracts 新增 `response.ts`：`ResponseData`/`PaginationData<R>`（**5 字段净版**：records/total/current/size/pages 可选）+ `RequestPagination<T>`
2. admin/core/mini-app 三份 request.ts 改 re-export（mini-app 仅删类型改 re-export，不接 link——直接从各自 node_modules 里复制一份净版过渡，或维持本地定义但删冗余字段）
3. admin 全库删 5 冗余字段（业务零消费实锤）；mini-app `discount-coupon` 假字段拼造同步清理；**@pkg/core `usePagination`（index.tsx:46-53 + utils.ts buildPagination）假字段拼造一并清理（复核新增：漏改会编译错）**
4. 后端 User/type.ts UserListRes 改 paginationData 工厂（自动消除文档-行为矛盾）
5. AGENTS §8.4 删除过时的 page/pageSize 映射条目；§17.4 的 normalizePage 示例改为引用 @behind/common.normalizePositiveInt
- 验证：两端 typecheck + admin 页面冒烟 + parity 测试扩展「信封字段集断言」

### 批次 P1：Market 域契约化（业务最重、漂移已发生）
1. contracts 新增 `market.ts`：
   - 枚举字面值集：`MARKET_DIRECTIONS`（**含 pan_market**——需用户确认后端是否补空基准；同时统一 `MarketService.ts:210` 放行/`:518` 硬拒的校验矛盾）、`OUTLOOK_ACTIONS`、`CONVICTIONS`、`MARKET_SOURCE_KEYS`（8 源）
   - 行结构：`MarketQuoteRow`/`MarketNewsRow`（时间字段 string）；订阅 DTO 三件套
2. 后端 schema/Attributes 改 extends 共享类型；controller zod 从常量派生；前端 api/market/index.ts 类型改 import；mailTemplates 的 DIRECTION_LABEL 补 pan_market（邮件方向裸显 key 问题）
3. 展示文案（减仓/减持、强/把握较大）留各端——既有纪律
- 验证：parity 测试加 market 断言 + 市场域 10 页冒烟 + 行情 workflow 手动触发一次

### 批次 P2：认证与权限契约（含断链修复）
1. contracts 新增 `auth.ts`：`LoginResult` 完整结构（token/userInfo/roles/needChangePassword 四字段）+ `UserInfo` 权威版 + ResponseCode 联合类型导出；**同步补 UserLoginRes zod 文档缺漏的 roles/needChangePassword（复核新增：文档 schema 与运行时第 4 处脱节）**
2. **修复 needChangePassword 断链**：前端 authFlow 登录成功后按该标志弹强制改密（后端机制已备、controller 已透传、前端全库零消费——这是一个真实的功能缺口而非纯类型工作）
3. contracts 新增 `permission.ts`：码值常量（permission:manage 等显式码）+ 四级 type 枚举；parity 测试加「manifest 码 ⊆ 后端权限表码」对账断言
- 验证：md5 老密码账号登录实测改密引导链路；权限页 CRUD 冒烟

### 批次 P3：Message/Resume/Pan-crawl 残余收敛
1. `message.ts`：UserMessageItem 结构（10 字段，前端已逐字段镜像）+ MESSAGE_TYPE_KEYS（link-check/tmdb-enrich/file-tree-refresh/workflow/passcode-recovery）；修 key 集漂移
2. `resume.ts`：Resume 主实体 + `DELIVER_STATUS` 数字枚举（0-4）+ 状态标签真源（后端 DELIVER_STATUS_LABELS / 前端 STATUS_OPTIONS / zod literal 三处双写收敛为一）
3. pan-crawl 前端订阅改用 contracts 的 WS_EVENT + buildEventKey 派生（删手拼字符串，`store/pan-crawl.ts:132-135` 四处）
- 验证：消息盒子/简历管理/爬虫任务页冒烟 + parity 扩展

### 批次 P4：后端内部解耦（不涉前端，可并行）
1. BusinessError 从 AiQuiz 迁 @behind/utils/error.ts（补 code 必填 + 统一基类），34 个跨域 import 文件改路径
2. controller catch 样板收敛：提供 `withController(handler, failMsg)` 工具，新 controller 强制用；存量 602 处 ctxBody 逐步迁移（不强推一次清零）
3. LlmFatalError/BusinessRateError/EnvValidationError 收编到统一错误家族
4. 9 处 normalizePage/normalizePageSize 重复定义 → 统一收敛 @behind/common normalizePositiveInt（治理文档 C7 遗留同类）
5. （复核新增）workflowEnums.ts NODE_TYPES 注释写「16 个」实际 69 元素（66 去重，linkCheckList/linkCheckProbe/linkCheckSummary 三项重复登记）——注释与数组双重失真，P4 顺手修正重复项与注释
- 验证：后端 typecheck + 单测基线不回退

### 批次 P5：core 减脂与请求栈归一（低优先级、可延后）
1. core 模板页（account/log/task/test/user-info-settings）评估退役——admin 零消费
2. core 请求栈退役路径：先抽 ResponseChain/reqResolve/reqToast 到 @pkg/utils（admin 已在用），core 内部消费方迁移后删 core/api/request.ts
3. MainLayout(978 行) vs core BasicLayout：admin 版保留（B+C 混合布局需求不同），core 版随模板页退役
4. realtimeClient 下沉 core 评估：admin 专属但无 app 耦合（token 键/WS 地址已参数化），可下沉；非必须

---

## 六、防漂移安全网扩展（贯穿各批次）

现有 parity 测试覆盖：SHARE_STATUS/LINK_STATUS/SHARE_PLATFORMS/META_SOURCES/REPORT_*。各批次落地时同步扩展：

| 断言 | 守什么 |
|---|---|
| 信封字段集（P0） | PaginationData 键集 = 5 净字段，防冗余字段回潮 |
| market 枚举键集（P1） | DIRECTION/ACTION/CONVICTION/SOURCE 双端引用同一真源 |
| manifest ⊆ 权限表（P2） | 前端 172 页面码与后端权限码空间对账（渐进切换期的关键不变量） |
| message/resume 键集（P3） | 消息类型 key 集、投递状态 0-4 数字枚举双端一致 |
| AGENTS 修订 | §8.4 删过时映射；§17.4 改引用；§9 补 contracts 消费方矩阵（含 mini-app 未接入标注） |

---

## 七、风险登记

| 风险 | 等级 | 缓解 |
|---|---|---|
| P0 删冗余字段被外部消费（open-it/未来第三方） | 低 | 业务 grep 零消费；contracts 为内部私有包 |
| P0 漏改 core usePagination 编译错 | 中 | usePagination 假字段拼造已列入 P0 第 3 步强制联动 |
| P1 Market zod 从常量派生改动行为 | 中 | 字面值逐字迁移零变更；workflow 手动触发回归 |
| P2 权限对账断言初始红 | 中 | 172 manifest 码 vs 权限表存量差距大，断言先以「报告模式」跑一周再转强制 |
| P4 错误类迁移动 34 文件 import | 低 | 纯路径变更 + typecheck 兜底 |
| mini-app 三份信封同步 | 低 | 11-18 已拍板不接 link；本轮仅删本地冗余字段定义 |

---

## 八、与既有治理文档的关系

| 文档 | 关系 |
|---|---|
| `.docs/11-04/前后端契约治理与薄弱点修复方案.md` | 前身（C02 批次已实施），本总案是其「第二期」 |
| `.docs/11-18/META_SOURCES下沉契约方案.md` / `WS协议消息类型收敛…` | 已实施的单点契约批，本总案沿用其模式与 re-export 兼容策略 |
| `.docs/11-19/后端基础逻辑复用治理需求文档.md` | 后端内部治理（SQL/分页/Repository），本总案 P4 批次与其 C7 遗留衔接 |
| `.docs/11-18/权限体系重建需求文档.md` | 权限重建的码空间对账缺由本总案 P2 批次补齐 |
| 同日早间《admin前后端可解耦抽离方案.md》 | 被本文档全面取代（其 S1~S4 并入本文档 P0~P4，结论一致但证据链升级） |

---

## 九、待用户拍板的决策点

1. **批次顺序**：P0→P5 串行还是 P0/P1 并行？（建议：P0 先行——它是纯纠错；P1 随后）
2. **pan_market 基准缺失**：后端要不要补 benchmark？（前端 benchmarkName 为空字符串且注释明说「无基准锚、无研判」，业务上「全市场 ETF 无基准锚」可能是合理设计，需业务确认——若是，后端 DIRECTION_BENCHMARKS 加 `pan_market: ''` 显式空值即可消除漂移；**复核新增**：`MarketService.ts:210` 与 `:518` 两处方向校验口径不一致（前者放行 pan_market、后者硬拒），无论拍板结果如何都应统一这两处）
3. **任务取消态拼写基准**：canceled（PanCrawl 口径）还是 cancelled（Workflow 口径）？（**前轮误报修正**：不存在 Resume 域内分裂；真实分裂是 PanCrawl vs Workflow **跨域**并存。建议 contracts 任务态词汇以 `canceled` 为基准并注释说明 workflow `cancelled` 为历史并存——workflow DB 已存 cancelled 值不宜动；若嫌两套并存别扭也可保持现状仅记录）
4. **needChangePassword 断链**：按 P2 修复（是真实功能缺口，复核确认：后端 login 实返该标志但前端全库零消费、authFlow 无处理逻辑），还是记 TODO 留专项？
5. **P5 core 减脂**是否纳入本轮？（模板页退役涉及 @pkg/core 对外契约，建议单独评估；**复核补充**：core usePagination 假字段拼造与 P0 联动，若 P0 只删类型不修 usePagination 会留编译错，P0 必须带上这个 hook 的清理）
