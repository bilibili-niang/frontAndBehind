interface Issue {
  /** 仓库相对路径:行号，如 frontApps/apps/admin/src/App.tsx:42 */
  path: string;
  /** 一句话说明问题是什么（不是怎么改） */
  what: string;
  /** 支撑证据：不超过3行的关键代码原文 */
  evidence: string;
  /** high=会导致运行错误/数据错漏/强规范硬违反；medium=设计缺陷或明显可维护性损害；low=风格与次要问题 */
  severity: "high" | "medium" | "low";
  /** 问题类别，四选一 */
  category: "抽离解耦" | "代码工程化" | "设计理念" | "规范符合性";
  /** 一句话修改建议 */
  suggestion: string;
  /** 是否来自确定性文本扫描命中（此类无需人工复核） */
  deterministic: boolean;
}

interface ModuleReview {
  /** 审查组名称（原样传回） */
  group: string;
  /** 你实际逐文件读完的数量（含读过的样式文件） */
  coveredFiles: number;
  /** 本组代码总体评价（3~6句：质量印象、突出优点、突出短板） */
  summary: string;
  /** 值得肯定的设计亮点（最多5条，没有就空数组） */
  strengths: string[];
  /** 发现的问题清单 */
  issues: Issue[];
}

interface FinalIssue extends Issue {
  /** verified=独立复核确认或确定性扫描命中；unconfirmed=复核未确认或未复核；refuted=复核驳回（保留原文备查） */
  status: "verified" | "unconfirmed" | "refuted";
}

interface GroupResult {
  /** 审查组名称 */
  group: string;
  /** 覆盖文件数 */
  coveredFiles: number;
  /** 总体评价（审查员原文） */
  summary: string;
  /** 设计亮点 */
  strengths: string[];
  /** 全部问题（含复核状态标注） */
  issues: FinalIssue[];
  /** 是否执行了独立复核（无中高危语义发现时跳过） */
  reviewed: boolean;
  /** 本组审查或复核失败的说明（正常为空串） */
  note: string;
}

interface Theme {
  /** 主题标题（一句话） */
  title: string;
  /** 现象、根因、影响与治理方向，写透（5~10句） */
  detail: string;
  /** 该主题的总体严重度 */
  severity: "high" | "medium" | "low";
}

interface FinalReport {
  /** 3~5句直接回答：admin代码是否规范、抽离解耦与工程化水平、设计理念倾向 */
  conclusion: string;
  /** 跨模块系统性主题发现 */
  themes: Theme[];
}

interface CrossScan {
  /** 每个扫描模式一行的研判统计（命中数/误报数/确认违规数/说明） */
  scanLog: string[];
  /** 确认的真违规（deterministic=true） */
  issues: Issue[];
}

interface Stats {
  groups: number;
  filesCovered: number;
  filesTotal: number;
  issueTotal: number;
  verified: number;
  unconfirmed: number;
  refuted: number;
  high: number;
  medium: number;
  low: number;
}

interface ReviewGroup {
  /** 组名 */
  name: string;
  /** 待审目录清单（工作区相对路径） */
  dirs: string[];
  /** 散文件补充清单 */
  extraFiles: string[];
  /** 本组业务背景提示 */
  hint: string;
}

const TOOLS_BASE = "frontApps/apps/admin/src/views/tools";
const TOOLS_A = ["amount-to-words", "area-converter", "ascii-text-drawer", "base-converter", "base64-file-converter", "base64-string-converter", "basic-auth-generator", "bcrypt", "benchmark-builder", "bip39-generator", "camera-recorder", "case-converter", "crontab-generator", "csv-tools", "currency-converter", "data-masker", "date-converter", "device-information"];
const TOOLS_B = ["docker-run-to-docker-compose-converter", "email-normalizer", "emoji-picker", "encryption", "energy-converter", "eta-calculator", "excel-memo", "git-memo", "hash-text", "hmac-generator", "html-entities", "html-wysiwyg-editor", "http-status-codes", "iban-validator-and-parser", "image-compressor", "ipv4-address-converter", "ipv4-range-expander"];
const TOOLS_C = ["ipv4-subnet-calculator", "ipv6-ula-generator", "json-diff", "json-minify", "json-prettify", "json-to-csv", "json-to-toml", "json-to-xml", "json-to-yaml-converter", "jwt-parser", "keycode-info", "length-converter", "life-calculator", "linux-memo", "list-converter", "local-ip-address", "local-mac-address"];
const TOOLS_D = ["lorem-ipsum-generator", "mac-address-generator", "mac-address-lookup", "markdown-table-to-csv", "markdown-to-html", "martian-text-generator", "mass-converter", "math-evaluator", "mime-types", "mortgage-calculator", "numeronym-generator", "og-meta-generator", "otp-generator", "password-strength-analyser", "pdf-signature-checker", "percentage-calculator", "phone-parser-and-formatter"];
const TOOLS_E = ["ppt-memo", "qr-code-reader", "qrcode-generator", "random-port-generator", "regex-memo", "regex-tester", "roman-numeral-converter", "rsa-key-pair-generator", "safelink-decoder", "simplified-traditional-converter", "slugify-string", "sql-prettify", "string-obfuscator", "svg-placeholder-generator", "temperature-converter", "text-diff", "text-statistics"];
const TOOLS_F = ["text-to-binary", "text-to-nato-alphabet", "text-to-unicode", "time-calculator", "token-generator", "toml-to-json", "toml-to-yaml", "url-encoder", "url-parser", "user-agent-parser", "uuid-generator", "wifi-qrcode-generator", "windows-memo", "word-memo", "xml-formatter", "xml-to-json", "yaml-prettify", "yaml-to-json-converter", "yaml-to-toml"];
const toolGroup = (label: string, list: string[]): ReviewGroup => ({
  name: label,
  dirs: list.map(t => `${TOOLS_BASE}/${t}`),
  extraFiles: [],
  hint: "纯本地计算小工具（每个目录自包含，数据不出浏览器）。重点：目录内文件组织、TS 类型质量、与 tools/components 及 tools/utils 共享件的重复实现（该共享没共享）、业务逻辑或网盘逻辑混入纯工具。",
});

const groups: ReviewGroup[] = [
  {
    name: "工具箱门户与共享件",
    dirs: [`${TOOLS_BASE}/components`, `${TOOLS_BASE}/utils`],
    extraFiles: [`${TOOLS_BASE}/index.tsx`, `${TOOLS_BASE}/index.scss`, `${TOOLS_BASE}/tool-plain.scss`],
    hint: "工具箱门户（TOOL_REGISTRY 注册表模式，AGENTS.md §17.20）与工具间共享组件/工具函数。重点：注册表与外壳的设计质量、共享件抽象是否干净、是否被各工具目录重复实现。",
  },
  toolGroup("工具箱A组·数值与进制转换", TOOLS_A),
  toolGroup("工具箱B组·格式转换与安全", TOOLS_B),
  toolGroup("工具箱C组·JSON与网络工具", TOOLS_C),
  toolGroup("工具箱D组·文本与生成器", TOOLS_D),
  toolGroup("工具箱E组·编解码与正则", TOOLS_E),
  toolGroup("工具箱F组·格式化与杂项", TOOLS_F),
  {
    name: "admin后台管理",
    dirs: ["frontApps/apps/admin/src/views/admin"],
    extraFiles: [],
    hint: "B 端后台管理页（定时任务 cron / 资源条目管理 share / 资源健康 shareHealth）。标准管理界面，规范从严：重点核对 SearchTable/useSearchTable/useTableAction/useModal 体系用法是否正确（AGENTS.md §17.2/17.3/17.10），表格高度链、WS 任务订阅与安全超时模式。",
  },
  {
    name: "share资源广场C端",
    dirs: ["frontApps/apps/admin/src/views/share"],
    extraFiles: [],
    hint: "C 端消费者页面（资源广场/作品/详情/排行/搜索 + useQuarkPlay 播放）。体验优先（AGENTS.md §2），视觉丰富与动效不是违规；重点看组件复用度、状态管理清晰度、WS 异步任务订阅模式（§17.2）与性能陷阱。",
  },
  {
    name: "workflow工作流编排",
    dirs: ["frontApps/apps/admin/src/views/workflow"],
    extraFiles: [],
    hint: "工作流编排平台前端（列表/画布编辑器/运行记录/运行详情/模板）。复杂交互页面，重点：画布编辑器状态管理是否失控、composables 抽离质量、实时续播的数据流清晰度、组件超1000行未拆（§7.5）。",
  },
  {
    name: "setting与weather",
    dirs: ["frontApps/apps/admin/src/views/setting", "frontApps/apps/admin/src/views/weather"],
    extraFiles: [],
    hint: "设置页与天气页。重点：设置项与全局 store 的同步方式、外部 API 调用是否走后端代理（§17.14：外部请求应后端代发）、组件抽离合理性。",
  },
  {
    name: "blog装修权限节日",
    dirs: ["frontApps/apps/admin/src/views/blog", "frontApps/apps/admin/src/views/decoration", "frontApps/apps/admin/src/views/permission", "frontApps/apps/admin/src/views/holiday"],
    extraFiles: [],
    hint: "博客（detail/edit/manage，Tiptap 编辑器）/装修/权限/节日页。重点：编辑器集成的职责边界、权限页面与路由权限指令（@pkg/core）的配合、组件抽离与重复代码。",
  },
  {
    name: "零散页面",
    dirs: ["frontApps/apps/admin/src/views/ai-quiz", "frontApps/apps/admin/src/views/auth", "frontApps/apps/admin/src/views/car3d", "frontApps/apps/admin/src/views/error", "frontApps/apps/admin/src/views/history", "frontApps/apps/admin/src/views/home", "frontApps/apps/admin/src/views/landing", "frontApps/apps/admin/src/views/quiz", "frontApps/apps/admin/src/views/welcome", "frontApps/apps/admin/src/views/test"],
    extraFiles: [],
    hint: "登录/错误页/首页/landing 门面/播放历史/3D 车/ai-quiz/quiz/welcome/test。landing/home 是 C 端门面（体验优先）；test 目录要评估其存在是否合理（生产环境该不该保留、是否该进 .test/ 体系 §10.1）；demo 性质的页面指出归属建议。",
  },
  {
    name: "api与服务层",
    dirs: ["frontApps/apps/admin/src/api", "frontApps/apps/admin/src/services", "frontApps/apps/admin/src/utils"],
    extraFiles: [],
    hint: "API 请求层组织（§17.12：模块化目录、api/index.ts 聚合导出、ResponseData 类型）。重点：类型定义质量、reqToast/reqResolve 用法一致性（§7.7，禁止 successMsg 空串）、双 token 处理、模块导出组织的混乱度（§17.12 指出目前聚合导出不完整）。",
  },
  {
    name: "全局组件",
    dirs: ["frontApps/apps/admin/src/components"],
    extraFiles: [],
    hint: "全局公共组件层。抽离解耦的审查重点：组件是否真正通用化（业务语义是否泄漏进通用层）、props 设计、与 @pkg/ui/@pkg/core 的职责边界（§7.2 阈值：无业务 UI 应下沉 @pkg/ui、业务通用应下沉 @pkg/core）。",
  },
  {
    name: "状态与组合式函数",
    dirs: ["frontApps/apps/admin/src/composables", "frontApps/apps/admin/src/store", "frontApps/apps/admin/src/stores", "frontApps/apps/admin/src/constants"],
    extraFiles: [],
    hint: "组合式函数与状态层。重点：store 与 stores 两目录并存的合理性（疑似历史分裂，评估是否该合并）、composables 的复用性与职责单一性、常量组织（§17.13：share 状态枚举前后端两处人工同步的脆弱性）、authFlow 登录流（§17.7）。",
  },
  {
    name: "路由布局与入口",
    dirs: ["frontApps/apps/admin/src/router", "frontApps/apps/admin/src/layouts", "frontApps/apps/admin/src/setup", "frontApps/apps/admin/src/types", "frontApps/apps/admin/src/styles"],
    extraFiles: ["frontApps/apps/admin/src/App.tsx", "frontApps/apps/admin/src/main.ts"],
    hint: "路由自动注册（routeMeta 模式 §17.1）/布局骨架/入口/全局样式（design-tokens）。重点：routeMeta 自动收集机制健壮性、布局高度链稳定性（§17.18）、移动端断点 768 的落地、design-tokens 完整性与幽灵变量（§17.14：var(--ease-out) 等全仓无定义）。",
  },
];

// 探测 files.glob 的工作区根：命中 "App.tsx" 无仓库前缀 → 根是 admin 的 src；带 frontApps/ 前缀 → 根是仓库根
const SRC_PREFIX = "frontApps/apps/admin/src/";
let globRootIsSrc = true;
try {
  const probe = await files.glob("**/App.tsx");
  if (probe.some(p => p.startsWith(SRC_PREFIX))) globRootIsSrc = false;
} catch {
  log("根探测失败，按 src 根语义处理");
}

// 全量清单只拉 admin src 一层，量级安全；组分配靠剥前缀的目录匹配，避开目录级 glob 语义的不确定性
const allFiles = await files.glob(globRootIsSrc ? "**/*" : SRC_PREFIX + "**/*");
log(`全量清单：${allFiles.length} 个路径（glob 根 = ${globRootIsSrc ? "admin/src" : "仓库根"}）`);

const stripSrc = (p: string) => (globRootIsSrc ? p.slice(SRC_PREFIX.length) : p);

async function groupFiles(g: ReviewGroup): Promise<string[]> {
  const extraSet = new Set(g.extraFiles.map(stripSrc));
  const dirPrefixes = g.dirs.map(d => stripSrc(d) + "/");
  return allFiles
    .filter(p => /\.(tsx?|vue|scss)$/.test(p))
    .filter(p => extraSet.has(p) || dirPrefixes.some(pre => p.startsWith(pre)))
    .sort();
}

log(`共 ${groups.length} 个审查组，正在盘点各组源码文件清单…`);
const fileLists = await Promise.all(groups.map(groupFiles));
const filesTotal = fileLists.flat().length;
const perGroupCounts = groups.map((g, i) => `${g.name}:${fileLists[i].length}`).join("，");
log(`盘点完成：${filesTotal} 个源码文件（tsx/ts/vue/scss）｜各组：${perGroupCounts}`);

let headHash = "unknown";
let headDate = "未知";
try {
  const head = await git.log(1);
  headHash = head[0].hash.slice(0, 10);
  headDate = head[0].date;
} catch {
  log("未能读取 git 提交信息，报告将不含基点 commit");
}
log(`审查基点：commit ${headHash}（${headDate}）`);

const SCAN_GLOB = globRootIsSrc ? "**" : SRC_PREFIX + "**";
const patterns: { name: string; regex: string }[] = [
  { name: "直接导入ant-design-vue（禁止）", regex: "from ['\"]ant-design-vue" },
  { name: "@pkg深路径导入（禁止）", regex: "@pkg/[a-zA-Z-]+/src/" },
  { name: "模板行内样式style=（禁止）", regex: "[^:-]style=\"" },
  { name: "绑定行内样式:style=（禁止）", regex: ":style=\"" },
  { name: "tsx行内样式style={{（禁止）", regex: "style=\\{\\{" },
  { name: "rgba(var(--x))形态（禁止）", regex: "rgba\\(var\\(--" },
  { name: "原生toLocaleString（时区口径违规）", regex: "toLocaleString" },
  { name: "reqToast空successMsg（误用）", regex: "successMsg:\\s*''" },
  { name: "customRequest（SearchTable禁用）", regex: "customRequest" },
  { name: "antd原始标签（禁止）", regex: "<a-[a-z]+" },
  { name: "bodyStyle/listStyle（行内样式变体）", regex: "(bodyStyle|listStyle)" },
];
const scanLines: string[] = [];
const scanSummary: string[] = [];
log(`横切确定性扫描：${patterns.length} 个规范硬约束模式…`);
for (const p of patterns) {
  try {
    const hits = await files.grep(p.regex, SCAN_GLOB);
    scanSummary.push(`${p.name}: 命中 ${hits.length} 行`);
    const capped = hits.slice(0, 200);
    if (hits.length > 200) scanSummary.push(`（${p.name} 超过200行已截断，研判员可自行复查）`);
    for (const h of capped) scanLines.push(`[${p.name}] ${h.path}:${h.line}: ${h.text.trim().slice(0, 200)}`);
  } catch (e) {
    scanSummary.push(`${p.name}: 扫描失败（${String(e).slice(0, 120)}），交由研判员自行复查`);
  }
}
log(`扫描完成：累计命中 ${scanLines.length} 行`);

artifact.board("progress", {
  title: "审查进度看板",
  key: "group",
  status: "status",
  columns: ["已审查", "已复核"],
  cardTitle: "group",
  detail: [{ field: "issues", label: "问题数" }],
});
artifact.metrics("stats", {
  title: "发现统计",
  metrics: [
    { field: "issueTotal", label: "问题总数" },
    { field: "verified", label: "已确认" },
    { field: "high", label: "高危" },
    { field: "medium", label: "中危" },
    { field: "low", label: "低危" },
  ],
});

const crossFuture = future(async () => {
  phase("横切扫描研判");
  const analyst = agent("规范研判员", "你是规范符合性研判员，只读分析、绝不修改任何文件。判断必须有据可查，拿不准就如实标注；无法完成就如实说明，绝不编造结果。");
  return await analyst.ask<CrossScan>(
    `你是规范符合性研判员。下面是对 frontApps/apps/admin/src 的确定性文本扫描命中（模式名标注在行首，格式 [模式] path:line: 代码原文）。

任务：逐条判断是否真违规。判断依据：
1. 项目强约束见 Z:/frontAndBehind/AGENTS.md §7（可自行打开核对）；
2. 注释/字符串/类型声明中出现的不算违规；
3. 品牌色与装饰性渐变的硬编码色值允许保留（品牌色例外），业务 UI 功能色硬编码算违规——本扫描未含色值模式，如遇相关内容按此口径；
4. frontApps/packages 本地 fork 包内的引用不算（扫描已限定 admin/src，理论上不涉及）。

要求：
- 误报的丢弃并在 scanLog 里写明误报数与典型误报原因；
- 真违规输出 issues（deterministic 一律 true；severity 按强规范硬违反=high、明显违规=medium、轻微=low；category 一律 "规范符合性"；evidence 引用命中行原文）；
- 某模式命中被截断时可用自己的搜索工具复查该模式并补全结论；
- scanLog 每个扫描模式一行：命中数/误报数/确认违规数/说明。

命中数据（共 ${scanLines.length} 行）：
${scanLines.join("\n")}

扫描统计：${scanSummary.join("；")}`,
  );
});

const modulesFuture = future(async () => {
  phase("逐模块审查并独立复核");
  const runGroup = async (g: ReviewGroup, fileList: string[]): Promise<GroupResult> => {
    if (fileList.length === 0) {
      return { group: g.name, coveredFiles: 0, summary: "", strengths: [], issues: [], reviewed: false, note: "组内未发现源码文件，已跳过" };
    }
    const reviewer = agent(`审查员·${g.name}`, "你是严格而公正的资深前端架构审查专家，只读分析、绝不修改任何文件。所有结论必须基于你亲自读到的代码并给出真实证据，禁止臆测；无法完成的就如实说明，绝不编造结果。");
    const prompt = [
      `审查「攒点工具」admin 应用中「${g.name}」部分的代码质量。项目根 Z:/frontAndBehind，审查对象是 frontApps/apps/admin（B+C 混合单应用）。`,
      "",
      "## 第一步：读规范",
      "读 Z:/frontAndBehind/AGENTS.md 的 §2（项目定位）与 §7（前端核心规则强约束），§17 按需查阅（17.1 路由元数据 / 17.2 WS任务 / 17.7 请求层 / 17.10 useModal / 17.14 环境坑 / 17.16 组件坑）。",
      "",
      "## 本组业务背景",
      g.hint,
      "",
      `## 审查范围（逐文件全部读完，共 ${fileList.length} 个；路径相对 frontApps/apps/admin/src，完整路径 = Z:/frontAndBehind/frontApps/apps/admin/src/ + 相对路径）`,
      fileList.map(f => `- ${f}`).join("\n"),
      "",
      "## 审查维度",
      "1. 抽离解耦：重复代码应抽未抽（3+ 页面复用应进 @pkg/core，2+ 项目应进 @pkg/ui，见 §7.2）、单文件超1000行未拆（§7.5）、职责混杂、状态提升不当、props 钻透、循环依赖；",
      "2. 代码工程化：TS 类型质量（any 滥用、无意义断言、缺失类型）、错误处理一致性（reqResolve/reqToast 用法 §7.7、Promise 未捕获）、API 层组织（§17.12）、常量与枚举管理（§17.13）、命名一致性（组件 PascalCase、禁止 kebab-case 标签）、文件组织（组件=目录/index.vue+index.scss）；",
      "3. 设计理念：分层合理性（视图/状态/服务边界）、关注点分离、数据流清晰度、可测试性、可维护性陷阱、过度设计或设计不足；",
      "4. 规范符合性（违反即报）：@pkg 深路径导入、直接 import ant-design-vue、行内样式、rgba(var(--x)) 形态、h() 渲染 DOM、.vue 中写具体样式（只允许 @import './index.scss'）、按钮 emoji、transition 里用 var(--ease-out) 等幽灵变量（§17.14）。",
      "",
      "## 纪律",
      "- 每条 issue 必须给 path:line 与不超过3行的真实代码证据，禁止臆测；",
      "- coveredFiles 填你实际读完的文件数，没读完就如实填实际数；",
      "- severity 标准：high=会致运行错误/数据错漏/强规范硬违反；medium=设计缺陷或明显可维护性损害；low=风格与次要问题；",
      "- C 端页面样式丰富不是问题，重复造轮子和状态混乱才是；不要把 C 端体验优先（§2）误报为违规；",
      "- 没有问题的方面不要硬凑 issue，亮点如实写进 strengths。",
      "",
      `按 ModuleReview 结构返回，group 字段填「${g.name}」。`,
    ].join("\n");
    let review: ModuleReview;
    try {
      review = await reviewer.ask<ModuleReview>(prompt);
    } catch (e) {
      report({ group: g.name, status: "审查失败", issues: 0 }, "progress");
      return { group: g.name, coveredFiles: 0, summary: "", strengths: [], issues: [], reviewed: false, note: `审查子代理失败：${String(e).slice(0, 200)}` };
    }
    report({ group: g.name, status: "已审查", issues: review.issues.length }, "progress");
    const toConfirm = review.issues.filter(i => i.severity !== "low" && !i.deterministic);
    let issues: FinalIssue[];
    let reviewed = false;
    let note = "";
    if (toConfirm.length > 0) {
      const confirmer = agent(`复核员·${g.name}`, "你是怀疑主义的独立复核者，从未参与审查，从零开始核实他人的发现。只读分析、绝不修改任何文件。证明不了的一律不确认；无法完成就如实说明，绝不编造结果。");
      try {
        issues = await confirmer.ask<FinalIssue[]>(
          `下面是另一位审查员对「${g.name}」提出的问题清单（JSON）。清单中的 path 相对 frontApps/apps/admin/src（完整路径 = Z:/frontAndBehind/frontApps/apps/admin/src/ + path，个别 path 若已带仓库前缀则直接使用）。逐条打开 path 对应文件核对：
1. 问题是否真实存在（证据行是否存在、语义是否符合描述）；
2. severity 是否恰当（high=致运行错误/数据错漏/强规范硬违反；medium=设计缺陷或明显可维护性损害；low=风格次要）；
3. 倾向怀疑主义：证据不足就 refuted（保留原 what/evidence），拿不准就 unconfirmed；
4. severity 判错或描述有偏差时修正为合理值并在原字段上调整（状态标 verified）。
不要修改任何文件。low 级发现无需复核，原样保留并标 unconfirmed。
返回 FinalIssue[]：包含全部条目（含 low 与被驳回的），条目数量与输入一致，每条补 status 字段。

问题清单：
${JSON.stringify(review.issues)}`,
        );
        reviewed = true;
      } catch (e) {
        issues = review.issues.map(i => ({ ...i, status: "unconfirmed" as const }));
        note = `复核子代理失败，全部标注未确认：${String(e).slice(0, 200)}`;
      }
    } else {
      issues = review.issues.map(i => ({ ...i, status: i.deterministic ? ("verified" as const) : ("unconfirmed" as const) }));
    }
    report({ group: g.name, status: "已复核", issues: issues.filter(i => i.status === "verified").length }, "progress");
    return { group: g.name, coveredFiles: review.coveredFiles, summary: review.summary, strengths: review.strengths, issues, reviewed, note };
  };
  return await Promise.all(groups.map((g, idx) => runGroup(g, fileLists[idx])));
});

const crossAndResults = await Promise.all([crossFuture, modulesFuture]);
const cross = crossAndResults[0];
const results = crossAndResults[1];

const allIssues: FinalIssue[] = [...results.flatMap(r => r.issues), ...cross.issues.map(i => ({ ...i, status: "verified" as const }))];
const rank: Record<string, number> = { high: 0, medium: 1, low: 2 };
allIssues.sort((a, b) => rank[a.severity] - rank[b.severity]);
const finalStats: Stats = {
  groups: results.length + 1,
  filesCovered: results.reduce((s, r) => s + r.coveredFiles, 0),
  filesTotal,
  issueTotal: allIssues.length,
  verified: allIssues.filter(i => i.status === "verified").length,
  unconfirmed: allIssues.filter(i => i.status === "unconfirmed").length,
  refuted: allIssues.filter(i => i.status === "refuted").length,
  high: allIssues.filter(i => i.severity === "high").length,
  medium: allIssues.filter(i => i.severity === "medium").length,
  low: allIssues.filter(i => i.severity === "low").length,
};
log(`全部 ${results.length} 组审查完成：原始发现 ${allIssues.length} 条（确认 ${finalStats.verified} / 未确认 ${finalStats.unconfirmed} / 驳回 ${finalStats.refuted}）`);

phase("汇总综合评价并产出报告");
const synthesizer = agent("汇总主笔", "你是本次代码审查的主笔与技术评审负责人，只读分析、绝不修改任何文件。综合评价必须有数据与事实支撑，拿不准的亲自读代码核实；无法完成就如实说明，绝不编造结果。");
const synthesis = await synthesizer.ask<FinalReport>(
  `你是本次「攒点工具」admin 代码规范审查的主笔。${results.length} 个审查组的结果（每组的 summary/strengths/issues，issues 已含独立复核 status）+ 横切扫描研判结论都在下面的 JSON 里。

任务（只做横向综合，不要复述逐组明细——明细由系统直接拼入报告）：
1. conclusion：3~5 句，直接回答用户的问题——admin 项目代码是否规范？抽离解耦做得如何？工程化水平如何？设计理念有什么系统性倾向？要有判断、有数据支撑。
2. themes：提炼跨模块的系统性主题发现（4~10 条）。每条写清楚：现象（哪些组/文件反复出现同类问题）、根因、影响、治理方向（可执行）。至少各覆盖：抽离解耦、代码工程化、设计理念维度一条以上。写透，不写空话；需要核实某主题时可自行打开相关文件（只读）。

数据：
${JSON.stringify({ groups: results, crossScan: cross })}

按 FinalReport 结构返回。`,
);

const cell = (s: string) => s.replace(/\|/g, "／").replace(/\n/g, " ");
const md: string[] = [];
md.push("# admin 代码规范综合审查报告");
md.push("");
md.push(`> 基点 commit：\`${headHash}\`（${headDate}）｜ 覆盖 ${finalStats.filesCovered}/${finalStats.filesTotal} 个源码文件（tsx/ts/vue/scss）｜ ${results.length} 个审查组 ×（独立审查 + 独立复核）+ 横切确定性扫描`);
md.push("");
md.push("## 一、总结论");
md.push("");
md.push(synthesis.conclusion);
md.push("");
md.push("## 二、统计");
md.push("");
md.push("| 问题总数 | 已确认 | 未确认 | 复核驳回 | 高危 | 中危 | 低危 |");
md.push("|---|---|---|---|---|---|---|");
md.push(`| ${finalStats.issueTotal} | ${finalStats.verified} | ${finalStats.unconfirmed} | ${finalStats.refuted} | ${finalStats.high} | ${finalStats.medium} | ${finalStats.low} |`);
md.push("");
md.push("## 三、主题级发现（设计理念与系统性模式）");
md.push("");
synthesis.themes.forEach((t, i) => {
  md.push(`### 3.${i + 1} ${t.title}（${t.severity}）`);
  md.push("");
  md.push(t.detail);
  md.push("");
});
md.push("## 四、各组审查明细");
md.push("");
for (const r of results) {
  md.push(`### ${r.group}`);
  md.push("");
  md.push(r.summary + (r.note ? `（注意：${r.note}）` : ""));
  if (r.strengths.length > 0) {
    md.push("");
    md.push("**亮点**：");
    r.strengths.forEach(s => md.push(`- ${s}`));
  }
  md.push("");
  md.push(`覆盖 ${r.coveredFiles} 个文件；发现 ${r.issues.length} 条（确认 ${r.issues.filter(i => i.status === "verified").length}）。`);
  if (r.issues.length > 0) {
    md.push("");
    md.push("| 位置 | 问题 | 类别 | 严重度 | 复核 | 建议 |");
    md.push("|---|---|---|---|---|---|");
    for (const i of r.issues) md.push(`| ${cell(i.path)} | ${cell(i.what)} | ${i.category} | ${i.severity} | ${i.status} | ${cell(i.suggestion)} |`);
  }
  md.push("");
}
md.push("## 五、横切确定性扫描（规范硬约束）");
md.push("");
md.push("扫描模式统计：");
md.push("");
md.push("```text");
cross.scanLog.forEach(l => md.push(l));
md.push("```");
md.push("");
if (cross.issues.length > 0) {
  md.push("确认的真违规：");
  md.push("");
  md.push("| 位置 | 问题 | 严重度 | 建议 |");
  md.push("|---|---|---|---|");
  for (const i of cross.issues) md.push(`| ${cell(i.path)} | ${cell(i.what)} | ${i.severity} | ${cell(i.suggestion)} |`);
} else {
  md.push("未发现真违规。");
}
md.push("");
md.push("## 六、快速整改清单（高危且已确认）");
md.push("");
const quick = allIssues.filter(i => i.severity === "high" && i.status === "verified").slice(0, 30);
if (quick.length === 0) {
  md.push("无高危已确认问题。");
} else {
  quick.forEach((i, n) => md.push(`${n + 1}. **${i.path}** — ${i.what}（建议：${i.suggestion}）`));
}
md.push("");
md.push("---");
md.push("");
md.push("*说明：status 含义——verified=独立复核确认或确定性扫描命中；unconfirmed=复核未确认或未复核（low 级不做复核）；refuted=复核驳回（保留备查）。每条问题的代码级证据（evidence）见工作流运行结果。*");

const fullReport = md.join("\n");
try {
  await artifact.markdown("report", fullReport, {
    title: "admin 代码规范综合审查报告",
    description: `${results.length + 1} 个审查视角覆盖 ${finalStats.filesCovered} 个文件，含主题级分析、分组明细与整改清单。`,
    primary: true,
  });
} catch {
  await artifact.markdown("report", fullReport.slice(0, 80000) + "\n\n…（报告过长已截断，完整明细见工作流运行结果）", {
    title: "admin 代码规范综合审查报告（截断版）",
    description: "完整报告超出单卡片容量，此为前半部分。",
    primary: true,
  });
}
report(finalStats, "stats");

return {
  conclusion: synthesis.conclusion,
  findings: allIssues.filter(i => i.severity !== "low").map(i => ({
    where: i.path,
    what: i.what,
    evidence: i.evidence,
    status: i.status === "verified" ? ("verified" as const) : ("unconfirmed" as const),
    severity: i.severity,
  })),
  verified: [
    `${results.length} 个审查组 × 独立审查员逐文件阅读（覆盖 ${finalStats.filesCovered}/${filesTotal} 个源码文件），每组独立命名子代理互不见对方上下文`,
    `中高危语义发现全部交由未参与审查的独立复核员逐条对照代码验证（${results.filter(r => r.reviewed).length} 组执行了复核）`,
    `横切确定性扫描：files.grep 执行 ${patterns.length} 个规范硬约束模式（ant-design-vue 直接导入/深路径/行内样式/rgba(var(--x))/toLocaleString/reqToast 空successMsg/customRequest/antd原始标签/bodyStyle 等），命中 ${scanLines.length} 行交研判员逐条过滤误报`,
    `审查基点：commit ${headHash}（${headDate}）`,
  ],
  notCovered: [
    "vue-tsc 类型检查未执行（项目约定不默认跑，存量 531 错误为 2026-10-23 已知基线）",
    "运行时行为与浏览器视觉体验未验证（纯静态审查）；C 端动效手感需人工浏览器验收",
    "frontApps/packages/*（@pkg/ui、@pkg/core 等公共包）不在本次审查范围——审查对象是 apps/admin 本身",
    "low 级发现未做独立复核（成本权衡），全部标注 unconfirmed 供人工参考",
  ],
};
