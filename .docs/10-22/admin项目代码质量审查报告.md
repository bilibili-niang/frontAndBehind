# admin 项目代码质量审查报告

> 日期：2026-10-22 ｜ 作者：ZCode ｜ 状态：已批准（审查结论，待用户决定是否按建议整改）
> 审查范围：`frontApps/apps/admin/src`（352 个 .ts/.tsx/.vue 文件，重点 views/ 下 19 个模块）
> 审查方式：三路并行静态审查（工具函数重复 / 页面间复制粘贴 / 规范违反）+ 人工抽查核实

## 整改进度（随修复滚动更新）

| 步骤 | 状态 | 说明 |
|---|---|---|
| 1. useBatchConfirm 收敛 | ✅ 已完成（2026-10-22） | 新建 `composables/useConfirmAction.tsx`（useConfirmAction + assertBatchLimit）；share/list 6 个确认弹窗、7 处 500 守卫全部收敛；`let modal` 从 8 处降至 2 处（详情/Excel 导入弹窗为异构，保留）。全仓扫描：其余 `let modal` 均为异构宿主弹窗，ShareResourceActions 用单例 confirmAction helper 非克隆，无同类问题。注：详情弹窗与 Excel 导入弹窗宽度此前经 SHARE_MODAL_WIDTH.CONFIRM(420)，收敛后确认弹窗走 useModal 底层默认宽度，行为差异仅弹窗宽度 |
| 2. 格式化三件套统一 | ✅ 已完成（2026-10-22） | ①文件大小：4 份 formatSize/formatBytes 全部收敛到 `@pkg/utils formatFileSize`（share/detail、ShareDetailModal 保留「大小未知」一行守卫；base64-file-converter、image-compressor、pdf-signature-checker 直接替换）。②剪贴板：`@pkg/utils` 重写——新增 `writeClipboard`（静默 boolean，Clipboard API+execCommand 降级）、`copyText` 改造为写+按结果 toast、顺带修复 `useCopy` 返回值恒 undefined 的隐性 bug；tools 本地 `clipboard.ts` 变 re-export 壳（60+ 调用点零改动）；6 处内联（ShareDetailModal/share detail/share work/blog detail×2/share-public/OffsetTab）全部替换；删除 `composables/useCopy.ts` 转发层，share/list 改用 copyText（复制链接/提取码现带 toast 反馈）。③时间：pan-crawl taskDisplay、MessageBell、holiday、history、weatherApi formatHourlyTime、JobDetail/ShareDetailModal formatTime、9 处表格内联 `toLocaleString` 单元格（cron×2/shareHealth×2/items/review×2/share-list/quark-play）全部收敛到 `@pkg/core formatDate`。全仓扫描：剩余 padStart 为时长/倒计时/十六进制等非日期语义，html-wysiwyg 的 execCommand 为富文本命令，均豁免。注：时间单元格展示格式从 `toLocaleString()`（含秒、本地化）统一为 `YYYY-MM-DD HH:mm:ss` |
| 3. useRowSelection + BatchBar 收敛 | ✅ 已完成（2026-10-22） | 新建 `composables/useRowSelection.ts` + `views/admin/share/components/BatchSelection/`（tsx+scss，样式以资源列表版为准：主色底/可换行/移动端按钮均分，items/review 视觉升级对齐）；share 四页（list/items/report/review）多选状态与工具条全部切换；items 页刮削守卫顺带换 `assertBatchLimit`；4 处镜像 scss 块删除。全仓扫描：其余页面无同构多选条 |
| 4. 拆千行文件 | ✅ 已完成（2026-10-22） | `views/admin/share/list/index.tsx` 经步骤 1 收敛后已降至 966 行（<1000 达标）；`api/share/index.ts`（1255 行）拆为 6 文件：`types.ts`（831，全模块类型集中）+ `public.ts`/`admin.ts`/`jobs.ts`/`report.ts`/`itemManage.ts`（74~220 行/域），`index.ts` 仅 re-export，28 个调用方 import 路径零改动；拆分前后 121 个导出名逐一比对无缺失无多余，跨域引用扫描干净 |
| 5. 杂项收敛 | ✅ 已完成（2026-10-22） | ①shareHealth WS 回执：**判定保留现状**——补 fid 是「Modal 内触发、静默后台、只听 finished 单事件」语义，与 useShareAsyncJob 的 loading+progress 模式不同构，强套会改变交互。②下载样板：新建 `views/tools/utils/download.ts`（downloadBlob/downloadText/downloadDataUrl），六个工具页 anchor 样板全部替换（csv-tools 调用点同步换参序）；与 @pkg/core downloadFile（远程 URL 场景）分工不同构。③useLoginGuard：App.tsx 已有 login-required→authFlow 桥接，LandingHeader 切到 `@pkg/core` 版，删除本地 `composables/useLoginGuard.ts`；顺带清掉 App.tsx 两处无效果的 useLoginGuard() 调用（该 hook 不注册监听）。全仓扫描：anchor 样板仅剩 download.ts 本体 |
| 6. car3d SCSS 变量化 | ✅ 已完成（2026-10-22） | 判定：car3d 是常暗玻璃拟态舞台，白透明层叠加 3D 画布、不随主题翻转，映射 --ice-color-*（明暗会翻转）反而破坏视觉。按 --doodle-* 风格化体系先例建模块级 token：新建 `components/car3d/ui/tokens.scss`（--car3d-white-{02~85}/--car3d-ink-{60~95}/--car3d-amber-*，含注释），10 个 scss（含 ThreeCanvas）160 处字面量全部替换为 token，值逐字节不变（零视觉风险），视图入口 import tokens 单次声明 |
| 7. 低严重度清理 | ✅ 部分完成（2026-10-22） | ①console 残留：6 处调试性 console.warn/info 全删（VideoPlayModal 诊断×3、LottieScene、QuarkSaveModal、store/auth），剩余 console.error 均为错误路径日志（豁免）。②h()：8 处全清——MainLayout 5 处转 `<Component />` JSX、decoration/list 3 处转组件（loading/error 的行内样式一并收敛到新 `decoration-async-hint` 类）。③行内样式：6 处静态项收敛到 scss 类（TmdbManualMatchModal×3、test/lottie×2、ShareResourceActions、MessageBell 状态色改修饰类），剩余 18 处均为运行时数据绑定（进度 %、色板数据色、CSS 变量注入、Lottie 宽高 props），属正当动态场景（豁免）。④emoji：views/test 后台测试页 3 个菜单 emoji + logo 已清；**其余 ~25 处判定暂缓**——集中在 C 端内容表达（blog 👍 点赞/★ 收藏、评分 ⭐、结果标记 ✅❌），替换需逐处选定 Icon 方案与语义映射，属视觉设计决策（C 端体验优先原则下 👍 类 emoji 是常见设计），待用户拍板后专项处理 |
| 8. 浏览器自测 | ✅ 已完成（2026-10-22） | 本地 dev（前端 3300 + 后端 3279）逐页实测：**通过**——share/list（列表 36174 条、发布时间列统一格式、勾选→BatchSelection「已选 1 条」、批量删除确认弹窗开/关、详情弹窗完整渲染含统一时间格式与 9.0 评分）、items/report/review（review 初测报 `ref is not defined`——删 import 误删泛型调用 `ref<T>()`，已修复复测通过）、shareHealth、history（继续观看/时长格式化）、tools（csv-tools、time-calculator、image-compressor）、car3d（token 化后整套 3D 展示正常）、weather、holiday（倒计时数字正常）、blog。**过程中发现并修复一个自引入回归**：OffsetTab 剪贴板收敛时残留失衡括号，导致 vite esbuild 依赖扫描整体失败 → 全应用静默空白（无报错的模块挂起），修复后恢复正常；排查中曾误判为 ShareDetailModal/api 拆分问题，二分确认均无问题（当时的失败全是坏依赖扫描状态所致）。注：复制类 toast 在 IAB 自动化环境因剪贴板权限无法端到端验证，代码路径静态核对无误 |

## 背景/目的

对 admin 前端项目做一次以「重复造轮子」为重点的代码质量审查：盘点业务代码与 `@pkg/utils`/`@pkg/core`/`@pkg/ui` 已有能力重叠的部分、页面间镜像同构的复制粘贴代码，以及违反 AGENTS.md §7 强约束的项，给出可收敛的整改优先级。

## 结论（先说结论）

**架构纪律整体执行良好，不存在系统性的重复造轮子**：

- ✅ 全部 CRUD 管理页规范使用 `useSearchTable`/`useTableAction`/`useCrud`（cron/items/report/review/tag/blog/manage/workflow 三页/shareHealth 双表），未发现应抽未抽的手写分页表格样板
- ✅ `reqResolve` 响应链被良好采用（约 155 处引用），无绕行手写状态判定
- ✅ 直接 `import 'ant-design-vue'` 为 **0 处**（全部走 `@pkg/ui`）
- ✅ `console.log` 调试残留 **0 处**；`successMsg: ''` 反模式 **0 处**；.vue 行内样式 0 处
- ✅ share 域异步批量任务已收敛到 `composables/useShareAsyncJob.ts`（AGENTS.md §17.2 模式落地良好，且 review/items 页已复用）

重复问题集中在**四类具体热点**，均为局部收敛即可解决，无需架构级改动。估算总可收敛 **600~750 行**。

| 优先级 | 问题 | 位置 | 估算收益 |
|---|---|---|---|
| 高 | 确认弹窗样板 8 处逐字重复 | share/list/index.tsx | ~250-300 行 |
| 高 | 格式化函数各写一份（库里有现成） | 全局散布 | ~100 行 + 消不一致 |
| 高 | 剪贴板复制 7+ 处内联重写（行为不一致） | share/blog/tools 各页 | ~90 行 + 消隐患 |
| 高 | 两个超千行文件未拆（违 §6.5） | api/share、share/list | 结构性 |
| 中 | 多选批量条 4 页镜像（含 scss） | share 四个管理页 | ~150 行 |
| 中 | WS 进度订阅 3 套实现未复用 hook | shareHealth、workflow | ~60-80 行 |
| 中 | 下载文件样板 6 处 | tools 六个工具页 | ~40 行 |
| 中 | car3d SCSS 硬编码颜色 ~140 处 | components/car3d | 主题一致性 |
| 低 | 行内样式 24 处 / h() 8 处 / emoji 图标 ~30 处 / console.warn 6 处 | 散布 | 规范性 |

## 一、高严重度发现

### 1.1 share/list 页确认弹窗样板 8 处逐字重复（最大单点）

`views/admin/share/list/index.tsx`（1101 行）中以下 8 处各写一遍 45~50 行的 `let modal = null; useModal({title/content/actions})` 确认弹窗，结构完全同构，仅标题文案与调用的 API 不同：

- L128 `handleHardDelete`（硬删单条）
- L178（另一单条操作弹窗）
- L321 `handleBatchDelete`
- L373 `handleBatchHardDelete`
- L426 `handleBatchRestore`
- L479 `handleBatchSetStatus`
- L541 `handleBatchTmdbEnrich`
- L611（Excel 导入确认）

另「500 条上限 + message.warning」守卫重复 **7 次**（L270、304、316、368、421、473、580），仅动词不同。

**该文件约 1/4 是可收敛样板，且此模式正被 share/items、share/review 页继续照抄**（扩散风险）。

**建议**：抽 `useBatchConfirm({ title, renderContent, action })` + `assertBatchLimit(ids, max, verb)` 两个小工具，8 处调用点各缩至 ~10 行配置。

### 1.2 格式化函数各写一份，库里有现成的没用

**文件大小格式化 —— `@pkg/utils` 已有 `formatFileSize`，业务 4 份独立实现：**

| 实现 | 位置 |
|---|---|
| `formatBytes`（完整 units + log1024） | `views/share/detail/utils.ts:45-55` |
| `formatSize`（if 链版） | `views/admin/share/list/components/ShareDetailModal/index.tsx:48-51` |
| `formatSize`（KB/MB 两档） | `views/tools/base64-file-converter/index.tsx:24-27` |
| `formatSize`（与上一份完全同体） | `views/tools/image-compressor/index.tsx:25-28` |

另 `views/tools/pdf-signature-checker/index.tsx:92` 有内联 `${(size/1024).toFixed(1)} KB`。

**时间格式化 —— `@pkg/core` 已有 `formatDate`/`pad`/`fromISOToDateTime`，业务大量手写：**

- `views/admin/share/pan-crawl/taskDisplay.ts:3-7`：手写 `pad2` + `formatDateTime`
- `components/MessageBell/index.tsx:28-35`：手写 `pad` + 年月日时分（与 core 同体）
- `views/holiday/index.tsx:100-103`：手写 `formatDate` 拼 `YYYY-MM-DD`
- `views/history/index.tsx:28-42`：手写 `formatTime`/时长/日期差
- `utils/weatherApi.ts:215-242`：`formatDateChinese` + padStart 拼接
- **9 处**表格列内联逐字重复 `text ? new Date(text).toLocaleString() : '-'`：`admin/cron/index.tsx:198,204`、`admin/share/items/index.tsx:389`、`admin/share/list/index.tsx:1049`、`admin/share/review/index.tsx:140,146`、`admin/shareHealth/index.tsx:279,366`、`setting/quark-play/index.tsx:77`

**`formatTime` 同名同体两份**：`admin/cron/components/JobDetail/index.tsx:18` 与 `ShareDetailModal/index.tsx:39`（仅 fallback `'-'` vs `''` 之差）。

**建议**：统一 re-export 到 `formatFileSize`/`formatDate`，9 处内联 `toLocaleString` 收敛为一个共享 `<TimeCell>`/`formatDateTime` 工具。

### 1.3 剪贴板复制 7+ 处内联重写（正确性隐患，非仅重复）

`@pkg/utils` 已有 `copyText`/`useCopy`，但以下位置各自内联实现（部分带 execCommand 降级、部分不带，**非 HTTPS 环境行为不一致**）：

- `views/admin/share/list/components/ShareDetailModal/index.tsx:104-118`（clipboard + execCommand + input 三重兜底，最重的一套）
- `views/share/work/index.tsx:396-413`（clipboard + execCommand + 2s 反馈）
- `views/share/detail/index.tsx:139-141`（自定义 copyText 返回 boolean）
- `views/blog/detail/index.tsx:146、228`（复制链接，裸 writeText）
- `views/share-public/index.vue:131`（裸 writeText）
- `views/tools/utils/clipboard.ts`（又一套完整版 `copyText` + `copyTextWithToast`，带 execCommand 降级，与 @pkg/utils 版功能重叠）
- `views/tools/time-calculator/components/OffsetTab/index.tsx:77-90`

**建议**：把 tools 版的 execCommand 降级逻辑上移进 `@pkg/utils` 的 `copyText`，全仓统一 import；删除所有内联实现（估 ~90 行）。

### 1.4 两个超千行文件未拆（违反 §6.5「单文件 > 1000 行需抽离」）

| 文件 | 行数 | 拆分建议 |
|---|---|---|
| `api/share/index.ts` | 1255 | 按 C 端公开接口 / 后台管理接口 / 条目 items / 上报举报等子域拆成多文件，`index.ts` 聚合导出 |
| `views/admin/share/list/index.tsx` | 1101 | 先做 1.1 的弹窗收敛（即可降到 ~850），再把四个异步任务配置块抽 `components/` |

## 二、中严重度发现

### 2.1 多选批量条 + 多选状态 4 页镜像

share 管理四页重复同一套「`selectedRowKeys` ref + `clearSelection` + `rowSelection{selectedRowKeys, onChange: keys.map(String)}` + toolbar『已选 N 条/取消选择』徽章」：

- `views/admin/share/list/index.tsx` L284-299、L635-707
- `views/admin/share/items/index.tsx` L227-232 附近
- `views/admin/share/report/index.tsx` L147-150 附近
- `views/admin/share/review/index.tsx` L130-145 附近

对应 scss 批量条样式 3 处镜像（`share/list/index.scss:44-74`、`share/report/index.scss:14-46`——注释自认「与 admin-share-batch-bar 同构」、`share/items/index.scss:161-171`，连 768px 移动端换行规则都相同）。

**建议**：抽 `useRowSelection()` hook + `BatchBar` 共享组件（业务通用级放 `@pkg/core` 或 `views/admin/share/components/`），scss 用共享类/placeholder。估省 ~150 行。

### 2.2 WS 进度订阅 3 套实现，2 套未复用现成 hook

- ✅ `composables/useShareAsyncJob.ts:87-118`（124 行）：已统一「HTTP 秒回 jobId → WS 订阅 → setTimeout(total×estimate+buffer) 安全超时」，share/list 四个任务 + review + items 均在用
- ⚠️ `views/admin/shareHealth/index.tsx:85-105`：手写 subscribe + 手动 unsub + onBeforeUnmount 清理，未复用 hook
- ⚠️ `views/workflow/composables/useWorkflowRun.ts:99-122`：subscribe + 2.5s 轮询 + 安全超时 + `message.info('…请稍后刷新查看结果')`——提示语与 hook 里逐字同构却未共用

**建议**：shareHealth 直接换 `useShareAsyncJob`（或抽更底层的 `useWsJobReceipt`）；workflow 因有流式轮询可保留主体，超时/teardown 部分共用。

### 2.3 下载文件样板 6 处

`@pkg/core` 已有 `downloadFile`，但 tools 下 6 个工具页各写一遍 `createElement('a') + URL.createObjectURL + anchor.download`：`csv-tools:29-31`、`docker-run-to-docker-compose-converter:37-39`、`image-compressor:96-98`、`qrcode-generator:50-52`、`svg-placeholder-generator:34-36`、`wifi-qrcode-generator:57-59`。

### 2.4 两套同名 `useLoginGuard` 并存

本地 `composables/useLoginGuard.ts` 与 `@pkg/core/src/hooks/useLoginGuard.ts` 同名同职责（本地版基于 authFlow 自实现）。应二选一：要么本地能力上移 core，要么删除本地转发。

### 2.5 car3d 模块 SCSS 硬编码颜色约 140 处（暗色主题失守）

`components/car3d/ui/` 下 ControlPanel(56)/SpecCard(16)/NavBar(15)/ColorPicker(15) 等 + `views/car3d/index.scss`(14)，大量 `rgba(255,255,255,0.x)`、`#ffffff` 直写，基本未接 `--ice-color-*` 变量链。违反 §6.3「CSS 变量严禁硬编码」与 §2「暗色模式一等公民」——当前该模块暗色下不联动。次要硬编码区：`tools/tool-plain.scss`(20)、`share/rank`(16)、`share/detail`(15)、`ExcelImportModal`(15)。

## 三、低严重度发现

| 类别 | 数量 | 主要位置 |
|---|---|---|
| 行内样式（§6.3 零容忍） | 24 处（全在 .tsx） | weather/detail:158,161,206、TmdbManualMatchModal:595,664,676、WeatherHero:43,52、test/lottie:162,172、themeColorPicker:47,59、car3d 系 5 处、其余散布。部分为动态进度条 `style={{width: pct%}}`，可改 CSS 变量绑定 |
| `h()` 渲染 DOM（§6.4 禁止） | 8 处 | `layouts/MainLayout/index.tsx:107,109,218,230,232`（KeepAlive）、`views/decoration/list/index.tsx:10,11,25` |
| emoji 当图标（§6.6 禁止） | ~30 处 | blog/detail:345,352,355,412（👍★🔗）、CommentSection:237,286、test:12-53、tools 各页 ✅❌⚠️、MetaResultList:79（⭐评分）。`tools/utils/emojiDict.ts` 是 emoji 选择器数据源，豁免 |
| `console.warn/info` 残留 | 6 处 | `store/auth.ts:98`、`VideoPlayModal:84,104,107`、`QuarkSaveModal:131`、`LottieScene.tsx:140` |
| 库缺失导致手写 | 1 处 | `LottieScene.tsx:151-157` 手写防抖——`@pkg/utils` 无 debounce/throttle 导出，建议补包 |
| 无意义转发层 | 1 处 | `composables/useCopy.ts` 仅 re-export `@pkg/utils` 的 useCopy |

## 四、正面发现（做得好的，保持）

- `useSearchTable` 范式全覆盖，无一处手写「分页+表格+查询」样板
- `useShareAsyncJob` 是异步批量任务的正确收敛范例（§17.2 模式落地）
- `useModalHost` 已收敛 useModal 样板（但 share/list 未迁移，见 1.1）
- `reqResolve`/`reqToast` 采用率极高，无绕行
- 三层组件架构零违规（无直接 import ant-design-vue）
- 测试账号/调试代码清理到位（console.log 归零）

## 五、风险/影响面

- 1.1~1.3 均为纯重构（行为不变），风险低；但 share/list 是后台核心页，改动后须按 §15 用浏览器自测三个批量任务全流程
- 剪贴板统一（1.3）会改变非 HTTPS 环境下的行为（统一为带降级），属修正确性
- car3d 变量化（2.5）改动面大（~140 处），建议单独一个任务做，做完全主题回归
- 不涉及后端与接口契约变更

## 六、后续行动（建议整改顺序）

1. [ ] `useBatchConfirm` + `assertBatchLimit` 收敛 share/list 8 弹窗 7 守卫（防扩散到 items/review）
2. [ ] 格式化三件套统一：`formatFileSize` / `formatDate` / `copyText`（纯替换，风险最低，先做）
3. [ ] `useRowSelection` + `BatchBar` 跨 4 页收敛
4. [ ] 拆 `api/share/index.ts` 与 `share/list/index.tsx` 两个千行文件
5. [ ] shareHealth WS 回执换 `useShareAsyncJob`；下载样板换 `downloadFile`；合并两套 `useLoginGuard`
6. [ ] car3d SCSS 变量化（独立任务）
7. [ ] 低严重度清理：行内样式 / h() / emoji 图标 / console.warn（可随日常改动顺手做）
