# Open It · 工程骨架与核心引擎实施记录

> 日期：2026-10-24（M1 首轮 + 同日 M2/M3 增量） · 作者：AI 工程助手 · 状态：已实施
> 关联：[../10-23/OpenIt文档索引.md](../10-23/OpenIt文档索引.md) · [../10-23/OpenIt虚拟文本视图设计.md](../10-23/OpenIt虚拟文本视图设计.md) · [../10-23/OpenIt技术选型与架构.md](../10-23/OpenIt技术选型与架构.md)

## 背景

Open It（独立新产品：任何文件的 3 秒查看器）于 2026-10-23 完成选型与设计收敛（6 份文档），代码 0 行。本文档记录 **v1 工程骨架 + M1 核心引擎** 的首轮实施：Tauri 2 + Vue 3 初始化、Rust 核心逻辑、前后端可测逻辑全量自测。

**本轮交付边界**：M1 里程碑的 Rust 会话/行协议/搜索 + 前端虚拟滚动/store/MD 渲染器全部落地并测试通过；textmate 高亮（M2）、hex 视图（M3）、rusqlite 历史落库、updater 签名等按里程碑后续接入。

## 结论（先说结果）

| 自测项 | 结果 |
|--------|------|
| Rust core `cargo test` | ✅ **48/48 全绿**（编码/行索引/会话/搜索四模块） |
| 前端 `vitest run` | ✅ **52/52 全绿**（虚拟滚动/registry/format/tabs/history/settings/markdown 消毒） |
| 前端 `vite build` | ✅ 通过（exit 0） |
| src-tauri `cargo check` | ✅ 通过（exit 0，**0 warning**；specta rc 三件套对齐后全链编译） |

**自测中抓到并修复的真 bug**（测试资产的价值实证）：
1. 行数语义：文件末尾 `\n` 产生幽灵空行（12 个测试连锁失败后定位）
2. 搜索：lower/upper 双 memmem 漏配混合大小写（"fOo" 查不到 "Foo"）→ 换 aho-corasick
3. `first_page` 丢无 `\n` 结尾的尾行、`read_lines` 尾部幽灵空段
4. 搜索 `max_hits` 截断后游标越过未报命中 → 命中永久丢失
5. UTF-16 code unit 对齐扫描（U+610A 的低字节 0x0A 不误判换行，专项测试覆盖）

## 工程结构

```
open-it/                        # 独立 pnpm workspace（未来独立建仓时整体迁出）
├─ package.json                 # @open-it/app（vite 7 / vue 3.5 / pinia 3 / vitest 3）
├─ pnpm-workspace.yaml          # packages/* + allowBuilds（pnpm 10 新配置键）
├─ .test/                       # 前端单测（与主仓 .test/ 规范同构，随工程迁移）
├─ packages/types/src/index.ts  # 行协议 TS 镜像（camelCase，与 Rust serde 对齐）
├─ src/
│  ├─ design/tokens.scss        # 四层设计 token（color/type/space/motion）+ 明暗主题
│  ├─ app/                      # TitleBar（自绘标题栏+窗口控制）/ TabBar / SettingsDialog
│  ├─ home/HomeView.vue         # MRU 首页（类型族筛选/搜索/固定/清空/所在目录/断链置灰）
│  ├─ viewers/
│  │  ├─ registry.ts            # 两级路由：扩展名静态 → isBinary 运行时修正
│  │  ├─ text/TextView.vue      # 虚拟滚动 + 行协议读取 + 索引进度轮询 + 搜索跳转
│  │  ├─ text/virtualScroll.ts  # 纯函数数学核心（可见区/定位/横向列窗口）
│  │  └─ markdown/              # renderer 接口 + markdown-it/marked 双实现 + DOMPurify 强制消毒
│  ├─ stores/                   # tabs（重开栈）/ history（MRU localStorage）/ settings
│  ├─ composables/useFileOpen.ts# 打开编排：dialog/拖拽/单实例转发 → 会话 → 标签+历史
│  └─ services/bridge.ts        # invoke 薄层（5 个命令类型化封装）
└─ src-tauri/
   ├─ Cargo.toml                # workspace：openit-tauri + crates/openit-core
   ├─ tauri.conf.json           # decorations:false / dragDrop / nsis / fileAssociations(5 格式)
   ├─ icons/                    # npx tauri icon 全套生成
   ├─ crates/openit-core/       # ★ 核心引擎（壳无关，ADR-001 保险条款）
   │  ├─ src/encoding.rs        # BOM→UTF-8严格校验→chardetng + NUL密度二进制启发式 + 增量解码
   │  ├─ src/lines.rs           # 稀疏行索引（512行检查点）+ UTF-16 code unit 对齐扫描
   │  ├─ src/session.rs         # mmap 会话 + 首屏256KB + read_lines + LRU(5) 管理器
   │  ├─ src/search.rs          # aho-corasick ASCII大小写不敏感 + 流式分块 + 命中行预览
   │  └─ src/protocol.rs        # 行协议类型（serde camelCase + specta Type derive）
   └─ src/                      # main.rs / lib.rs（Builder+插件+specta导出）/ commands.rs（5命令薄层）
```

## 关键实现决策（实施中固化）

### 1. 行数语义：文件末尾 `\n` 不产生幽灵空行

`"a\nb\n"` = 2 行（不是 3）。`LineIndex::absorb` 用 `ghost_line = final_chunk && nl_end == chunk_len` 判定，避免渐进扫描时多计尾行。该 bug 曾导致 12 个测试连锁失败，自测资产价值实证。

### 2. 搜索引擎：memmem 双形态方案否决，改 aho-corasick

首版「query 的 lower/upper 双 memmem 取并集」漏匹配混合大小写（"fOo" 查 "Foo"）。改为 aho-corasick 单模式 `ascii_case_insensitive(true)`——haystack 零复制，UTF-16 下 ASCII 字母大小写差异只落在单字节，字节级折叠对 LE/BE 同样正确（有测试覆盖）。

### 3. specta rc 三件套严格对齐

specta 正式版未发布且生态用等号钉死版本：`tauri-specta 2.0.0-rc.26` 与 `specta-typescript 0.0.13` 均钉死 `specta =2.0.0-rc.26`（0.0.14 钉 rc.27、0.0.13 钉 rc.26，逐版本实查 crates.io index 确认）。因此 `openit-core` 也必须用 `specta =2.0.0-rc.26`（derive feature），三包不可各自漂移。debug 启动自动导出 `packages/types/src/bindings.ts`。

### 4. pnpm 10 配置键迁移

`package.json` 的 `pnpm.onlyBuiltDependencies` 已失效，构建脚本批准改写 `pnpm-workspace.yaml` 的 `allowBuilds`（esbuild / @parcel/watcher）。

### 5. 首屏/行读取的解码终点统一规则

解码范围停在「最后一个完整行的 `\n` 之后」或文件尾；split 后的末空段（`\n` 后幽灵段）一律丢弃；无 `\n` 结尾的完整尾行保留。`read_lines` 与 `first_page` 共用此契约。单行超大日志（无换行）→ 首屏给截断行（10K 字符 + truncated 标记），绝不空白屏。

### 6. 骨架期简化（明确记录，非遗忘）

| 项 | 现状 | 计划 |
|----|------|------|
| MRU 持久化 | localStorage（单一实现） | M1.5 切 rusqlite + FTS5，store 接口不变 |
| TextView 首屏 | 自行 readLines(0, N)（mmap 读 <5ms） | 复用 SessionOpened.firstLines 省一次 IPC |
| 搜索 UI | 回车跳首个命中 | M3 完整结果面板 + 流式计数 |
| JetBrains Mono | 用系统字体栈（不打包字体文件） | 打包字体 + 连字开关 |
| textmate 高亮 | 未接 | M2（ruleStack 检查点方案已在设计文档定稿） |
| hex / image / media 视图 | registry 已路由，UI 占位 | M3 / v1.5 |
| updater 签名密钥 | 未生成（建仓首日生成，ADR-007） | 独立建仓时执行 |

## 风险

- **tauri-specta 仍在 rc**：正式版发布后 API 可能微调，届时升级并重导绑定
- **Windows 目录 `File::open` 行为平台相关**：已改为 `fs::metadata` 先判类型（有测试覆盖）
- **GBK 半字符截断**：截断行尾部可能出现 U+FFFD（GBK 无字符边界安全切点），展示层可接受；编码切换重开（v1.5）后自然消除

## 自测命令

```bash
# Rust core（49 测试）
cd open-it/src-tauri/crates/openit-core && cargo test

# 前端（80 测试）
cd open-it && pnpm exec vitest run

# 前端构建
cd open-it && pnpm build

# 壳编译（✅ exit 0，0 warning）
cd open-it/src-tauri && cargo check
```

## 后续行动

1. **M2**：~~textmate worker 接入~~（M2 已交付，见下）+ ruleStack 检查点 + 语法包 ✅
2. **M3**：~~hex 兜底视图~~ + ~~全文搜索完整 UI~~ ✅ + 编码切换重开（v1.5）
3. rusqlite 历史落库替换 localStorage（接口不变）
4. `tauri dev` 实机验证：文件关联双击直开、Jump List、updater 密钥生成
5. 1GB 大文件基准夹具（性能回归脚本，设计文档 §测试）
6. vscode-textmate 引擎移入懒加载 chunk（当前在主包，主包 gzip 140KB）

---

## M2/M3 增量实施（同日第二轮）

### 交付范围

| 模块 | 内容 |
|------|------|
| M2 语法高亮 | `src/viewers/text/tokenize/`：`ruleStackCache.ts`（500 行检查点 LRU）、`engine.ts`（TokenizerEngine：增量逐行 + 检查点预热续跑）、`theme.ts`（Shiki 主题 → 颜色映射 + CSS class 生成）、`useTokenizer.ts`（wasm 装载/主题注入单例）、`grammarLang.ts`（扩展名 → 语法映射，内置 10 语言） |
| M2 资产 | `vscode-textmate 9.3` + `vscode-oniguruma 2.0`（官方包，社区 `-wasm` 镜像已 deprecated）+ `@shikijs/langs`（语法 JSON，按语言独立 chunk 懒加载）+ `@shikijs/themes`（dark-plus） |
| M3 hex 视图 | Rust `read_bytes` 命令 + `src/viewers/hex/`（`hexData.ts` 纯函数 + `HexView.vue` 复用虚拟滚动，16B/行 offset+hex+ascii 三列）；registry 的 binary 路由接通 |
| M3 搜索 UI | `searchAll.ts`（SearchSessionRunner 分轮推进/abort）+ TextView 搜索面板（流式计数/命中列表/点击跳转/可停止） |
| TextView 着色 | 可见行 token 化（连续段合并请求 + 竞态序号丢弃旧响应）+ token span 渲染（动态 `<style>` 注入颜色 class，规避行内样式禁令） |

### 实施决策

1. **tokenize 留在主线程，Worker 化延后**：一屏 60 行 tokenize <2ms（VS Code 本尊同策略）；设计文档的 Worker 方案在 profiling 证明需要后再做，engine 接口已隔离（fetchText/wasm 注入），迁移成本低。
2. **跳转预热协议**：大跳转时从最近检查点经注入的 `fetchText` 回拉前置文本逐行推进（上限 1000 行），超限降级为初始栈直跑（块注释内着色可能偏差，M2.5 序列化栈优化）——两条路径均有端到端测试锁定。
3. **语法包懒加载**：动态 import 必须静态可分析，`GRAMMAR_LOADERS` 静态映射表（禁变量路径）；构建产物验证 typescript/javascript/python 各自独立 chunk。
4. **代码区主题恒 dark-plus**：明暗外壳下均成立，浅色代码主题列 v1.5（ADR-008 边界内）。
5. **token 颜色注入**：主题色值 hash 成稳定 class（`.tok-<hash>`），整主题一次性注入 `<style id="oi-token-theme">`——符合「禁止行内样式」约束的动态样式方案。

### M2/M3 自测结果

| 项 | 结果 |
|----|------|
| `cargo test`（含 read_bytes 越界收缩/空契约） | ✅ 49/49 |
| `vitest`（+检查点 LRU/引擎端到端/主题映射/hex/搜索迭代 mock） | ✅ 80/80 |
| `cargo check` 主 crate | ✅ 0 warning |
| `vite build` | ✅ 语法包独立 chunk（typescript 181KB / javascript 175KB / python 70KB 按需加载） |

关键端到端测试（全真资产，无 mock）：真实 oniguruma wasm + 真实 TypeScript 语法 + 真实 dark-plus 主题——**跨行块注释 ruleStack 传递**（行 1~697 持续 comment scope）、**检查点跳转续跑与顺序结果一致**、**超限降级路径触发断言**。

---

## 第三轮增量：编码切换 + 历史落库 + 引擎懒加载 + 1GB 基准（同日）

### 交付范围

| 模块 | 内容 |
|------|------|
| 编码切换重开（v1.5 项提前） | core `open_with_encoding`（显式编码跳过探测，未知 label 报 `UnknownEncoding`）+ `open_session` 命令 `Option<String>` 参数 + TextView 编码下拉（8 种编码）+ `reopenWithEncoding` 编排（closeSession 幂等 → resetSession → 重开） |
| MRU 历史落库 | core `history.rs`（rusqlite bundled，mru 表 + 索引，upsert/pin/missing/clear，内存库测试 + 文件持久化 roundtrip 测试）+ 6 个命令 + 前端 store 切换 bridge 数据源（**接口不变**），DB 落 `app_data_dir/history.db` |
| close 幂等化 | `SessionManager::close` 改幂等语义（删除类操作：LRU 淘汰后再关返回 false 而非报错）——编码重开编排的前置依赖 |
| 引擎懒加载 | TextView 对 `tokenize/useTokenizer` 改动态 import → vscode-textmate + oniguruma 进独立 chunk，**主包 379KB → 294KB（gzip 140 → 113KB）** |
| 1GB 基准夹具 | `tests/bench_large.rs`（`#[ignore]`，release 显式跑）：幂等生成 1GB 日志（每 64 行埋 ERROR）+ 四项验收断言 |

### 1GB 基准实测数据（release，Windows 本机）

| 指标 | 实测 | 验收线 | 结论 |
|------|------|--------|------|
| open（含 256KB 首屏解码） | **691.7µs** | < 200ms | ✅ 快 290 倍 |
| 行索引全量 | 338.5ms（950 万行，2.95 GB/s） | 后台渐进 | ✅ |
| read_lines 60 行（索引就绪） | **15.9µs** | < 5ms | ✅ |
| 冷跳转（索引从零推到 800 万行） | 85.1ms | 一次性成本 | 前端「统计中」渐进呈现覆盖 |
| 全文搜索 1GB | **854.7ms**（29.7 万命中，1.17 GB/s） | < 2s | ✅ |

**基准抓到的语义澄清**：首轮基准把「索引未就绪时的大跳转」计入 read_lines（288ms）而误判超时——实际是同步推进索引的一次性成本（= 剩余部分全量扫描），不是滚动延迟；已拆分为「索引就绪滚动」与「冷跳转」两个独立指标分别断言。

### 本轮自测结果

| 项 | 结果 |
|----|------|
| `cargo test` core | ✅ 59 + 基准 1 ignored（历史 7 项新测试：upsert/pin/missing/clear/持久化 roundtrip；编码 4 项：显式覆盖/修正误判/未知报错/UTF-16 无 BOM） |
| `vitest` | ✅ 80/80（history store 重写为 bridge mock 内存源，语义与 Rust 测试同构） |
| `cargo check` 主 crate | ✅ 0 warning（+6 history 命令） |
| `vite build` | ✅ 主包 294KB |
| 1GB 基准 | ✅ 四项验收全过（见上表） |

### 后续行动（更新）

1. 浅色代码主题（v1.5）；M2.5 序列化栈（超限跳转精确着色）
2. `tauri dev` 实机验证：文件关联双击直开、Jump List、updater 密钥生成
3. vscode-textmate chunk 进一步瘦身评估（当前独立 chunk 未计入主包，gzip 合计需观察）
