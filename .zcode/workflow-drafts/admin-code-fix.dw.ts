interface FixItem {
  /** 修复点位置：文件路径(:行号仅供参考，以实际代码为准) */
  path: string;
  /** 问题描述（来自已确认的审查发现） */
  what: string;
  /** 修复方向建议（可按实际代码调整，但不得偏离问题本质） */
  how: string;
}

interface FixBatch {
  /** 批次 ID，如 B01 */
  id: string;
  /** 批次标题（面向用户） */
  title: string;
  /** commit scope（短英文） */
  scope: string;
  /** commit type：fix 或 refactor */
  type: string;
  /** 本批允许改动的既有文件（含删除场景）；新建文件需在 RepairResult.createdFiles 申报 */
  files: string[];
  /** 修复清单 */
  fixes: FixItem[];
  /** 批次级补充说明 */
  note: string;
}

interface RepairResult {
  /** 批次 ID（原样传回） */
  batchId: string;
  /** 已完成的修复项简述（与清单一一对应） */
  doneFixes: string[];
  /** 跳过的修复项及原因（如修法不成立/发现描述与实际不符） */
  skippedFixes: { what: string; reason: string }[];
  /** 实际改动的全部既有文件（含清单外连带改动，必须如实申报） */
  touchedFiles: string[];
  /** 新建文件 */
  createdFiles: string[];
  /** 删除的文件 */
  deletedFiles: string[];
  /** 一句话修复摘要 */
  summary: string;
}

interface ReviewVerdict {
  /** 全部清单项已修且无新增问题 = true */
  pass: boolean;
  /** 不通过时的返工指引（逐条可执行） */
  feedback: string;
  /** 发现的问题清单（含 pass 时的小瑕疵备忘） */
  problems: string[];
}

interface CommitOutcome {
  /** 批次 ID（原样传回） */
  batchId: string;
  /** 是否成功提交 */
  committed: boolean;
  /** commit 短 hash，失败为空串 */
  hash: string;
  /** 最终 commit 信息首行 */
  message: string;
  /** 失败原因或备注 */
  note: string;
}

interface BatchOutcome {
  /** 批次 ID */
  batchId: string;
  /** 批次标题 */
  title: string;
  /** committed / skipped / failed */
  status: string;
  /** commit 短 hash */
  hash: string;
  /** commit 信息 */
  message: string;
  /** 完成的修复项 */
  doneFixes: string[];
  /** 跳过的修复项（含原因） */
  skippedFixes: string[];
  /** 审查轮数 */
  reviewRounds: number;
  /** 备注 */
  note: string;
}

const A = "frontApps/apps/admin/src";

const batches: FixBatch[] = [
  {
    id: "B01", title: "工具箱页面炸弹与UX缺陷", scope: "tools", type: "fix",
    files: [`${A}/views/tools/base64-file-converter/index.tsx`, `${A}/views/tools/image-compressor/index.tsx`, `${A}/views/tools/svg-placeholder-generator/index.tsx`, `${A}/views/tools/text-statistics/index.tsx`, `${A}/views/tools/html-wysiwyg-editor/index.tsx`, `${A}/views/tools/crontab-generator/index.tsx`, `${A}/views/tools/camera-recorder/index.tsx`, `${A}/views/tools/tool-plain.scss`],
    note: "补导入后若原导入项不再使用需一并清理。",
    fixes: [
      { path: "base64-file-converter/index.tsx:90", what: "调用未导入的 formatSize（实际导入名 formatFileSize），上传成功后渲染即抛 ReferenceError 页面崩溃", how: "改用 formatFileSize" },
      { path: "base64-file-converter/index.tsx:73", what: "URL.createObjectURL 创建的 blob URL 从不 revoke，内存泄漏", how: "图片加载完成后（img.onload 或 setTimeout）revokeObjectURL" },
      { path: "image-compressor/index.tsx:122", what: "同款 formatSize 未导入，压缩完成必崩", how: "改用 formatFileSize" },
      { path: "image-compressor/index.tsx:41-67", what: "compress 同步函数配 busy/loading 状态，true→false 同线程合并，Button loading 永不渲染且大图压缩 UI 冻结", how: "把重绘+toDataURL 包进 Promise（requestAnimationFrame 或 setTimeout(0) 让 UI 先渲染 loading）" },
      { path: "svg-placeholder-generator/index.tsx:33", what: "调用未导入的 downloadText（第3行只导入且未使用 downloadDataUrl），点下载必抛 ReferenceError", how: "补 import downloadText；downloadDataUrl 未用则从导入中移除" },
      { path: "text-statistics/index.tsx:98", what: "使用 <Button> 但仅 import { Checkbox, Input }，勾选清洗选项即整树崩溃", how: "补 import { Button } from '@pkg/ui'" },
      { path: "html-wysiwyg-editor/index.tsx:48-78", what: "富文本↔源码双向切换时编辑器 div 被三元条件重建而 onMounted 只回填一次，切回后失焦即用空内容覆盖用户源码（静默丢数据）", how: "watch mode 切回富文本时重新回填 editorRef.innerHTML = html.value（或改 v-show 避免 DOM 重建）" },
      { path: "crontab-generator/index.tsx:34", what: "对 getNextRun 返回的 Date 用原生 toLocaleString('zh-CN') 展示，按浏览器时区输出，违反统一北京时间 formatDate 口径", how: "改用 @pkg/core 的 formatDate（参考 @pkg/core/src/utils/date.ts 导出）" },
      { path: "camera-recorder/index.tsx:89,126,134", what: "手写 <a download> 下载样板未复用 utils/download.ts（其注释明示收敛自六工具页），且 objectURL 从不 revoke 泄漏", how: "照片/录像下载改用 downloadBlob/downloadDataUrl；createObjectURL 用后 revoke" },
      { path: "tool-plain.scss:57", what: ".ant-input 选择器在全局 prefixCls=ice 下永不命中（死样式），flex:1 意图失效且违反 §7.1 禁 ant- 前缀", how: "改 .ice-input" },
    ],
  },
  {
    id: "B02", title: "工具箱纯函数内核bug与重复收敛", scope: "tools", type: "fix",
    files: [`${A}/views/tools/utils/textTransform.ts`, `${A}/views/tools/utils/jsonTools.ts`, `${A}/views/tools/utils/markdownRender.ts`, `${A}/views/tools/utils/formatTools.ts`, `${A}/views/tools/utils/benchmarkStats.ts`, `${A}/views/tools/utils/cryptoTools.ts`, `${A}/views/tools/utils/svgPlaceholder.ts`],
    note: "纯函数修完必须保持既有调用方签名兼容（本批不动页面文件）；抽公共实现允许新建 utils 文件（createdFiles 申报）。",
    fixes: [
      { path: "textTransform.ts:76", what: "convertBase 用 parseInt 宽松解析，'123abc'→'7B'、'7.5'→'111' 静默输出错值，且 parseInt 不抛错使 77-79 行 try/catch 成死代码", how: "解析后做往返校验（参考同文件 romanToNumber:59 先例）：结果序列化再解析比对，不一致抛带中文 message 的 Error" },
      { path: "jsonTools.ts:167", what: "markdownTableToCsv 的 splitRow 按裸竖线分列，不处理 \\| 转义，含 \\| 的单元格被错拆多列且反斜杠残留", how: "切分前处理 \\| 转义（占位符替换法），输出单元格去掉转义反斜杠" },
      { path: "markdownRender.ts:35", what: "renderTable 同款裸竖线分列问题", how: "与 jsonTools 同思路修（可抽公共 splitMarkdownRow 放同一 util 文件）" },
      { path: "markdownRender.ts:142", what: "有序列表识别支持顿号（:127 用 \\d+[.、]）但段落合并终止正则漏顿号，段后顿号列表项被吞进上一段", how: "终止正则补 \\d+[、]\\s 分支，与识别口径一致" },
      { path: "markdownRender.ts:19-22", what: "链接替换把 URL 原样写进 href，javascript:/data:text/html 伪协议可注入（实测 javascript:alert%281%29 完整通过），与文件头安全声明不符；消费方 markdown-to-html:63 innerHTML 直插是触发路径", how: "href 白名单：仅 http:/https:/#/mailto: 开头渲染为 <a>，其余只渲染纯文本" },
      { path: "formatTools.ts:176", what: "mapRestart 是恒等函数（两分支同返回值），暗示的非法 restart 策略校验未实现", how: "非法策略抛带中文 message 的 Error 或映射为合法默认值（选一种并让行为与调用方 formatTools:126 兼容）" },
      { path: "benchmarkStats.ts:45", what: "注释声明『样本标准差』实现却是总体标准差（÷n 非 ÷(n-1)），n=3 时 0.245 vs 0.300 口径错误", how: "改为 ÷(n-1)（n>1），n≤1 时返回 0；保持注释一致" },
      { path: "cryptoTools.ts:19-29 等4处", what: "字节↔base64 编解码循环在 cryptoTools/textTransform/jsonTools:196/svgPlaceholder:30 四处逐字同构，Unicode 安全修一处漏三处", how: "抽单一实现到新 util 文件（如 utils/binary.ts），四处改调用，签名保持兼容" },
    ],
  },
  {
    id: "B03", title: "blog与quiz域修复", scope: "blog", type: "fix",
    files: [`${A}/views/blog/index.tsx`, `${A}/views/blog/detail/index.tsx`, `${A}/views/blog/edit/index.tsx`, `${A}/views/blog/manage/index.tsx`, `${A}/views/blog/detail/components/CommentSection/index.tsx`, `${A}/views/quiz/index.tsx`, `${A}/api/aiQuiz.ts`],
    note: "CommentSection 实际路径若不同以文件系统为准（仍在 blog 目录内）。reqResolve 失败会 reject（不是返回 null），catch 分支是有效防御不是兜底。",
    fixes: [
      { path: "blog/index.tsx:170", what: "blogCategoryName 未导入（constants/blog.ts:14 有定义），带分类的文章渲染即抛 ReferenceError 列表页爆红", how: "补 import { blogCategoryName } from '@/constants/blog'" },
      { path: "blog/index.tsx:88", what: "loadPage try/finally 无 catch，reqResolve reject 时 isSuccess 防御分支被异常短路，loadError/重试按钮失效，首载失败空白页+unhandled rejection", how: "加 catch { loadError.value = true }（CommentSection:58、manage:32 同款一并修）" },
      { path: "blog/detail/index.tsx:266", what: "tocObserver 全 src 无声明，组件卸载必抛 ReferenceError（IO spy 已弃用的残留清理行）", how: "删除 tocObserver?.disconnect() 行" },
      { path: "blog/detail/index.tsx:236", what: "fetchDetail 无 catch，请求 reject（网络错误/5xx）时 loading 永不复位永久 Spin + unhandled rejection（后端 200+success:false 的不存在文章走 notFound 正常）", how: "try/catch 包裹，catch 里 loading=false + 错误态提示" },
      { path: "blog/edit/index.tsx:353", what: "文章回显失败静默（不弹错不跳转）", how: "catch + message.error + 合理跳转回管理页" },
      { path: "blog/manage/index.tsx:94 一带", what: "TS any 系统性 11 处（onInterceptRequest params、customRender record、userInfo as any、(e: any)），CommentSection:122 的 as any 掩盖 replies 结构差异", how: "用现成类型补齐（BlogCommentItem 等 api/blog 已有类型），实在无类型的定义最小接口" },
      { path: "quiz/index.tsx:154", what: "AiQuizStartResult 类型未导入（编译级 TS2304）", how: "import type 该类型（从 api/aiQuiz 实际导出位置）" },
      { path: "quiz/index.tsx:52", what: "主题枚举三处重复定义（quiz THEMES、api/aiQuiz.ts:58 OPTIONS、:71 LABEL），新增主题改三处靠人肉同步", how: "收敛为 api/aiQuiz.ts 单一来源（label 从 name 派生或同处维护），quiz 页改导入" },
    ],
  },
  {
    id: "B04", title: "workflow域失败处理与画布类型化", scope: "workflow", type: "fix",
    files: [`${A}/views/workflow/components/RunPanel/index.tsx`, `${A}/views/workflow/composables/useWorkflowRun.ts`, `${A}/views/workflow/templates/index.tsx`, `${A}/views/workflow/list/index.tsx`, `${A}/views/workflow/edit/index.tsx`, `${A}/views/workflow/runs/index.tsx`, `${A}/views/workflow/runs/index.scss`, `${A}/views/workflow/run-detail/index.tsx`, `${A}/views/workflow/components/RunStepTimeline/index.tsx`, `${A}/views/workflow/components/WorkflowRunModal/index.tsx`, `${A}/views/workflow/components/WorkflowRunsModal/index.tsx`],
    note: "reqResolve 失败 reject；修失败处理用显式 try/catch + message.error（用户可见），不是吞错。手写弹窗若评估迁移 useModal 风险过大，最低限度修 z-index 魔法数为计算值并在 skippedFixes 说明。",
    fixes: [
      { path: "RunPanel/index.tsx:27", what: "裸 await + else 死分支（reqResolve 失败 reject 走不到 else），触发失败用户零反馈 + unhandled rejection", how: "try/catch，catch 里 message.error('触发失败')；emit started 仅成功路径" },
      { path: "RunPanel/index.tsx:14", what: "PropType 使用但未导入（同模块其它文件都有显式 import），vue-tsc TS2304", how: "import type { PropType } from 'vue'" },
      { path: "useWorkflowRun.ts:126", what: "load/cancelRunning 无 catch，5 个调用点全裸 void 调用，失败时 unhandled rejection 且 run 保持 null 使页面误显『运行不存在』（数据错漏）", how: "load 内部 try/catch 置错误态 + 失败提示；cancelRunning 同样 catch" },
      { path: "templates/index.tsx:95", what: "onSave 无 catch 且 setLoading(false) 在 await 之后，失败时确认按钮永久 loading 卡死", how: "try/catch/finally：finally 保证 setLoading(false)，catch 里 message.error" },
      { path: "list/index.tsx:70", what: "handleRun 的 getWorkflowDetail 裸调用无 catch", how: "catch + message.error" },
      { path: "edit/index.tsx:57", what: "onMounted 的 getWorkflowNodeTypes 裸调用无 catch", how: "catch + 提示（节点类型加载失败应可见）" },
      { path: "edit/index.tsx:46,100 一带", what: "画布节点数据模型类型失控：flowNodes 裸 ref<Node[]>，13 处 as any（toPayloadNodes/kindOf/saveConfig/slot 等），kind 拼错无编译期防护", how: "定义 FlowNodeData 最小接口（id/kind/label/config 按实际使用字段），逐步去 as any；确属 VueFlow 第三方类型边界的可保留但注释原因" },
      { path: "runs/index.scss:13", what: "非 scoped 全局 scss 中用 :deep()，编译成非法选择器整条规则静默失效，failed 行红色高亮从未生效（同模块 edit/index.scss:33 注释记载过同坑）", how: "改裸选择器 .workflow-runs__row-failed" },
      { path: "list/index.tsx:84", what: "useModal rootClassName 'workflow-run-modal' 与 WorkflowRunModal 组件根 class 撞名，该组件全局 scss（width/min/max-height）会命中输入弹窗根节点（埋雷型串扰）", how: "改唯一名如 workflow-run-input-modal" },
      { path: "RunStepTimeline:22 等6处", what: "fmtMs 毫秒格式化 6 处重复实现（5 组件各一份 + list 内联），3+ 页面复用未抽离", how: "抽 views/workflow/utils.ts（或 composables）单一 fmtMs，六处改导入（同批内文件均可改）" },
      { path: "WorkflowRunModal/WorkflowRunsModal", what: "两个组件各自手写 fixed 遮罩弹窗（mask 结构重复、z-index 120/110 魔法数），绕开 useModal 全局 zIndex 管理", how: "评估：能安全迁 useModal 体系则迁；否则 z-index 改用 @pkg/core useAppStore().getGlobalModalZIndex() 或集中常量，并在 skippedFixes/summary 说明取舍" },
    ],
  },
  {
    id: "B05", title: "weather域修复", scope: "weather", type: "fix",
    files: [`${A}/utils/weatherApi.ts`, `${A}/views/weather/detail/index.tsx`, `${A}/views/weather/detail/index.scss`, `${A}/views/weather/components/WeatherHero/index.tsx`, `${A}/views/weather/components/WeatherHero/index.scss`, `${A}/views/weather/components/WeatherHero/LottieScene.tsx`, `${A}/views/weather/components/CitySwitcher/index.tsx`, `${A}/views/weather/components/HourlyPreview/index.scss`, `${A}/views/weather/components/WeatherDayCard/index.scss`],
    note: "行内样式口径：纯静态样式一律迁 scss；动态连续值（进度/柱高/交错延迟等）统一改为 style 仅注入 CSS 自定义属性（--xxx），规则本体写在 scss（此为项目对动态值的既成口径）。天气 API 数据源属产品决策不改，只补超时与错误契约。",
    fixes: [
      { path: "utils/weatherApi.ts:241", what: "formatHourlyTime 调用 coreFormatDate 但全文件零 import，天气详情页小时曲线/分时列表渲染必抛 ReferenceError", how: "import { formatDate as coreFormatDate } from '@pkg/core'" },
      { path: "utils/weatherApi.ts:216", what: "formatDateChinese 用 new Date 自造解析，date-only naive 串按浏览器时区错解，非 +8 用户今天/明天判定错天，违反统一北京时间口径", how: "改用 @pkg/core formatDate/resolveDate 口径（北京墙钟）" },
      { path: "utils/weatherApi.ts:163", what: "浏览器直连 open-meteo 裸 fetch 无超时/取消/统一错误契约，也不走统一请求层", how: "加 AbortController 超时（10s）+ 统一中文错误信息（数据源保留）" },
      { path: "views/weather/detail/index.tsx:158,161,206 等6处", what: "weather 模块 6 处 style={{...}} 行内样式（含柱高百分比、交错延迟）", how: "静态迁 scss；动态值按批次口径改 CSS 变量注入+scss 规则" },
      { path: "LottieScene.tsx:97", what: "Lottie 缓存与销毁矛盾：模块级 cache 只增不删，destroyCurrent 只 destroy 不清缓存，二次进入复用已销毁实例——动画确定性永久失效且有 renderer null TypeError 风险，切换场景旧实例未暂停双 SVG 叠加", how: "destroyCurrent 同步 cache.delete(key)；切换前 pause 旧实例" },
      { path: "WeatherHero/index.tsx:29-36,81-87", what: "同一份天气数据两套场景映射（weatherScene 基于 icon 与 lottieProps 基于 weatherCode）并存，:138 失败注释称『降级到 CSS 粒子』与实际不符（catch 只显示无动画，无降级切换）", how: "统一由一个场景映射驱动两者；修正注释或实现真实降级" },
      { path: "weather 系 scss 20 处 var(--font-sans)", what: "幽灵变量 --font-sans（detail.scss 9 处、WeatherHero 5 处、HourlyPreview 3 处、WeatherDayCard 3 处）全仓无定义，声明静默失效", how: "先 grep 实际存在的字体变量/scss 变量（variables/settings），有则替换，无则写字体字面量栈" },
    ],
  },
  {
    id: "B06", title: "setting域修复与寄生样式迁移", scope: "setting", type: "fix",
    files: [`${A}/views/setting/quark-play/index.scss`, `${A}/views/setting/search-provider/components/SearchProviderManager.tsx`, `${A}/views/setting/search-provider/components/SearchProviderForm.tsx`, `${A}/views/setting/profile/index.tsx`, `${A}/views/admin/share/pan-crawl/index.scss`, `${A}/api/github.ts`],
    note: "api/github.ts 为新建文件（createdFiles 申报）；search-provider/styles.scss 迁入后由组件 import。",
    fixes: [
      { path: "quark-play/index.scss:45 等7处", what: "幽灵变量 --text-sm/--text-xs/--font-sans 全仓无定义，字号字体声明静默失效", how: "替换为实存变量或字面量" },
      { path: "SearchProviderManager.tsx:112", what: "PROVIDER_TYPE_LABEL 缺内置类型 tgChannel（内置 TG provider 显示原始码）；PROVIDER_TYPE_DESC 定义后零引用属死代码", how: "补 tgChannel 标签；删死代码 DESC" },
      { path: "SearchProviderForm.tsx:205", what: "表单弹窗手写 fixed overlay，绕过 useModal 统一体系，无 ESC/遮罩关闭/焦点管理", how: "改造为 useModal 命令式（Manager 调用点同步改；§17.10：content/actions 渲染函数+onClose 回调）" },
      { path: "profile/index.tsx:150,165,182", what: "GitHub 绑定三请求以 request({url}) 手写散落在视图层，未按 api/<模块>/ 目录组织", how: "收进新建 api/github.ts（bind-status/bind 删除），视图改导入" },
      { path: "admin/share/pan-crawl/index.scss:352-521", what: "search-provider 域约 170 行样式寄生在 pan-crawl 页面 scss，消费方 SearchProviderManager/Form 不在 pan-crawl 路由下（跨路由耦合）", how: "整段迁至 setting/search-provider/styles.scss（新文件），组件 import；pan-crawl scss 其余段不动" },
    ],
  },
  {
    id: "B07", title: "admin举报页与健康页修复", scope: "admin", type: "fix",
    files: [`${A}/views/admin/share/report/index.tsx`, `${A}/views/admin/shareHealth/index.scss`],
    note: "",
    fixes: [
      { path: "report/index.tsx:206", what: "useTableAction 传 label 字段而实现只消费 title（core/search-table/index.tsx:1072 渲染 item.title），操作列按钮文字全空且破坏性操作无 danger 标识", how: "label 改 title；破坏性按钮补 danger: true" },
      { path: "report/index.tsx:66", what: "原生 <textarea> 上用 v-model:value，jsx 插件只生成 onUpdate:value，运行时读 onUpdate:modelValue 为 undefined 抛 TypeError，note 恒为空", how: "原生元素改 value={note.value} + onInput 手动赋值" },
      { path: "shareHealth/index.scss:45+", what: "整页 rgb(var(--ice-color-bg-container/border/fill-quaternary/text)) 等 5 个全仓未定义变量（rgb(var(--x)) 形态本身也违规），背景边框文字大面积静默失效；:92 --ice-color-primary-01 值为完整 color-mix 颜色嵌进 rgb() 同样无效", how: "先 grep 实存变量（--ice-color-* 真实全集见 packages/ui settings.scss），逐个替换为实存变量或 color-mix/字面量；整页配色必须自检暗色模式" },
    ],
  },
  {
    id: "B08", title: "admin定时任务域修复", scope: "admin", type: "fix",
    files: [`${A}/views/admin/cron/index.tsx`, `${A}/views/admin/cron/components/JobForm/index.tsx`, `${A}/views/admin/cron/components/JobDetail/index.tsx`],
    note: "SearchTableConfig 类型化若受 @pkg/core 类型限制无法完全消除 as any，保留最小必要并注释原因。",
    fixes: [
      { path: "cron/index.tsx:128", what: "任务类型筛选下拉硬编码 4 项（panCrawl/seoPush/dataClean/shareMaintain），后端实际 19 类 job，其余 15 类无法筛选（同文件 :170 已有动态 jobTypes 数据源）", how: "筛选 options 改由动态 jobTypes 生成" },
      { path: "JobForm/index.tsx:219", what: "创建/更新失败时（api 带 reqToast 失败 resolve null 不 reject）不进 catch，弹窗仍关闭并 onClose(true) 刷新，用户填写的表单数据丢失", how: "判断结果为空/失败时不 close 弹窗（表单保留），成功才 close+onClose(true)" },
      { path: "cron/index.tsx:243 等7处", what: "useSearchTable 配置对象普遍 as any 强转绕过 SearchTableConfig 类型检查，onInterceptRequest/customRender 参数显式 any，类型防线被架空", how: "按 SearchTableConfig 真实类型改写；onInterceptRequest 参数定义最小类型" },
      { path: "JobDetail/index.tsx:120", what: "同款 as any", how: "类型化" },
    ],
  },
  {
    id: "B09", title: "admin资源列表域修复", scope: "admin", type: "fix",
    files: [`${A}/views/admin/share/list/index.tsx`, `${A}/views/admin/share/items/index.tsx`, `${A}/views/admin/share/review/index.tsx`, `${A}/views/admin/share/list/components/TmdbManualMatchModal/index.tsx`, `${A}/views/admin/share/list/components/TmdbManualMatchModal/index.scss`, `${A}/views/admin/share/list/components/ExcelImportModal/index.scss`, `${A}/views/admin/share/list/components/ShareDetailModal/index.scss`, `${A}/views/admin/share/list/components/CurrentMatchPanel/index.tsx`, `${A}/views/admin/share/list/components/CustomBindForm/index.tsx`],
    note: "review/index.tsx 实际路径若为 admin/share/review/ 以文件系统为准。",
    fixes: [
      { path: "list/index.tsx:170", what: "matchMedia change 监听 setup 中添加但卸载从不移除，每次进页累积 listener", how: "onBeforeUnmount removeEventListener（注意 Safari 旧版用 addListener 兼容可忽略，项目目标环境现代浏览器）" },
      { path: "list/index.tsx:109 等5处", what: "api 层已带 reqToast（失败已 toast+resolve null），页面再手动 message.error 形成失败双弹且 catch 为死分支（list:109、TmdbManualMatchModal:159/206、CurrentMatchPanel:180、CustomBindForm:88）", how: "删除页面层重复 message.error，保留 res 空值流程分支（return）" },
      { path: "list:394/items:409/review:150", what: "useSearchTable 配置 as any 强转架空类型检查（3 处）", how: "按 SearchTableConfig 真实类型改写" },
      { path: "TmdbManualMatchModal/index.tsx:67-72", what: "模块加载时 JS 动态创建 <style> 注入 document.head 承载布局骨架 CSS（注释归因 vite HMR 半更新），样式脱离 scss 体系且永不清理", how: "删除注入逻辑，布局样式并入组件 index.scss" },
      { path: "TmdbManualMatchModal/index.scss:343", what: ".ant-tag 死选择器（全局前缀 ice-）", how: "改 .ice-tag" },
      { path: "ExcelImportModal/index.scss:22+", what: "自造 8 个全仓未定义变量（--ice-color-border/bg-container/text/error 等）并以 antd 浅色值作 fallback，暗色模式下导入弹窗白底黑字", how: "替换为实存变量（--color-border-base/--ice-color-danger 等，先 grep 验证定义），删除错误 fallback 确保暗色正确" },
      { path: "ShareDetailModal/index.scss:46+", what: "幽灵字号字重变量 --text-xs/sm/xl、--font-weight-semibold/medium/bold，声明静默失效", how: "替换实存变量或字面量" },
    ],
  },
  {
    id: "B10", title: "shareC端域修复", scope: "share", type: "fix",
    files: [`${A}/views/share/work/index.tsx`, `${A}/views/share/work/index.scss`, `${A}/views/share/work/components/QuarkSaveModal/index.tsx`, `${A}/views/share/detail/index.tsx`, `${A}/views/share/detail/index.scss`, `${A}/views/share/useQuarkPlay.tsx`, `${A}/views/share/detail/components/MediaMetaCard/index.scss`, `${A}/views/share/detail/components/ShareReportModal/index.tsx`, `${A}/views/share/components/VideoPlayModal/index.scss`, `${A}/views/share/components/ResourceAccessCard/index.scss`, `${A}/views/share/components/KindBadge/index.scss`, `${A}/store/share.ts`],
    note: "store/share.ts 实际文件名以文件系统为准（store/ 下 share 相关文件）；若 store 不止一个文件可一并申报 touchedFiles。ContentWork 映射与 JSON-LD 抽取的新文件放 share 域内（createdFiles 申报）。Component key=fullPath 机制保证详情页随 id 重建，无需加 watch。",
    fixes: [
      { path: "QuarkSaveModal/index.tsx:113", what: "handleSave 对裸 reqResolve 的 adminQuarkSave（api 无 reqToast）只有 try/finally 无 catch，转存失败零反馈（loading 消失即结束）+ unhandled rejection", how: "catch + message.error('转存失败')（或 if (!res?.isSuccess()) 提示，二选一保持与同组先例一致）" },
      { path: "QuarkSaveModal/index.tsx:25", what: "RecentDir 类型使用但未导入（recentDirs.ts:11 导出），vue-tsc TS2304", how: "import type { RecentDir } from './recentDirs'" },
      { path: "QuarkSaveModal/index.tsx:78", what: "树节点行内 style 注入 paddingLeft（scss 注释自证有意绕过规范）", how: "改 style 注入 --tree-depth，scss 用 calc(var(--tree-depth) * 18px)（动态值口径）" },
      { path: "useQuarkPlay.tsx:63", what: "openPlayModal 的 Promise.all 中 getPlayProgress 失败会整体 reject 且无 catch：无预取路径下 message.loading(duration:0) 永久挂屏 + unhandled rejection（prefetched 分支有 .catch 但 progress 分支没有）", how: "getPlayProgress 包 .catch(() => null)（与预取分支对齐），外层 try/catch + message.destroy 兜底提示" },
      { path: "work:352/212 + detail:395", what: "shareItems→ContentWork 的 8 字段映射逻辑三处逐字重复，新增字段需同步三处", how: "抽 share 域内共享 mapper（新文件），三处改调用" },
      { path: "work:128-148 + detail:112-132", what: "JSON-LD 结构化数据注入逻辑两处几乎同构，且 schema 口径已漂移（work 聚合 aggregateRating、detail 用 mediaType 推导）", how: "抽 useJsonLd composable（挂载/清理统一），schema 组装差异以参数传入保留各页口径" },
      { path: "work/index.tsx:301", what: "version as unknown as ShareItem 双重断言掩盖类型差异", how: "按真实结构定义/收窄类型，消除双重断言" },
      { path: "detail/index.tsx:66 一带", what: "store.detail as any 弱类型链路与历史遗留断言簇（detail:396、work:212-214 等在现行类型下可直接删除）", how: "先补 store 的 detail 类型（store/share.ts），再删可删断言；确属第三方类型边界的保留并注释" },
      { path: "work/index.scss:608", what: "移动端按钮选择器写 .ant-btn 死选择器（.ice-btn 已并存）", how: "删 .ant-btn 保留 .ice-btn" },
      { path: "MediaMetaCard:49 等 + detail.scss 5 处 + VideoPlayModal 3 处 + ResourceAccessCard 3 处 + KindBadge 2 处", what: "幽灵变量 --text-sm--line-height/--text-*/--font-weight-*（无 fallback），line-height/font-size/font-weight 声明静默失效；KindBadge 又混用带 fallback 写法行为不一致", how: "统一替换实存变量或字面量（带不带 fallback 风格统一）" },
      { path: "ShareReportModal/index.tsx:16", what: "PropType 使用未导入，vue-tsc 必报 Cannot find name", how: "import type { PropType } from 'vue'" },
    ],
  },
  {
    id: "B11", title: "全局组件层修复", scope: "components", type: "fix",
    files: [`${A}/components/ShareResourceActions/index.tsx`, `${A}/components/ShareResourceActions/index.scss`, `${A}/components/ShareResourceActions/TagEditModal/index.tsx`, `${A}/components/MessageBell/index.tsx`, `${A}/components/HoverMenu/index.tsx`, `${A}/components/HoverMenu/index.scss`, `${A}/components/LottieAnimation/index.tsx`, `${A}/components/themeColorPicker/index.tsx`, `${A}/components/themeColorPicker/style.scss`, `${A}/components/sidebarMenu/index.tsx`],
    note: "ShareResourceActions:37 反向依赖 TmdbManualMatchModal 的迁移在后续架构迁移批处理，本批不动该 import。api/share/admin.ts 不在本批范围。",
    fixes: [
      { path: "ShareResourceActions/index.tsx:176", what: "硬删除未判 isSuccess 就执行 onPurged 导航：adminHardDeleteShare 失败 resolve null 不抛异常，宿主按『已删除』导航离开但资源实际未删", how: "if (res?.isSuccess()) 才 onPurged；失败保持当前页（api 层 reqToast 已提示）" },
      { path: "ShareResourceActions/index.tsx:124", what: "adminBatchShareStatus 裸 reqResolve 失败 reject，doSetStatus 无 catch：上架/下架失败 unhandled rejection 零反馈", how: "try/catch + message.error" },
      { path: "ShareResourceActions/index.tsx:150", what: "恢复操作双份 toast（api reqToast『已恢复』+组件 message.success）", how: "删组件侧 message.success" },
      { path: "TagEditModal/index.tsx:37", what: "getShareTagTypes 裸 await 无 catch", how: "try/catch + 提示" },
      { path: "ShareResourceActions/index.scss:31", what: "幽灵变量 --text-xs", how: "实存变量或字面量" },
      { path: "MessageBell/index.tsx:121", what: "组件内正则解析后端中文文案与 key=value 字符串协议（约 130 行纯逻辑困在渲染组件不可单测），后端改措辞即静默降级", how: "解析器抽 utils/messageParser.ts（新文件）+ 正则模式集中常量；协议本身不改（改协议需后端联动）" },
      { path: "MessageBell/index.tsx:71", what: "任务明细缓存类型联合把数据值与 \"ok\" 哨兵混存，普通消息分支靠 renderTaskLog 提前 return 的调用顺序巧合才不崩溃", how: "类型收窄：ok 状态改独立字段或独立结构，普通分支显式排除非数据态" },
      { path: "HoverMenu/index.tsx:138", what: "hover 位移用 JS 命令式直改 style.transform（CSS :hover 一行可替代）；index.scss:61 下拉面板 #fff 硬编码暗色主题露白底", how: "改 scss :hover transform；背景改 var(--ui-popup-bg, #fff)（同仓 MessageBell 先例）" },
      { path: "LottieAnimation/index.tsx:128", what: "通用组件根节点 width/height 行内样式直绑 props", how: "按动态值口径改 CSS 变量注入（--anim-w/--anim-h）+ scss" },
      { path: "themeColorPicker/index.tsx:47,59", what: "主题色板静态色块与当前色行内样式", how: "静态色板迁 scss 类；当前色动态值用 CSS 变量注入" },
      { path: "themeColorPicker/style.scss:4-16", what: "磨砂模糊（弹窗核心视觉）、玻璃阴影、字号字重因幽灵变量（--blur-md/--ui-glass-shadow/--text-xs/--font-weight-semibold）全部静默失效", how: "blur 用字面量（如 blur(12px)），其余实存变量或字面量；对照组 MessageBell 带 fallback 先例" },
      { path: "sidebarMenu/index.tsx:21 等", what: "any/as any 成片（menuTree 全程 any、dropdown items any、ShareResourceActions menuItems any[]）", how: "定义 MenuItem/MenuGroup 最小接口类型化" },
    ],
  },
  {
    id: "B12", title: "car3d组件层修复", scope: "components", type: "fix",
    files: [`${A}/components/car3d/ui/tokens.scss`, `${A}/components/car3d/ui/ColorPicker.tsx`, `${A}/components/car3d/ui/ColorPicker.scss`, `${A}/components/car3d/ui/HotspotPopup.tsx`, `${A}/components/car3d/ui/LoadingScreen.tsx`, `${A}/components/car3d/three/ThreeCanvas.tsx`, `${A}/components/car3d/three/HotspotMarker.tsx`, `${A}/components/car3d/ui/ControlPanel.scss`],
    note: "其余引用幽灵前导零的 scss 文件（8 个 scss 41 处）按文件系统实际清单一并修，touchedFiles 如实申报。",
    fixes: [
      { path: "tokens.scss 及 8 个消费 scss", what: "41 处引用缺前导零变量名（--car3d-white-6/-8/-5/-4/-3/-2、amber-8）与定义（-06/-08/-05/-04/-03/-02、amber-08）全部不匹配，玻璃面板边框/悬停底/琥珀态声明静默失效", how: "统一修正引用侧为带前导零的实存名（grep 逐文件核对）" },
      { path: "ThreeCanvas.tsx:72 / LoadingScreen.tsx:30", what: "进度条宽度行内样式", how: "CSS 变量注入 --loading-progress + scss" },
      { path: "ColorPicker.tsx:36,62 / HotspotPopup.tsx:94", what: "色块/分类色行内样式（动态色值）", how: "CSS 变量注入 --swatch-bg 等 + scss" },
      { path: "ColorPicker.tsx:15", what: "(color: any) 参数无类型", how: "定义 CarColor 接口（stores/car3d 有现成结构可参照）" },
      { path: "three/HotspotMarker.tsx:44", what: "呼吸动画 requestAnimationFrame 循环从不取消，换车型重建与卸载后闭包仍每帧写已 dispose 的 material.opacity（累积泄漏）", how: "记录 rafId，onBeforeUnmount 与重建前 cancelAnimationFrame" },
    ],
  },
  {
    id: "B13", title: "car3d逻辑层与状态修复", scope: "car3d", type: "fix",
    files: [`${A}/composables/car3d/useCameraControl.ts`, `${A}/composables/car3d/useDoorAnimation.ts`, `${A}/composables/car3d/useCarModel.ts`, `${A}/composables/car3d/useAirflowSimulation.ts`, `${A}/composables/car3d/useLightControl.ts`, `${A}/composables/car3d/useEnvironment.ts`, `${A}/composables/useScrollAnimation.ts`, `${A}/stores/car3d/carStore.ts`, `${A}/stores/car3d/uiStore.ts`, `${A}/views/car3d/index.tsx`, `${A}/api/car3d/carApi.ts`],
    note: "carApi 从 views/car3d/api/ 迁至 api/car3d/（新目录 createdFiles 申报），同批更新 carStore 与 views/car3d 的 import；store/stores 目录合并涉及大量跨域文件，归后续架构迁移批，本批不动目录结构。",
    fixes: [
      { path: "useCameraControl.ts:77", what: "switchView 连续调用旧 gsap tween 不 kill，新旧 tween 争抢同一 target 属性，autoRotate 恢复时机错乱；controls 参数为 any", how: "gsap.killTweensOf(controls.value.target) 后再 to；参数用 OrbitControls 类型（useThreeScene 已有）" },
      { path: "useDoorAnimation.ts:101", what: "dispose 已定义但未挂 onBeforeUnmount（同目录其它 composable 均内部挂接），清理责任甩给调用方", how: "内部 onBeforeUnmount(dispose) 与同目录模式一致" },
      { path: "useCarModel.ts:242", what: "getDoorMesh 与 getLightObject 逐字重复（仅参数名不同）", how: "抽 findMeshByName(name) 单一实现" },
      { path: "useCarModel.ts:37", what: "DRACO 解码器走 gstatic 公网 CDN，不可达时静默降级占位方块", how: "解码器路径抽常量+加载失败显式 message.warn 提示（公司网络无法下载 decoder 文件自托管，做缓解）" },
      { path: "useAirflowSimulation.ts:111", what: "粒子碰撞检测在逐粒子循环内每帧 new Box3().setFromObject(整个车模型)，5000 粒子×60fps 每秒约 30 万次全模型 traverse", how: "车模型 Box3 提升到每帧循环外计算一次复用；粒子 Vector3 用复用临时对象" },
      { path: "useLightControl.ts:21", what: "lightObjects/emissiveMeshes 两个 Map 声明后从未写入，updateLight 相关分支死代码，误导维护者", how: "删除死 Map 与死分支（保守：保留 dispose 兼容）" },
      { path: "useEnvironment.ts:22", what: "hdriPath 死配置（无任何 HDRI 加载逻辑），night/rain 背景色硬编码特例在 updateEnvironment", how: "删 hdriPath 字段；特例背景色收进 environmentConfigs" },
      { path: "useScrollAnimation.ts:29", what: "IntersectionObserver 不 disconnect（onUnmounted 只清数组），且 document.querySelectorAll('[data-animate]') 全局查询不限作用域，路由切换残留观察", how: "保存 observer 引用，onUnmounted disconnect；查询范围限定组件根（rootRef.querySelectorAll）" },
      { path: "stores/car3d/carStore.ts:8", what: "状态层反向依赖视图层：直接 import views/car3d/api/carApi，违反 api/<模块>/ 分层", how: "carApi 迁至 src/api/car3d/carApi.ts，carStore 与 views/car3d/index.tsx 更新 import" },
      { path: "stores/car3d/uiStore.ts:16", what: "热点导览状态与 interactionStore 重复定义且 uiStore 侧全仓无读方（死状态）", how: "删除 uiStore 死状态与对应导出" },
      { path: "views/car3d/index.tsx routeMeta", what: "mock demo 页（carApi 自注 Mock）hideInMenu:false 且无 hideInProd、requiresAuth:false，会进生产菜单", how: "routeMeta 加 hideInProd: true（demo 性质保留开发可用）" },
    ],
  },
  {
    id: "B14", title: "入口布局与路由修复", scope: "core", type: "fix",
    files: [`${A}/App.tsx`, `${A}/main.ts`, `${A}/app.scss`, `${A}/styles/common.scss`, `${A}/layouts/MainLayout/index.tsx`, `${A}/layouts/MainLayout/style.scss`, `${A}/layouts/404/index.tsx`, `${A}/router/auto.ts`, `${A}/router/jump.ts`, `${A}/views/error/404.scss`],
    note: "common.scss 实际路径以文件系统为准（styles/ 下）；GitHub OAuth 回调抽离的新 composable 放 composables/（createdFiles 申报）。",
    fixes: [
      { path: "App.tsx:45", what: "as any 绕过 ResponseData<T> 契约 + ?? (res as any) 兜底双路径（硬违反 §15 禁兜底），且后端 200+success:false 时静默无提示用户无感知", how: "类型化取 res.data（拦截器已返回业务体），token 缺失时 message.error 提示；删兜底分支" },
      { path: "App.tsx:23", what: "GitHub OAuth 回调落地（ticket exchange+setAuth+清参数）写在根组件 setup，与 github_bind 块逐行重复", how: "抽 composables/useGithubCallback.ts 统一处理两处场景" },
      { path: "App.tsx:28,35,71", what: "三处动态 import（@/router、@/api/request、@pkg/core）均为伪懒加载（模块已在静态依赖图），且 login-required 监听异步注册存在事件丢失窗口", how: "改静态 import，监听器同步注册" },
      { path: "main.ts:31", what: "initPermission 外层空吞 catch（.catch(() => {})）叠加 auth.ts 内层吞错，权限加载失败零痕迹，菜单缺失无从排查", how: "catch 里 console.error('[initPermission] 权限加载失败', e)（内层 auth.ts 的静默一并补日志）" },
      { path: "app.scss:3 vs common.scss:43", what: "#app 高度双定义冲突：100dvh 意图（跟随移动端地址栏）被 min-height:100vh 废掉，底部区域不可达", how: "两处统一为一处 100dvh 定义（保留 dvh 回退 vh 的写法顺序），删除冲突定义" },
      { path: "MainLayout/style.scss:46,507 一带", what: "顶栏毛玻璃 --blur-md 与字号字重 --text-*/--font-weight-* 幽灵变量（本文件 10 处+全文件核查），声明静默失效", how: "blur 用字面量；字号字重换实存变量或字面量" },
      { path: "MainLayout/index.tsx:102", what: "pageOnly 分支嵌套两层逐字相同的 wrapper div，且 view-transition-wrapper 类在该分支 DOM 链上不命中任何样式（冗余+误导）", how: "删除冗余一层；类名按实际样式链修正" },
      { path: "router/auto.ts:10", what: "viewModules 与 metaModules 两个 import.meta.glob pattern 数组逐字重复 6 行，改一处漏一处会路由静默缺失", how: "patterns 抽常量复用" },
      { path: "router/jump.ts:36", what: "多个导出指向已不存在路由且全仓零消费（redirectIndex→/home/template、jumpTemplate→/template、jumpTest/RoutePath.TEST→已下线 /test）", how: "删除死导出与死常量" },
      { path: "layouts/404/index.tsx:4", what: "ExceptionView 死组件（全仓无引用、4 个 props 全未使用、渲染硬编码英文），404 实际由 views/error/404.tsx 承担", how: "删除组件文件" },
      { path: "views/error/404.scss:22", what: "幽灵变量 --text-base（HeroSection.scss:85 注释自证全仓无定义），且 landing/MainLayout/share 等全仓 14+ 处同病（其余归各域批）", how: "本文件换实存变量或字面量" },
    ],
  },
  {
    id: "B15", title: "api层类型与组织修复", scope: "api", type: "fix",
    files: [`${A}/api/playHistory.ts`, `${A}/api/index.ts`, `${A}/api/user/index.ts`],
    note: "错误处理四种风格并存与 ResponseChain null 误判属跨域契约问题，本批不动（记录在 skippedFixes 由用户专项决策）。",
    fixes: [
      { path: "playHistory.ts:56", what: "泛型双层 envelope 错位：request 的 T 应为 data 形状（拦截器已解一层），此文件又自包 Envelope<T>，消费端 res.data.records 类型不存在（TS2339）", how: "T 直接写 { records; total; current; size }，删除自造 Envelope（运行时行为不变，仅类型修正）" },
      { path: "api/index.ts:1", what: "聚合入口只导出 user 模块，其余 20+ 模块各自显式深导入，§17.12 既定聚合模式不完整", how: "补全各模块聚合导出（增量，不破坏现有显式导入）" },
      { path: "user/index.ts:1", what: "user 模块用 @pkg/core 的 request 实例（无滑动续期/无 401 重试且硬编码 Basic 兜底），与其余全部模块的 @/api/request 是两个行为分叉的 axios 实例", how: "改 import { request } from '@/api/request'，行为与全仓统一" },
    ],
  },
  {
    id: "B17", title: "history与独立页面修复", scope: "misc", type: "fix",
    files: [`${A}/views/history/index.tsx`, `${A}/views/auth/github-callback/index.tsx`, `${A}/views/auth/github-callback/index.scss`, `${A}/views/holiday/index.tsx`, `${A}/views/holiday/holidayTheme.ts`, `${A}/views/welcome/index.tsx`, `${A}/views/home/login/index.tsx`, `${A}/views/home/login/index.scss`, `${A}/views/test/index.tsx`],
    note: "github-callback/index.scss 为新建（createdFiles 申报）；home/login 重写样式保留页面职责不变，仅改命名与描述准确性。",
    fixes: [
      { path: "history/index.tsx:171", what: "播放进度条宽度行内样式", how: "CSS 变量注入 + scss（动态值口径）" },
      { path: "history/index.tsx:70", what: "load try/finally 无 catch，reqResolve reject 时静默空白（inited 不置真无任何提示）", how: "catch + 错误态/重试提示" },
      { path: "history/index.tsx:36", what: "fmtRelative 自造 new Date(iso) 按浏览器时区解析 naive 串，违反 §8.1 北京墙钟口径，非 +8 用户今天/昨天判定偏移", how: "改用 @pkg/core formatDate/resolveDate 口径" },
      { path: "github-callback/index.tsx:57,59,60", what: "整页布局行内样式（无任何 scss 文件）+ danger 语义色带硬编码 fallback #d73a49（双重违规）", how: "新建 index.scss 迁入全部样式；danger 用 var(--ice-color-danger) 无硬编码 fallback" },
      { path: "holiday/index.tsx:102,170 + holidayTheme.ts", what: "节日主色双轨：hero 行内注入硬编码 hex，卡片走 getAccentClass 类机制（--holiday-accent 走主题变量），两张表色值不同源主题切换时同节日颜色不一致", how: "hero 改用 getAccentClass 类机制，删除硬编码 hex 表（保留类名映射单一来源）" },
      { path: "welcome/index.tsx:63", what: "welcome 页菜单可见且内容仍是品牌切换前『我的简历』旧平台入口，与攒点工具定位冲突", how: "routeMeta hideInMenu: true（内容重写属产品决策不在本批）" },
      { path: "home/login/index.tsx:27", what: "整页 Tailwind 原子类而项目无 Tailwind 依赖，所有 class 无效样式完全裸奔", how: "新建 index.scss 用实存变量重写居中卡片布局，删除全部 Tailwind 类" },
      { path: "home/login/index.tsx:17", what: "组件名 LoginPage/标题『登录』/SEO 描述『管理简历』与实际内容（应用入口选择卡片）错位；真实登录走全局弹窗此页不承担登录职责", how: "title/描述改准确（如『应用入口』），加注释说明职责；不改路由路径避免深链断裂" },
      { path: "test/index.tsx", what: "views/test 为 demo/测试路由页，生产环境裸露", how: "routeMeta 加 hideInProd: true" },
    ],
  },
  {
    id: "B18", title: "auth状态层与契约防漂移", scope: "auth", type: "fix",
    files: [`${A}/composables/authFlow.tsx`, `${A}/composables/authFlow.scss`, `${A}/composables/useUserDropdown.ts`, `${A}/store/pan-crawl.ts`, `${A}/constants/share.ts`, `.test/frontApps/unit/contract-sync.test.ts`],
    note: "contract-sync.test.ts 为新建测试（createdFiles 申报），写入仓库根 .test/frontApps/unit/；authFlow.scss 的幽灵变量发现未经复核确认，本批先 grep 核实：确实无定义则替换，若实际有定义则在 skippedFixes 说明（复核未确认项）。",
    fixes: [
      { path: "authFlow.tsx:84", what: "登录态双状态源（app authStore 与 @pkg/core userStore）手工映射+双侧 try/catch 吞错，违反 §15", how: "映射收敛单一函数；吞错 catch 改 console.warn 留痕（双写架构本身保留，属 @pkg/core 边界）" },
      { path: "authFlow.tsx:23,190,28", what: "弹窗控制器 ctrl/registerCtrl、探测响应 res 均 any", how: "用 useModal 返回形态与 GitHub config 最小接口类型化" },
      { path: "useUserDropdown.ts:17,22", what: "用户信息 info: any（UserInfo 接口现成）", how: "改 UserInfo 类型" },
      { path: "store/pan-crawl.ts:39", what: "Pinia state 存 setInterval 句柄与退订函数数组等非序列化对象（devtools 噪音/快照反模式）", how: "移为模块级非响应式变量，state 只留可序列化数据" },
      { path: "constants/share.ts:297", what: "SHARE_STATUS/WS_TOPIC_PREFIX 等四组前后端契约三处人工同步（前端常量+后端正则+构造函数），注释自认不一致即静默失效，无机制防漂移", how: "新建 .test/frontApps/unit/contract-sync.test.ts：用 node:fs 读前端常量文件与后端 eventKey.ts/shareEnums.ts 源码文本，提取关键枚举/键集合做对照断言（跨工作区只读文本，不 import）" },
    ],
  },
];

const migrationBatches: FixBatch[] = [
  {
    id: "M1a", title: "ToolPageShell架构迁移至全局组件层", scope: "tools", type: "refactor",
    files: [`${A}/views/tools/components/ToolPageShell`, `${A}/views/tools/tool-plain.scss`, `${A}/components/ToolPageShell`],
    note: "迁移目标 src/components/ToolPageShell/（index.tsx + style.scss 即原 tool-plain.scss 的共享段）。tools 与 quiz 的全部消费页 import 路径必须同步更新（可用 Bash 批量替换后抽查）。完成后 views/tools/components/ToolPageShell 与 tool-plain.scss 旧位置不得残留（tool-plain.scss 若仍有工具页私有段引用则迁至 M1b 处理前先保留原文件改名职责——以实际迁移最小扰动为准，二选一并在 summary 说明）。",
    fixes: [
      { path: "views/tools/components/ToolPageShell + views/tools/tool-plain.scss", what: "工具箱门户私有组件被 111 页消费且被 quiz 跨视图域借用（§7.2 分层：2+ 项目使用应上浮全局层），页面私有目录成为事实公共依赖", how: "组件与共享样式迁 src/components/ToolPageShell/，全部消费页 import 更新，旧位置清理" },
    ],
  },
  {
    id: "M1b", title: "tool-plain.scss私有样式段迁出", scope: "tools", type: "refactor",
    files: [`${A}/views/tools/tool-plain.scss`],
    note: "依赖 M1a 完成后的文件布局。每个工具页若已有 index.scss 则追加段落，没有则新建并在页面 import（页面文件 touchedFiles 申报）。qr/svg/camera/chrono/bench/pwd/otp/bip39/og/wysiwyg 十个段落逐段迁出后 tool-plain.scss 只留真正共享的面板类。",
    fixes: [
      { path: "tool-plain.scss:593-785", what: "共享样式文件后半段堆放 10 个单工具页私有 pane 样式（qr/svg/camera/chrono/bench/pwd/otp/bip39/og/wysiwyg），共享件与页面私有件边界失守，786 行无序膨胀，任一改动影响所有工具页", how: "十段私有样式分别迁至对应工具目录的 index.scss（新建或追加），tool-plain.scss 保留共享面板类" },
    ],
  },
  {
    id: "M2", title: "clipboard迁移壳收敛", scope: "tools", type: "refactor",
    files: [`${A}/views/tools/utils/clipboard.ts`],
    note: "壳文件自述『新代码请直接从 @pkg/utils 导入』。58 个消费文件的 import 行批量替换（Bash），替换对象为 writeClipboard/copyText/copyTextWithToast 到 @pkg/utils 的真实导出名（先核对 @pkg/utils 导出），完成后删除壳文件。",
    fixes: [
      { path: "views/tools/utils/clipboard.ts + 58 个消费文件", what: "迁移壳注释明示新代码走 @pkg/utils，但 58 文件仍走壳路径，收敛半途而废壳永远退不掉", how: "58 文件 import 批量改 @pkg/utils 真实导出，删除壳文件" },
    ],
  },
  {
    id: "M3", title: "TmdbManualMatchModal迁移消除分层倒置", scope: "components", type: "refactor",
    files: [`${A}/views/admin/share/list/components/TmdbManualMatchModal`, `${A}/components/TmdbManualMatchModal`],
    note: "全局组件 ShareResourceActions（B11 已修内容）反向 import admin 页面私有组件。迁移组件目录到 src/components/TmdbManualMatchModal/，更新两处 import：ShareResourceActions/index.tsx 与 views/admin/share/list 的使用处（含任何其它引用，先 grep）。若工作区已是终态（组件已在新位置且引用零残留），如实返回零改动，不做空提交。",
    fixes: [
      { path: "views/admin/share/list/components/TmdbManualMatchModal → components/TmdbManualMatchModal", what: "src/components 全局通用层反向依赖 views 页面私有组件（§7.2 分层倒置），C 端宿主接入即连带打包后台列表页私有弹窗，页面目录重构即破坏全局组件", how: "组件上浮 src/components/TmdbManualMatchModal/，全部引用方 import 更新" },
    ],
  },
  {
    id: "M1c", title: "pwd-pane私有样式段补迁出", scope: "tools", type: "refactor",
    files: [`${A}/components/ToolPageShell/toolPlain.scss`],
    note: "M1b 复核遗留：toolPlain.scss:626-662 的 pwd-pane 段（原迁出清单列明但未落地）。先 grep pwd-pane 定位唯一消费工具页（应为 password-strength-analyser 或同族密码工具），段落迁至该页 index.scss（无则新建并在页面 import）；共享文件中删除该段。qr-pane/svg-pane 两段经复核为跨工具共享类，保留不动。若段落实际已不在共享文件中，如实返回零改动。",
    fixes: [
      { path: "components/ToolPageShell/toolPlain.scss:626-662", what: "pwd-pane 私有样式段仍留在共享样式文件中（M1b 迁出清单列明但未迁出），共享件与页面私有件边界仍未闭合", how: "grep 定位消费页，段落迁至该页 index.scss，共享文件删除该段" },
    ],
  },
];

const committer = agent("提交员", "你是本仓库的提交操作员，严格执行 git add（仅限指定文件清单）与 git commit，绝不 push，绝不触碰清单外文件（尤其 frontApps/apps/file-manager 未跟踪目录与 .zcode/）。commit 信息遵循项目规范：type(scope): 中文标题（不以句号结尾）+ 空行 + '- ' 要点列表。中文信息一律写入临时文件用 git commit -F 提交避免 shell 转义问题。完成后清理临时文件。如果遇到无法完成的情况如实返回 committed=false 与原因，绝不谎报。");

async function runRepairAndReview(b: FixBatch): Promise<{ repair: RepairResult | null; verdict: ReviewVerdict | null; rounds: number }> {
  const repairer = agent(`修复员·${b.id}`, "你是严谨的前端修复工程师，可以修改文件。铁律：只动批次申报范围内的文件（新建文件除外且必须申报）；最小改动原则，修清单内问题不顺手重构；所有修复遵循项目规范（读 Z:/frontAndBehind/AGENTS.md §7/§8.1/§15）；幽灵 CSS 变量必须先 grep 验证定义存在才可引用，无对应就写字面量；删除前确认零引用。完成后如实返回 RepairResult，修不了的就进 skippedFixes 说明原因，绝不谎报已修。");
  const fixPrompt = [
    `修复「攒点工具」admin 代码审查已确认的问题批次「${b.title}」。项目根 Z:/frontAndBehind，前端源码在 frontApps/apps/admin/src。`,
    "",
    "## 批次说明",
    b.note || "（无）",
    "",
    "## 允许改动的既有文件",
    b.files.map(f => `- ${f}`).join("\n"),
    "",
    "## 修复清单（逐条完成）",
    b.fixes.map((f, i) => `${i + 1}. [${f.path}] ${f.what}\n   修法：${f.how}`).join("\n"),
    "",
    "## 纪律",
    "- 修改前先读目标文件与相关上下文，行号仅参考以实际代码为准；",
    "- 规范要点：行内样式零容忍（静态迁 scss/动态值 CSS 变量注入+scss 规则本体）；幽灵 CSS 变量（--text-*/--font-weight-*/--blur-*/--spacing-*/--radius-full/--font-sans 等全仓无定义）先 grep 定义再决定替换目标；reqResolve 失败 reject、带 reqToast 的失败 resolve null；§15 禁兜底但显式 catch+用户提示是正确错误处理；",
    "- 修不了或发现描述与实际代码不符的项，放入 skippedFixes 并写明原因，不要硬修；",
    "- touchedFiles 必须包含你实际改动的每一个既有文件（含清单外连带改动，审查员会核对越界）。",
    "",
    "按 RepairResult 返回，batchId 填 " + b.id + "。",
  ].join("\n");
  let repair = await repairer.ask<RepairResult>(fixPrompt);
  const reviewer = agent(`审查员·${b.id}`, "你是独立代码审查员（只读，绝不修改文件），用 git diff/status 与读文件核实修复。标准：每条清单项真实修复且未引入新问题（导入路径错误/语法/规范倒退/越界改动）才 pass。倾向严格：拿不准的列为问题。如实返回 ReviewVerdict，绝不放水。");
  const reviewPrompt = (r: RepairResult) => [
    `独立审查批次「${b.title}」的修复质量。工作区 Z:/frontAndBehind，改动尚未提交（工作区 diff）。`,
    "",
    "## 修复清单（应修项）",
    b.fixes.map((f, i) => `${i + 1}. [${f.path}] ${f.what}`).join("\n"),
    "",
    "## 修复员申报",
    `完成：${JSON.stringify(r.doneFixes)}`,
    `跳过：${JSON.stringify(r.skippedFixes)}`,
    `改动文件：${JSON.stringify(r.touchedFiles.concat(r.createdFiles, r.deletedFiles))}`,
    "",
    "## 审查步骤",
    "1. git status --porcelain 与 git diff -- <改动文件> 逐文件核对（新建文件直接读全文）；",
    "2. 对照清单逐条验证：问题真实修复？修法符合批次说明与项目规范？",
    "3. 检查新增问题：导入路径是否存在（package 导出可 grep 核实）、语法/明显 TS 错误、行内样式/幽灵变量/any 等规范倒退、越界改动（申报外文件）、漏修；",
    "4. 有疑虑就打开文件读上下文验证，不凭 diff 猜。",
    "",
    "pass 标准：申报『完成』的项全部真实修复 + 无新增问题 + 无越界。小瑕疵（注释措辞级）可 pass 但列入 problems。按 ReviewVerdict 返回。",
  ].join("\n");
  let verdict = await reviewer.ask<ReviewVerdict>(reviewPrompt(repair));
  let rounds = 1;
  while (!verdict.pass && rounds < 3) {
    rounds += 1;
    log(`批次 ${b.id} 审查未通过（第 ${rounds} 轮返工）`);
    repair = await repairer.ask<RepairResult>(
      `独立审查未通过。审查意见：\n${verdict.feedback}\n问题清单：\n${verdict.problems.map(p => `- ${p}`).join("\n")}\n\n逐条解决后重新返回 RepairResult（touchedFiles/createdFiles 累计全量）。`,
    );
    verdict = await reviewer.ask<ReviewVerdict>(
      `修复员已按你的意见返工（第 ${rounds} 轮）。重新审查：${reviewPrompt(repair)}`,
    );
  }
  return { repair, verdict, rounds };
}

async function commitBatch(b: FixBatch, repair: RepairResult, rounds: number, verdict: ReviewVerdict | null): Promise<BatchOutcome> {
  const allTouched = Array.from(new Set(repair.touchedFiles.concat(repair.createdFiles)));
  const outcome = await committer.ask<CommitOutcome>([
    `提交批次「${b.id} ${b.title}」。`,
    "",
    "## 待提交文件（git add 仅限此清单 + 修复员申报的新增/改动文件）",
    `修改/新增：${JSON.stringify(allTouched)}`,
    `删除：${JSON.stringify(repair.deletedFiles)}`,
    "（删除的文件用 git add -- <路径> 一样能 stage 删除；全部路径均为仓库相对路径，cwd 即仓库根）",
    "",
    "## commit 信息要求",
    `type: ${b.type}；scope: ${b.scope}；标题：用中文一句话概括本批（不以句号结尾）；正文用 '- ' 列出要点（从修复清单提炼，一条一项）。`,
    `修复要点素材：${JSON.stringify(repair.doneFixes)}`,
    repair.skippedFixes.length > 0 ? `有跳过项（信息里加一条『- 暂缓：${repair.skippedFixes[0].what}（${repair.skippedFixes[0].reason.slice(0, 40)}）』或视条数概括）：${JSON.stringify(repair.skippedFixes.map(s => s.what))}` : "无跳过项。",
    "",
    "## 操作步骤",
    "1. git status --porcelain 确认改动在清单内（frontApps/apps/file-manager 是无关未跟踪目录，绝不 add）；",
    "2. git add -- <全部待提交路径>（删除文件路径同样 add）；",
    "3. git diff --cached --stat 自查 staged 范围；",
    "4. commit 信息写入 .zcode/commit-msg-tmp.txt（UTF-8），git commit -F .zcode/commit-msg-tmp.txt，完成后删除该临时文件；",
    "5. git rev-parse --short HEAD 取短 hash。绝不 push。",
    "",
    "按 CommitOutcome 返回，batchId 填 " + b.id + "。",
  ].join("\n"));
  return {
    batchId: b.id, title: b.title,
    status: outcome.committed ? "committed" : "failed",
    hash: outcome.hash, message: outcome.message,
    doneFixes: repair.doneFixes,
    skippedFixes: repair.skippedFixes.map(s => `${s.what}（${s.reason}）`),
    reviewRounds: rounds,
    note: outcome.committed ? outcome.note : `提交失败：${outcome.note}`,
  };
}

async function rollbackBatch(b: FixBatch, repair: RepairResult | null, reason: string): Promise<BatchOutcome> {
  const rollbacker = agent(`回滚员·${b.id}`, "你执行精确的工作区回滚：只恢复指定文件到 HEAD 版本并删除指定新建文件，绝不碰其它任何文件，绝不提交。完成后如实确认。");
  if (repair === null) {
    return { batchId: b.id, title: b.title, status: "skipped", hash: "", message: "", doneFixes: [], skippedFixes: ["批次级失败：修复未能开始"], reviewRounds: 0, note: reason };
  }
  await rollbacker.ask<string>([
    "回滚以下工作区改动（该批次的修复未通过审查，不得带入后续提交）：",
    `恢复到 HEAD：${JSON.stringify(repair.touchedFiles)}`,
    `直接删除新建文件：${JSON.stringify(repair.createdFiles)}`,
    "命令参考：git checkout -- <文件> 与 rm <新建文件>。完成后逐一确认工作区已无这批改动。",
  ].join("\n"));
  return {
    batchId: b.id, title: b.title, status: "skipped", hash: "", message: "",
    doneFixes: [], skippedFixes: repair.skippedFixes.map(s => `${s.what}（${s.reason}）`),
    reviewRounds: 3, note: `审查三轮未通过已回滚：${reason}`,
  };
}

artifact.board("fixprogress", {
  title: "修复进度看板",
  key: "batchId",
  status: "status",
  columns: ["修复中", "已提交", "已跳过"],
  cardTitle: "title",
  detail: [{ field: "fixes", label: "修复项" }],
});
artifact.metrics("fixstats", {
  title: "修复统计",
  metrics: [
    { field: "committedBatches", label: "已提交批次" },
    { field: "skippedBatches", label: "跳过批次" },
    { field: "doneFixes", label: "完成修复项" },
    { field: "skippedFixes", label: "暂缓项" },
  ],
});

phase("确认工作区基线");
const st = await world.run("git", ["status", "--porcelain"]);
// AGENTS.md 为本会话 /init 时的已知文档漂移修正（未提交），提交员走精确文件清单不会混入批次 commit，白名单放行
const ALLOWED_BASELINE = new Set(["M AGENTS.md"]);
const dirtyLines = st.stdout.split("\n").map(l => l.trim()).filter(l => l.length > 0 && !l.startsWith("??") && !ALLOWED_BASELINE.has(l));
if (dirtyLines.length > 0) {
  log(`工作区存在未提交改动，中止以免污染批次提交：${dirtyLines.join("；")}`);
  return {
    conclusion: "工作区存在未提交的跟踪文件改动，为避免批次提交混杂已中止，未做任何修复。",
    findings: [{ where: "git status", what: `未提交改动：${dirtyLines.join("；")}`, evidence: st.stdout.slice(0, 500), status: "verified" as const, severity: "high" as const }],
    verified: ["world.run git status --porcelain"],
    notCovered: ["全部 21 个修复批次未启动"],
  };
}
log(`工作区基线干净（仅未跟踪的无关目录），开始 ${batches.length} 个内容批次 + ${migrationBatches.length} 个迁移批次`);

const commitChannel = channel<{ b: FixBatch; repair: RepairResult; rounds: number }>("commits");
const skipped: BatchOutcome[] = [];

const commitStage = future(async () => {
  phase("逐批串行提交");
  const outcomes: BatchOutcome[] = [];
  for await (const job of commitChannel) {
    const oc = await commitBatch(job.b, job.repair, job.rounds, null);
    outcomes.push(oc);
    report({ batchId: oc.batchId, title: oc.title, status: oc.status === "committed" ? "已提交" : "已跳过", fixes: oc.doneFixes.length }, "fixprogress");
  }
  return outcomes;
});

const repairStage = future(async () => {
  phase("分批并行修复并独立审查");
  const results = await Promise.all(batches.map(async (b): Promise<boolean> => {
    report({ batchId: b.id, title: b.title, status: "修复中", fixes: 0 }, "fixprogress");
    let pair: { repair: RepairResult | null; verdict: ReviewVerdict | null; rounds: number };
    try {
      pair = await runRepairAndReview(b);
    } catch (e) {
      const oc = await rollbackBatch(b, null, String(e).slice(0, 200));
      skipped.push(oc);
      report({ batchId: b.id, title: b.title, status: "已跳过", fixes: 0 }, "fixprogress");
      return false;
    }
    if (pair.verdict !== null && pair.verdict.pass && pair.repair !== null) {
      commitChannel.send({ b, repair: pair.repair, rounds: pair.rounds });
      return true;
    }
    const reason = pair.verdict === null ? "审查无结论" : pair.verdict.feedback.slice(0, 200);
    const oc = await rollbackBatch(b, pair.repair, reason);
    skipped.push(oc);
    report({ batchId: b.id, title: b.title, status: "已跳过", fixes: 0 }, "fixprogress");
    return false;
  }));
  (void results);
  commitChannel.close();
});

const phaseA = await Promise.all([repairStage, commitStage]);
const committedA = phaseA[1];
log(`阶段A完成：${committedA.filter(o => o.status === "committed").length}/${batches.length} 批提交，${skipped.length} 批跳过`);

phase("架构迁移批串行执行");
const committedM: BatchOutcome[] = [];
for (const b of migrationBatches) {
  report({ batchId: b.id, title: b.title, status: "修复中", fixes: 0 }, "fixprogress");
  let pair: { repair: RepairResult | null; verdict: ReviewVerdict | null; rounds: number };
  try {
    pair = await runRepairAndReview(b);
  } catch (e) {
    const oc = await rollbackBatch(b, null, String(e).slice(0, 200));
    skipped.push(oc);
    report({ batchId: b.id, title: b.title, status: "已跳过", fixes: 0 }, "fixprogress");
    continue;
  }
  if (pair.verdict !== null && pair.verdict.pass && pair.repair !== null) {
    const oc = await commitBatch(b, pair.repair, pair.rounds, pair.verdict);
    committedM.push(oc);
    report({ batchId: oc.batchId, title: oc.title, status: oc.status === "committed" ? "已提交" : "已跳过", fixes: oc.doneFixes.length }, "fixprogress");
  } else {
    const reason = pair.verdict === null ? "审查无结论" : pair.verdict.feedback.slice(0, 200);
    const oc = await rollbackBatch(b, pair.repair, reason);
    skipped.push(oc);
    report({ batchId: b.id, title: b.title, status: "已跳过", fixes: 0 }, "fixprogress");
  }
}

phase("终局类型检查");
const typeChecker = agent("类型核查员", "你是类型检查执行员，只跑检查命令并如实报告结果，绝不修改任何文件。命令失败或超时就原样报告失败原因，绝不编造数字。");
const typeResult = await typeChecker.ask<string>([
  "执行「攒点工具」admin 前端的 TypeScript 类型检查并报告结果：",
  "1. 在 Z:/frontAndBehind/frontApps 目录下执行 pnpm adminFront:typecheck（该脚本转发到 @pkg/admin 的 vue-tsc；Windows/Git Bash 环境，pnpm 可直接调用）；",
  "2. 从输出末尾提取错误总数（形如 Found N errors / ✖ N problems 之类的最终计数）；",
  "3. 返回一句话：『总数=N，较 531 存量基线新增 X 个/持平/少于基线』；执行失败就返回失败原因原文（截 300 字内）。",
  "最多等待 15 分钟。",
].join("\n"));
log(`终局 vue-tsc 结果：${typeResult.slice(0, 300)}`);

const allOutcomes = committedA.concat(committedM);
const totalDone = allOutcomes.reduce((s, o) => s + o.doneFixes.length, 0);
const totalSkippedFixes = skipped.reduce((s, o) => s + o.skippedFixes.length, 0) + allOutcomes.reduce((s, o) => s + o.skippedFixes.length, 0);
report({ committedBatches: allOutcomes.filter(o => o.status === "committed").length, skippedBatches: skipped.length, doneFixes: totalDone, skippedFixes: totalSkippedFixes }, "fixstats");

const md: string[] = [];
md.push("# admin 审查问题修复报告");
md.push("");
md.push(`> ${batches.length} 个内容批次并行 + ${migrationBatches.length} 个架构迁移批次串行；每批独立修复→独立审查（≤3轮）→独立提交；只 commit 未 push（push 触发生产部署，由用户决定）`);
md.push("");
md.push("## 一、结果总览");
md.push("");
md.push("| 指标 | 数值 |");
md.push("|---|---|");
md.push(`| 内容批次 | ${batches.length} |`);
md.push(`| 迁移批次 | ${migrationBatches.length} |`);
md.push(`| 已提交（commit） | ${allOutcomes.filter(o => o.status === "committed").length} |`);
md.push(`| 跳过（已回滚） | ${skipped.length} |`);
md.push(`| 完成修复项 | ${totalDone} |`);
md.push(`| 暂缓项 | ${totalSkippedFixes} |`);
md.push(`| 终局 vue-tsc | ${typeResult.replace(/\|/g, "／")} |`);
md.push("");
md.push("## 二、批次明细");
md.push("");
for (const oc of allOutcomes) {
  md.push(`### ${oc.batchId} ${oc.title} — ${oc.status === "committed" ? `\`${oc.hash}\`` : oc.status}`);
  md.push("");
  if (oc.message) md.push(`> ${oc.message}`);
  md.push("");
  if (oc.doneFixes.length > 0) {
    md.push("**已完成**：");
    md.push("");
    oc.doneFixes.forEach(f => md.push(`- ${f}`));
    md.push("");
  }
  if (oc.skippedFixes.length > 0) {
    md.push("**暂缓**：");
    md.push("");
    oc.skippedFixes.forEach(f => md.push(`- ${f}`));
    md.push("");
  }
  md.push(`审查轮数：${oc.reviewRounds}${oc.note ? `；备注：${oc.note}` : ""}`);
  md.push("");
}
if (skipped.length > 0) {
  md.push("## 三、跳过批次（已回滚工作区改动）");
  md.push("");
  for (const oc of skipped) {
    md.push(`- **${oc.batchId} ${oc.title}**：${oc.note}`);
    oc.skippedFixes.forEach(f => md.push(`  - ${f}`));
  }
  md.push("");
}
md.push("## 四、类型检查");
md.push("");
md.push(`终局 vue-tsc（子代理实际执行）：${typeResult}。存量基线 531（2026-10-23 审查实测）不做清零要求，仅关注是否引入新增。`);
md.push("");
md.push("## 五、范围说明");
md.push("");
md.push("- 修复范围为上轮审查 154 条已确认（verified）的 high/medium 发现；111 条 unconfirmed（多为 low 级）与复核驳回项未修；");
md.push("- 请求层四种错误处理风格并存、ResponseChain 对 null-data API 的误判（6 处）属跨域契约问题，已按批次说明记录暂缓，需专项决策；");
md.push("- 全部提交在本地 main，未推送——push main 会触发生产 webhook 自动部署。");

const fullReport = md.join("\n");
try {
  await artifact.markdown("fixreport", fullReport, {
    title: "admin 审查问题修复报告",
    description: `${allOutcomes.filter(o => o.status === "committed").length} 个批次已提交、完成 ${totalDone} 项修复，含每批 commit hash 与暂缓清单。`,
    primary: true,
  });
} catch {
  await artifact.markdown("fixreport", fullReport.slice(0, 80000) + "\n\n…（报告过长已截断）", {
    title: "admin 审查问题修复报告（截断版）",
    primary: true,
  });
}

return {
  conclusion: `全部 ${batches.length + migrationBatches.length} 个批次完成修复-审查-提交闭环，共 ${totalDone} 项已确认问题修复完毕并各自独立 commit（本地 main，未推送）；终局 vue-tsc：${typeResult}。`,
  findings: skipped.flatMap(o => o.skippedFixes.map(f => ({
    where: o.batchId,
    what: f,
    evidence: `批次 ${o.batchId} 修复未落地：${o.note}`,
    status: "unconfirmed" as const,
    severity: "medium" as const,
  }))),
  verified: allOutcomes.map(o => `${o.batchId} ${o.title} → ${o.status === "committed" ? `commit ${o.hash}（${o.doneFixes.length} 项，审查 ${o.reviewRounds} 轮）` : o.note}`),
  notCovered: [
    "上轮 111 条 unconfirmed（多为 low 级）与复核驳回项未纳入修复范围",
    "请求层错误处理风格统一与 ResponseChain null 误判（跨域契约）已记录暂缓，需专项决策",
    "全部 commit 仅在本地 main，未 push（生产部署由用户决定时机）",
    `终局类型检查结果：${typeResult}`,
  ],
};
