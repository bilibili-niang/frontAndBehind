interface FixItem {
  /** 修复点位置或主题 */
  path: string;
  /** 问题/任务描述（基于 2026-11-04 方案文档与实测证据） */
  what: string;
  /** 修复方向（可按实际代码调整，不得偏离问题本质） */
  how: string;
}

interface FixBatch {
  id: string;
  title: string;
  scope: string;
  type: string;
  /** 本批允许改动的文件/目录（新建文件需在 RepairResult.createdFiles 申报） */
  files: string[];
  fixes: FixItem[];
  note: string;
}

interface RepairResult {
  batchId: string;
  doneFixes: string[];
  skippedFixes: { what: string; reason: string }[];
  touchedFiles: string[];
  createdFiles: string[];
  deletedFiles: string[];
  summary: string;
}

interface ReviewVerdict {
  pass: boolean;
  feedback: string;
  problems: string[];
}

interface CommitOutcome {
  batchId: string;
  committed: boolean;
  hash: string;
  message: string;
  note: string;
}

interface BatchOutcome {
  batchId: string;
  title: string;
  status: string;
  hash: string;
  message: string;
  doneFixes: string[];
  skippedFixes: string[];
  reviewRounds: number;
  note: string;
}

const FB = "frontApps/apps/admin/src";
const BK = "backend/apps/crossPlatformBackend/src";
const PKG = "frontApps/packages";

const batchesA: FixBatch[] = [
  {
    id: "C01", title: "TS2307真bug·memo工具路径修复", scope: "tools", type: "fix",
    files: [`${FB}/views/tools/excel-memo/data.ts`, `${FB}/views/tools/git-memo/data.ts`, `${FB}/views/tools/http-status-codes/data.ts`, `${FB}/views/tools/linux-memo/data.ts`, `${FB}/views/tools/local-mac-address/data.ts`, `${FB}/views/tools/mime-types/data.ts`, `${FB}/views/tools/ppt-memo/data.ts`, `${FB}/views/tools/regex-memo/data.ts`, `${FB}/views/tools/windows-memo/data.ts`, `${FB}/views/tools/word-memo/data.ts`],
    note: "组件实存于 views/tools/components/ContentMemoShell/index.tsx，仅相对路径层级错误。",
    fixes: [
      { path: "9 个 memo 工具 data.ts:2", what: "vue-tsc TS2307：Cannot find module '../../components/ContentMemoShell/index'——组件实存于 views/tools/components/ContentMemoShell/，data.ts 位于 views/tools/<tool>/data.ts，../../ 会解析到 views/ 层导致找不到", how: "import 路径 ../../components/ContentMemoShell/index 改为 ../components/ContentMemoShell/index" },
    ],
  },
  {
    id: "C02", title: "共享契约包建立与六组契约迁移", scope: "contracts,backend,config", type: "refactor",
    files: ["shared/", `${BK}/config/shareEnums.ts`, `${BK}/config/blogEnums.ts`, `${BK}/config/workflowEnums.ts`, `${BK}/realtime/eventKey.ts`, "backend/apps/crossPlatformBackend/package.json", `${PKG}/config/`, `${FB}/constants/share.ts`, `${FB}/constants/blog.ts`, `${FB}/constants/workflow.ts`, `${FB}/package.json`, ".test/frontApps/unit/contract-sync.test.ts"],
    note: "方案文档 .docs/11-04/前后端契约治理与薄弱点修复方案.md §2.2 方案B（已实测 link: + frozen-lockfile 可行）。原则：共享包只放纯数据（as const 字面值 + typeof 派生类型 + WS 前缀/phase + buildEventKey 纯函数），展示用 LABELS/META 留各端；两端常量文件改 re-export 维持既有导入路径全仓零改动。link 路径深度：backend/apps/crossPlatformBackend 与 frontApps/packages/config、frontApps/apps/admin 均为 ../../../shared/contracts。完成后必须实测：frontApps 与 backend 各自 pnpm install 建立 symlink；跑 admin typecheck 与 backend typecheck 对比无新增；admin vitest 跑 .test/frontApps/unit/ 全绿。shared/ 目录也要加入两 workspace 可见的物理路径（git 仓库内即可，link 指向仓库内相对路径）。",
    fixes: [
      { path: "shared/contracts（新建）", what: "前后端 6 组契约（SHARE_STATUS/SHARE_SOURCE_TYPE/LINK_STATUS/REPORT_TYPE/REPORT_STATUS/BLOG_CATEGORIES + SHARE_PLATFORMS 平台键列表 + WORKFLOW 运行态枚举 + WS topic 前缀与 phase 类型）各自在三处字面重复人工同步，注释自认不一致即静默失效", how: "建 shared/contracts 包（package.json name=@zandian/contracts main=src/index.ts），契约按域分文件以 as const 定义 + typeof 派生类型 + buildEventKey 纯函数；字面值以后端现行值为准（两端已核实一致）；WS_EVENT 收录后端 eventKey.ts 全部 9 种前缀（含前端缺失的 excel-import/item-enrich/meta-enrich/pan-crawl/workflow:run/user-message）" },
      { path: "backend config/shareEnums.ts 等", what: "后端枚举文件与前端三处人工同步", how: "枚举值改从 @zandian/contracts import 并 re-export（ShareStatus 等类型、LABELS 展示映射留后端派生），下游 import 路径零改动" },
      { path: "backend realtime/eventKey.ts", what: "9 种 eventKey 的前缀字面值在正则与构造函数中双份重复", how: "前缀改从 WS_EVENT 常量派生正则字符串与构造函数（如 new RegExp(`^${WS_EVENT.SHARE_LINK_CHECK}:([a-zA-Z0-9_-]+):(progress|finished)$`)），消灭字面重复；isAllowedEventKey/parseEventKey 行为不变" },
      { path: "frontApps constants/share.ts 等 + packages/config", what: "前端常量文件与 @pkg/config 的 LINK_STATUS/PLATFORM 键列表为前端侧重复真源", how: "constants/share.ts、blog.ts、workflow.ts 与 @pkg/config 的对应导出改为从 @zandian/contracts re-export（展示用 LABELS/META/TAG 派生留在前端），全仓既有导入路径零改动" },
      { path: "两端 package.json + .test/frontApps/unit/contract-sync.test.ts", what: "跨 workspace 无物理共享手段；B18 对照测试在共享包落地后失去防漂移意义", how: "三处 package.json 加 link: 依赖；contract-sync 测试改造为共享包冒烟断言（两端 re-export 链路有效、关键枚举值正确），并实测 frontApps 与 backend 的 pnpm install --frozen-lockfile 后 symlink 存在、两端 typecheck 无新增、vitest 全绿" },
    ],
  },
  {
    id: "C05", title: "ResponseChain null误判修复", scope: "utils", type: "fix",
    files: [`${PKG}/utils/src/requestResponseProcess.ts`],
    note: "公共包改动遵循 §9/§12 纪律：不改 ReqResolveResult/reqToast 对外签名。行为变化：后端 success=true+data=null 的响应从「误判失败」修正为「成功拿 null data」——6 个 ReqResolveResult<null> API 的调用方适配已列入 C03 批（阶段B），本批只改语义，不碰 admin。改完跑 @pkg/utils 自身测试（如有）与 admin typecheck 对比无新增。",
    fixes: [
      { path: "requestResponseProcess.ts:104 isSuccess", what: "isSuccess() 判 data !== null：后端 success=true+data=null（删除类/无返回体接口的正常响应）被误判为失败；:164 resolve(new ResponseChain(res.data ?? null)) 使该场景必然发生；:110 ok() 同病", how: "ResponseChain 构造时记录 success 布尔（来自 res.success），isSuccess()/ok() 改为按 error===null && success!==false 判定（不再依赖 data 非空）；同步修正 :164 的 res.data ?? null as any（去 as any，类型化）；更新相关 JSDoc 与失败语义注释" },
    ],
  },
  {
    id: "C06", title: "store双目录合并", scope: "car3d", type: "refactor",
    files: [`${FB}/stores/car3d/`, `${FB}/store/`, `${FB}/components/car3d/`, `${FB}/composables/car3d/`, `${FB}/views/car3d/index.tsx`],
    note: "纯 import 路径迁移 + 目录合并，不改任何 store 内部逻辑。迁移用 git mv 保留历史。",
    fixes: [
      { path: "stores/car3d → store/car3d", what: "store/（auth/message/pan-crawl/share 四个全局域）与 stores/（仅 car3d 子域 5 文件）单复数双目录并存，命名分裂", how: "stores/car3d 整目录迁入 store/car3d（git mv），components/car3d（约10文件）、composables/car3d（约4文件）、views/car3d 的 '@/stores/car3d' import 全部改为 '@/store/car3d'，删除空 stores/ 目录；迁移后 grep '@/stores/' 零残留" },
    ],
  },
];

const batchesB: FixBatch[] = [
  {
    id: "C03", title: "请求层错误处理统一", scope: "api", type: "refactor",
    files: [`${FB}/api/`, `${FB}/views/quiz/`, `${FB}/views/history/`, `${FB}/views/admin/share/items/`, `${FB}/views/share/useQuarkPlay.tsx`, `${FB}/views/share/detail/`, `${FB}/views/share/work/`, `${FB}/views/setting/profile/`, `${FB}/views/blog/`, `${FB}/composables/authFlow.tsx`, `${FB}/composables/useShareAsyncJob.ts`],
    note: "本批覆盖面最大（api 层 + 全部调用方），独立串行执行。统一目标态：api 函数一律 reqResolve(...).reqToast({ showSuccess: false, errorMsg: '<语义化失败>' })（写操作可加 successMsg），失败统一「toast + resolve(null)」；调用方统一 if (!res?.isSuccess()) return（无需 catch）；全仓死 catch 与双弹清理。轮询/高频类接口（如 pan-crawl 轮询、WS 数据型）失败 toast 会刷屏的，保留裸 reqResolve + 调用方显式 catch，逐个在 skippedFixes/summary 申报例外清单。6 个 ReqResolveResult<null> API（share/admin.ts 等）的调用方按 C05 新语义适配：成功分支拿 null data 必须判空使用。纯本地 mock 的 car3d/carApi.ts 不动。改完全仓 typecheck 对比无新增。",
    fixes: [
      { path: "api/aiQuiz.ts、api/playHistory.ts", what: "纯裸 request 直返（6+5 处），调用方自行 res?.success 判断且无失败提示", how: "全部改 reqResolve + reqToast({showSuccess:false, errorMsg 语义化})；调用方 views/quiz、views/history、useQuarkPlay 的 res?.success/.data 链路改 ResponseChain isSuccess()/getData() 并删死 catch" },
      { path: "api/share/itemManage.ts", what: "裸 request(8)+reqResolve(11)+reqToast(5) 三风格混用，同文件两种失败语义", how: "统一为 reqResolve+reqToast 目标态；调用方 views/admin/share/items 同步适配" },
      { path: "api 全目录其余文件", what: "reqResolve 与 reqToast 挂接不齐、部分函数裸奔（逐文件核对），失败语义分裂为 reject 与 resolve(null) 两态", how: "逐文件统一挂 reqToast 目标态；已有正确挂接的保持；全部 API 的 errorMsg 语义化（不是统一『操作失败』）" },
      { path: "全部调用方 views/", what: "api 层统一后存在三类死代码：a) catch 中 message.error 与 api 层 reqToast 双弹；b) api 已 resolve(null) 后 catch 不可达；c) 6 个 null-data API 调用方需按 success 语义判空 getData", how: "清理双弹与死 catch（保留流程 return）；null-data 调用方（删除/恢复/绑定性接口）确认成功分支对 getData() 判空安全；graph 上 res?.isSuccess() 判空模式全仓一致" },
    ],
  },
  {
    id: "C04", title: "调用方收尾核查", scope: "api", type: "fix",
    files: [`${FB}/views/`, `${FB}/composables/`, `${FB}/components/`],
    note: "依赖 C03 已提交。全局核查：a) grep 全仓残留的 res?.success / res.data.records 裸形态（应仅存在于合法的裸 request 例外清单内）；b) grep catch 块中对已挂 reqToast 的 api 调用的双弹残留；c) 6 个 null-data API 调用方逐个确认判空。发现违例修复之；全仓 typecheck 无新增。",
    fixes: [
      { path: "全仓调用方核查", what: "C03 大批量改造后的收尾核查：裸形态残留/双弹残留/null-data 判空遗漏", how: "grep 逐类核查 + 逐个修复 + 全仓 typecheck 无新增验证" },
    ],
  },
];

const batchesC: FixBatch[] = [
  {
    id: "C07", title: "类型清零·share与workflow与blog域", scope: "types", type: "fix",
    files: [`${FB}/views/share/`, `${FB}/views/workflow/`, `${FB}/views/blog/`],
    note: "在 C03/C05 之后执行：先跑 cd frontApps/apps/admin && pnpm adminFront:typecheck 收集本批目录错误清单逐个修复。铁律：禁止用 as any / as unknown 压制错误（类型边界真实存在时允许一次性断言且必须注释原因）；修法必须是类型修正（补类型/可选链/收窄联合/修泛型）；每修 10 个跑一次 typecheck 确认本批目录计数下降且总数不增。packages/ 下的错误不属于本批（不碰 packages）。",
    fixes: [
      { path: "views/share/ + views/workflow/ + views/blog/ 全部 TS 错误", what: "vue-tsc 存量约 40+ 个（TS2322 类型不匹配/TS7006 隐式 any/TS18047 null 可能性等，以实际清单为准）", how: "按文件逐个类型修正清零；修不了且无法安全类型化的如实进 skippedFixes，不压制不掩盖" },
    ],
  },
  {
    id: "C08", title: "类型清零·tools与admin与weather域", scope: "types", type: "fix",
    files: [`${FB}/views/tools/`, `${FB}/views/admin/`, `${FB}/views/weather/`, `${FB}/views/setting/`],
    note: "同 C07 纪律。weatherApi.ts:186 let data 隐式 any 是已知点。",
    fixes: [
      { path: "views/tools/ + views/admin/ + views/weather/ + views/setting/ 全部 TS 错误", what: "vue-tsc 存量约 50+ 个（含 weatherApi 8 个、jwt-parser 6 个、items 6 个等，以实际清单为准）", how: "按文件逐个类型修正清零；同 C07 纪律" },
    ],
  },
  {
    id: "C09", title: "类型清零·基础设施与散件", scope: "types", type: "fix",
    files: [`${FB}/utils/`, `${FB}/components/`, `${FB}/composables/`, `${FB}/store/`, `${FB}/api/`, `${FB}/views/quiz/`, `${FB}/views/holiday/`, `${FB}/views/history/`, `${FB}/views/auth/`, `${FB}/views/home/`, `${FB}/views/welcome/`, `${FB}/views/error/`, `${FB}/views/test/`, `${FB}/router/`, `${FB}/layouts/`, `${FB}/App.tsx`, `${FB}/main.ts`],
    note: "同 C07 纪律。收尾批：完成后 admin src/ 应零 TS 错误。",
    fixes: [
      { path: "src 基础设施与散件全部 TS 错误", what: "vue-tsc 存量约 70 个（components 全局组件/composables/api/store/散件页面，以实际清单为准）", how: "按文件逐个类型修正清零；同 C07 纪律；完成后跑全量 typecheck 确认 src/ 零错误并记录 packages 残留数为新基线" },
    ],
  },
];

async function runRepairAndReview(b: FixBatch): Promise<{ repair: RepairResult | null; verdict: ReviewVerdict | null; rounds: number }> {
  const repairer = agent(`修复员·${b.id}`, "你是严谨的前端/全栈修复工程师，可以修改文件。铁律：只动批次申报范围内的文件（新建文件除外且必须申报）；最小改动原则，修清单内问题不顺手重构；遵循 Z:/frontAndBehind/AGENTS.md §7/§8/§9/§15（尤其：禁止行内样式、禁止幽灵 CSS 变量——引用前 grep 定义、§15 禁兜底但显式 catch+用户提示是正确错误处理、禁止 as any 压制类型错误）；类型修复必须真修类型不许断言掩盖；删除前确认零引用。方案文档 Z:/frontAndBehind/.docs/11-04/前后端契约治理与薄弱点修复方案.md 可参考。完成后如实返回 RepairResult，修不了的就进 skippedFixes 说明原因，绝不谎报已修。");
  const fixPrompt = [
    `执行「攒点工具」契约治理与薄弱点修复批次「${b.title}」。项目根 Z:/frontAndBehind。`,
    "",
    "## 批次说明",
    b.note || "（无）",
    "",
    "## 允许改动的文件/目录",
    b.files.map(f => `- ${f}`).join("\n"),
    "",
    "## 任务清单（逐条完成）",
    b.fixes.map((f, i) => `${i + 1}. [${f.path}] ${f.what}\n   修法：${f.how}`).join("\n"),
    "",
    "## 纪律",
    "- 修改前先读目标文件与相关上下文；清单外的连带改动必须申报 touchedFiles；",
    "- 类型修复禁用 as any 压制；契约迁移后既有导入路径必须零改动（re-export 维持）；",
    "- 验证要求按批次说明执行（typecheck 对比/install 实测/测试运行），结果如实写入 doneFixes 或 skippedFixes；",
    "- 修不了的如实进 skippedFixes 说明原因。",
    "",
    `按 RepairResult 返回，batchId 填 ${b.id}。`,
  ].join("\n");
  let repair = await repairer.ask<RepairResult>(fixPrompt);
  const reviewer = agent(`审查员·${b.id}`, "你是独立代码审查员（只读，绝不修改文件），用 git diff/status、grep、typecheck、vitest 等命令核实修复。标准：每条清单项真实完成且未引入新问题（导入路径错误/行为回归/规范倒退/越界改动/类型压制）才 pass。倾向严格：拿不准的列为问题。如实返回 ReviewVerdict，绝不放水。");
  const reviewPrompt = (r: RepairResult) => [
    `独立审查批次「${b.title}」的完成质量。工作区 Z:/frontAndBehind，改动尚未提交（工作区 diff）。`,
    "",
    "## 任务清单（应完成项）",
    b.fixes.map((f, i) => `${i + 1}. [${f.path}] ${f.what}`).join("\n"),
    "",
    "## 修复员申报",
    `完成：${JSON.stringify(r.doneFixes)}`,
    `跳过：${JSON.stringify(r.skippedFixes)}`,
    `改动文件：${JSON.stringify(r.touchedFiles.concat(r.createdFiles, r.deletedFiles))}`,
    "",
    "## 审查步骤",
    "1. git status --porcelain 与 git diff 逐文件核对（新建/删除文件单独核实）；",
    "2. 对照清单逐条验证是否真实完成、修法是否符合批次说明与 AGENTS.md 规范；",
    "3. 按批次说明执行验证命令（typecheck/install 实测/vitest），确认无新增错误、测试绿；",
    "4. 检查新增问题：导入路径解析、行为回归、行内样式/幽灵变量/as any 压制等规范倒退、越界改动（申报外文件）、漏项；",
    "5. 契约迁移批额外核对：共享字面值与迁移前两端值逐个一致、既有导入路径零改动。",
    "",
    "pass 标准：申报『完成』的项全部真实完成 + 验证通过 + 无新增问题 + 无越界。小瑕疵可 pass 但列入 problems。按 ReviewVerdict 返回。",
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

const committer = agent("提交员", "你是本仓库的提交操作员，严格执行 git add（仅限指定文件清单）与 git commit，绝不 push，绝不触碰清单外文件（尤其 frontApps/apps/file-manager/ 未跟踪目录与 .zcode/）。commit 信息遵循项目规范：type(scope): 中文标题（不以句号结尾）+ 空行 + '- ' 要点列表。中文信息写入 .zcode/commit-msg-tmp.txt 用 git commit -F 提交，完成后删除临时文件。如该批零改动可提交（终态已由既有提交达成），如实返回 committed=false 与核实过程，绝不 --allow-empty 空提交。遇到无法完成的情况如实返回，绝不谎报。");

async function commitBatch(b: FixBatch, repair: RepairResult, rounds: number): Promise<BatchOutcome> {
  const allTouched = Array.from(new Set(repair.touchedFiles.concat(repair.createdFiles)));
  const outcome = await committer.ask<CommitOutcome>([
    `提交批次「${b.id} ${b.title}」。`,
    "",
    "## 待提交文件（git add 仅限此清单 + 修复员申报的新增/改动文件）",
    `修改/新增：${JSON.stringify(allTouched)}`,
    `删除：${JSON.stringify(repair.deletedFiles)}`,
    "（删除的文件路径同样用 git add stage；全部为仓库相对路径，cwd 即仓库根）",
    "",
    "## commit 信息要求",
    `type: ${b.type}；scope: ${b.scope}；标题中文一句话；正文 '- ' 列要点（从完成清单提炼）`,
    repair.skippedFixes.length > 0 ? `有暂缓项（正文加 '- 暂缓：...' 条目）：${JSON.stringify(repair.skippedFixes.map(s => s.what))}` : "无暂缓项。",
    `要点素材：${JSON.stringify(repair.doneFixes)}`,
    "",
    "## 步骤",
    "1. git status --porcelain 确认改动在清单内（frontApps/apps/file-manager/ 无关目录绝不 add）；",
    "2. git add -- <全部待提交路径>；3. git diff --cached --stat 自查；",
    "4. commit 信息写 .zcode/commit-msg-tmp.txt → git commit -F → 删临时文件；5. git rev-parse --short HEAD 取短 hash。绝不 push。",
    "",
    "若工作区本批零改动（终态已达成），核实后如实返回 committed=false 与核实过程。",
    "按 CommitOutcome 返回，batchId 填 " + b.id + "。",
  ].join("\n"));
  return {
    batchId: b.id, title: b.title,
    status: outcome.committed ? "committed" : "no-op/failed",
    hash: outcome.hash, message: outcome.message,
    doneFixes: repair.doneFixes,
    skippedFixes: repair.skippedFixes.map(s => `${s.what}（${s.reason}）`),
    reviewRounds: rounds,
    note: outcome.committed ? outcome.note : outcome.note,
  };
}

async function rollbackBatch(b: FixBatch, repair: RepairResult | null, reason: string): Promise<BatchOutcome> {
  if (repair === null) {
    return { batchId: b.id, title: b.title, status: "skipped", hash: "", message: "", doneFixes: [], skippedFixes: ["批次级失败：未能开始"], reviewRounds: 0, note: reason };
  }
  const rollbacker = agent(`回滚员·${b.id}`, "你执行精确的工作区回滚：只恢复指定文件到 HEAD 并删除指定新建文件，绝不碰其它文件，绝不提交。完成后如实确认。");
  await rollbacker.ask<string>([
    "回滚以下工作区改动（该批次未通过审查，不得带入后续提交）：",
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
  title: "契约治理修复进度看板",
  key: "batchId",
  status: "status",
  columns: ["修复中", "已提交", "已跳过"],
  cardTitle: "title",
  detail: [{ field: "fixes", label: "完成项" }],
});
artifact.metrics("fixstats", {
  title: "修复统计",
  metrics: [
    { field: "committedBatches", label: "已提交批次" },
    { field: "skippedBatches", label: "跳过批次" },
    { field: "doneFixes", label: "完成项" },
    { field: "skippedFixes", label: "暂缓项" },
  ],
});

phase("确认工作区基线");
const st = await world.run("git", ["status", "--porcelain"]);
const dirtyLines = st.stdout.split("\n").map(l => l.trim()).filter(l => l.length > 0 && !l.startsWith("??"));
if (dirtyLines.length > 0) {
  log(`工作区存在未提交改动，中止：${dirtyLines.join("；")}`);
  return {
    conclusion: "工作区存在未提交的跟踪文件改动，为避免批次提交混杂已中止，未做任何修改。",
    findings: [{ where: "git status", what: `未提交改动：${dirtyLines.join("；")}`, evidence: st.stdout.slice(0, 500), status: "verified" as const, severity: "high" as const }],
    verified: ["world.run git status --porcelain"],
    notCovered: ["全部批次未启动"],
  };
}
log(`基线干净，开始 ${batchesA.length} 个并行批 + ${batchesB.length + batchesC.length} 个串行批（含类型清零三批）`);

const commitChannel = channel<{ b: FixBatch; repair: RepairResult; rounds: number }>("commits");
const skipped: BatchOutcome[] = [];

const commitStage = future(async () => {
  phase("逐批串行提交");
  const outcomes: BatchOutcome[] = [];
  for await (const job of commitChannel) {
    const oc = await commitBatch(job.b, job.repair, job.rounds);
    outcomes.push(oc);
    report({ batchId: oc.batchId, title: oc.title, status: oc.status === "committed" ? "已提交" : "已跳过", fixes: oc.doneFixes.length }, "fixprogress");
  }
  return outcomes;
});

const repairStage = future(async () => {
  phase("阶段A·四批并行修复并独立审查");
  await Promise.all(batchesA.map(async (b): Promise<void> => {
    report({ batchId: b.id, title: b.title, status: "修复中", fixes: 0 }, "fixprogress");
    let pair: { repair: RepairResult | null; verdict: ReviewVerdict | null; rounds: number };
    try {
      pair = await runRepairAndReview(b);
    } catch (e) {
      const oc = await rollbackBatch(b, null, String(e).slice(0, 200));
      skipped.push(oc);
      report({ batchId: b.id, title: b.title, status: "已跳过", fixes: 0 }, "fixprogress");
      return;
    }
    if (pair.verdict !== null && pair.verdict.pass && pair.repair !== null) {
      commitChannel.send({ b, repair: pair.repair, rounds: pair.rounds });
      return;
    }
    const reason = pair.verdict === null ? "审查无结论" : pair.verdict.feedback.slice(0, 200);
    const oc = await rollbackBatch(b, pair.repair, reason);
    skipped.push(oc);
    report({ batchId: b.id, title: b.title, status: "已跳过", fixes: 0 }, "fixprogress");
  }));
  commitChannel.close();
});

const phaseARes = await Promise.all([repairStage, commitStage]);
const committedA = phaseARes[1];
log(`阶段A完成：${committedA.filter(o => o.status === "committed").length}/${batchesA.length} 批提交，${skipped.length} 批跳过`);

phase("阶段B·请求层全量统一（串行大批）");
const committedB: BatchOutcome[] = [];
for (const b of batchesB) {
  report({ batchId: b.id, title: b.title, status: "修复中", fixes: 0 }, "fixprogress");
  let pair: { repair: RepairResult | null; verdict: ReviewVerdict | null; rounds: number };
  try {
    pair = await runRepairAndReview(b);
  } catch (e) {
    const oc = await rollbackBatch(b, null, String(e).slice(0, 200));
    skipped.push(oc);
    continue;
  }
  if (pair.verdict !== null && pair.verdict.pass && pair.repair !== null) {
    const oc = await commitBatch(b, pair.repair, pair.rounds);
    committedB.push(oc);
    report({ batchId: oc.batchId, title: oc.title, status: oc.status === "committed" ? "已提交" : "已跳过", fixes: oc.doneFixes.length }, "fixprogress");
  } else {
    const reason = pair.verdict === null ? "审查无结论" : pair.verdict.feedback.slice(0, 200);
    const oc = await rollbackBatch(b, pair.repair, reason);
    skipped.push(oc);
    report({ batchId: b.id, title: b.title, status: "已跳过", fixes: 0 }, "fixprogress");
  }
}

phase("阶段C·类型清零三批（串行）");
const committedC: BatchOutcome[] = [];
for (const b of batchesC) {
  report({ batchId: b.id, title: b.title, status: "修复中", fixes: 0 }, "fixprogress");
  let pair: { repair: RepairResult | null; verdict: ReviewVerdict | null; rounds: number };
  try {
    pair = await runRepairAndReview(b);
  } catch (e) {
    const oc = await rollbackBatch(b, null, String(e).slice(0, 200));
    skipped.push(oc);
    continue;
  }
  if (pair.verdict !== null && pair.verdict.pass && pair.repair !== null) {
    const oc = await commitBatch(b, pair.repair, pair.rounds);
    committedC.push(oc);
    report({ batchId: oc.batchId, title: oc.title, status: oc.status === "committed" ? "已提交" : "已跳过", fixes: oc.doneFixes.length }, "fixprogress");
  } else {
    const reason = pair.verdict === null ? "审查无结论" : pair.verdict.feedback.slice(0, 200);
    const oc = await rollbackBatch(b, pair.repair, reason);
    skipped.push(oc);
    report({ batchId: b.id, title: b.title, status: "已跳过", fixes: 0 }, "fixprogress");
  }
}

phase("阶段D·收尾验证");
const verifier = agent("收尾验证员", "你是只读验证员，绝不修改任何文件。跑验证命令并如实报告数字与证据，失败或拿不准就如实说明，绝不编造。");
const verifyResult = await verifier.ask<string>([
  "对「攒点工具」admin 执行收尾验证并返回结构化结果：",
  "1. cd Z:/frontAndBehind/frontApps/apps/admin && pnpm adminFront:typecheck —— 记录总错误数与其中 src/（相对 apps/admin）下的数量（修复前基线：总 383，其中 src/ 约 160；packages/jsf+core 等约 105 个为已知不在范围）；",
  "2. 同目录 pnpm exec vitest run ../../../.test/frontApps/unit/ —— 记录通过/失败数；",
  "3. grep 三项横切核查（frontApps/apps/admin/src 下）：a) 残留 '@/stores/'（应为 0）；b) 残留 from 'ant-design-vue' 直引（应为 0）；c) 新增行内样式 style={{ 计数；",
  "4. git log origin/main..HEAD --oneline 列出本批全部 commit；",
  "5. 汇总为：类型基线 X（src/ Y）/ vitest Z pass / 横切三项结果 / commit 清单。任何命令失败原样报告。",
].join("\n"));
log(`收尾验证：${verifyResult.slice(0, 300)}`);

const allOutcomes = committedA.concat(committedB, committedC);
const totalDone = allOutcomes.reduce((s, o) => s + o.doneFixes.length, 0);
report({ committedBatches: allOutcomes.filter(o => o.status === "committed").length, skippedBatches: skipped.length, doneFixes: totalDone, skippedFixes: allOutcomes.reduce((s, o) => s + o.skippedFixes.length, 0) + skipped.reduce((s, o) => s + o.skippedFixes.length, 0) }, "fixstats");

const md: string[] = [];
md.push("# 契约治理与薄弱点修复报告");
md.push("");
md.push("> 方案文档：.docs/11-04/前后端契约治理与薄弱点修复方案.md ｜ 每批独立修复→独立审查（≤3轮）→独立 commit；只 commit 未 push");
md.push("");
md.push("## 一、结果总览");
md.push("");
md.push("| 指标 | 数值 |");
md.push("|---|---|");
md.push(`| 批次总数 | ${batchesA.length + batchesB.length + batchesC.length}（A 阶段 ${batchesA.length} 并行 + B 阶段 ${batchesB.length} 串行 + C 阶段 ${batchesC.length} 类型清零 + D 收尾验证） |`);
md.push(`| 已提交 | ${allOutcomes.filter(o => o.status === "committed").length} |`);
md.push(`| 跳过（已回滚） | ${skipped.length} |`);
md.push(`| 完成项 | ${totalDone} |`);
md.push(`| 暂缓项 | ${allOutcomes.reduce((s, o) => s + o.skippedFixes.length, 0) + skipped.reduce((s, o) => s + o.skippedFixes.length, 0)} |`);
md.push("");
md.push("## 二、收尾验证");
md.push("");
md.push("```text");
md.push(verifyResult.slice(0, 4000));
md.push("```");
md.push("");
md.push("## 三、批次明细");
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
  md.push("## 四、跳过批次（已回滚）");
  md.push("");
  for (const oc of skipped) {
    md.push(`- **${oc.batchId} ${oc.title}**：${oc.note}`);
  }
  md.push("");
}
md.push("## 五、范围说明");
md.push("");
md.push("- packages（jsf/core 等）约 105 个类型错误不在本轮范围，已记录为专项；");
md.push("- 全部 commit 在本地 main 未推送——push 触发 CF 构建（含共享包 link 依赖的首线上构建）与后端 webhook，时机由用户决定；建议 push 前先本地 pnpm install --frozen-lockfile 重装验证一次；");
md.push("- 请求层失败语义已统一为「toast + resolve(null)」，后续新 api 一律照此模式。");

const fullReport = md.join("\n");
try {
  await artifact.markdown("fixreport", fullReport, {
    title: "契约治理与薄弱点修复报告",
    description: `${allOutcomes.filter(o => o.status === "committed").length} 个批次提交、完成 ${totalDone} 项，含类型基线对比与收尾验证。`,
    primary: true,
  });
} catch {
  await artifact.markdown("fixreport", fullReport.slice(0, 80000) + "\n\n…（已截断）", { title: "契约治理与薄弱点修复报告（截断版）", primary: true });
}

return {
  conclusion: `${allOutcomes.filter(o => o.status === "committed").length}/${batchesA.length + batchesB.length + batchesC.length} 个批次完成修复-审查-提交闭环，共 ${totalDone} 项落地并各自独立 commit（本地 main，未推送）；收尾验证：${verifyResult.slice(0, 400)}`,
  findings: skipped.flatMap(o => o.skippedFixes.map(f => ({
    where: o.batchId,
    what: f,
    evidence: `批次 ${o.batchId} 未落地：${o.note}`,
    status: "unconfirmed" as const,
    severity: "medium" as const,
  }))),
  verified: allOutcomes.map(o => `${o.batchId} ${o.title} → ${o.status === "committed" ? `commit ${o.hash}（${o.doneFixes.length} 项，审查 ${o.reviewRounds} 轮）` : o.note}`),
  notCovered: [
    "packages（jsf/core 等）约 105 个类型错误留专项",
    "MessageBell 消息字符串协议后端化需后端配合，留专项",
    "全部 commit 仅在本地 main 未 push；共享包 link 依赖首次线上构建前建议本地 frozen-lockfile 重装验证",
    `收尾验证原文：${verifyResult.slice(0, 600)}`,
  ],
};
