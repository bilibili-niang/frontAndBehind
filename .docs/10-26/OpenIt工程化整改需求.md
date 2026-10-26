# OpenIt 工程化整改需求

> 日期：2026-10-26 ｜ 作者：icestone + AI ｜ 状态：已实施（2026-10-26 当日落地，详见文末实施进度）
> 来源：2026-10-26 open-it 工程化审查（报告全文见会话记录，本文只收整改项）

---

## 1. 背景

2026-10-26 对 `open-it/` 做工程化审查：测试（vitest 109/109 实测绿 + cargo 63）、TS 严格度、分层边界、文档工程均为优秀，但**工具链与门禁层存在两个结构性缺口**——lint/format 工具链缺失、无自动化检查入口。当前代码风格靠「生成即规范」的纪律维持，无任何机制保障；长期看（多人协作、AI 多轮迭代、v1.5 功能膨胀）会劣化。

## 2. 目标

1. `pnpm lint` / `pnpm format` 两条命令可用，零报错通过现有代码（首次接入以自动修复为主，不手改业务逻辑）。
2. `pnpm check` 一条命令聚合全部门禁（前端 lint + 前端测试 + cargo fmt --check + cargo clippy + cargo test），一键验收。
3. 现有 8106 行代码零风格回归（工具报出的问题全部修复或显式豁免）。

## 3. 范围

### 包含

- **Rust 侧（零成本先做）**：`src-tauri/` 补 `rustfmt.toml`（默认规则 + 显式 edition）；跑通 `cargo fmt`（一次性格式化）+ `cargo clippy`（修复 lints 或 `#[allow]` 显式豁免并写明原因）。
- **前端侧**：接入 **eslint（flat config）+ prettier**（拍板过程：与主仓 frontApps 同栈优先，Vue SFC 成熟支持；Biome 对 .vue 的支持成熟度不足，弃）。
- **脚本聚合**：`package.json` 补 `lint` / `format` / `check`（前端门禁）与 `check:rust`（fmt --check + clippy -D warnings）；根 README 同步跑法。
- **杂项修复**：`SettingsDialog.scss` / `HomeView.scss` accent 底硬编码 `color: #fff` → 补 `--oi-accent-contrast` token 默认值（与 App.vue 自定义取色覆盖通路对齐）；`openit-tauri` 与 `openit-core` Cargo.toml 版本对齐 0.2.0；根 README 补「独立 pnpm-lock 需单独 install」与门禁说明。

### 不包含

- 不接 GitHub Actions CI（主仓 Actions 已停用勿 re-enable，AGENTS §6 有明确禁令）；门禁入口就是 `pnpm check` 本地跑。
- 不引入 husky / pre-commit hook（提交纪律由 commit-message skill 承担，hook 链路维护成本 > 收益，后续需要再议）。
- 不动任何业务逻辑。

## 4. 用户故事

- 作为 open-it 的维护者（icestone），我想要 `pnpm check` 一键跑完全部门禁，以便 提交前 30 秒确认没引入回归。
- 作为 AI 迭代执行者，我想要 lint 工具对每次生成代码做客观裁决，以便 风格漂移在当轮就被暴露而不是积压到审查。

## 5. 验收标准

1. `pnpm lint` / `pnpm format` / `pnpm check` 三命令在 open-it/ 目录实跑通过。
2. `cargo fmt --check` 与 `cargo clippy` 在 `src-tauri/` 实跑通过（clippy 允许的 lints 必须有注释理由）。
3. vitest 109 与 cargo 63 不回归。
4. 安装包体积变化 < 0.2MiB（devDependencies 不进 bundle，理论零变化）。
5. README 与 [文档索引](../10-23/OpenIt文档索引.md) 状态台账回写。

## 6. 风险

| 风险 | 等级 | 缓解 |
|------|------|------|
| Biome 对 .vue SFC 支持不完整 | 中 | 预研拍板机制：30 分钟内验证不了就切 eslint+prettier 老路线，不恋战 |
| cargo fmt 全量重排污染 diff 可读性 | 低 | 单独一个 chore commit，不与其他改动混提 |
| clippy 新 lint 与手写惯用法冲突 | 低 | `#[allow]` + 注释理由，不改逻辑 |

## 7. 后续行动与实施进度（2026-10-26）

| 项 | 状态 | 说明 |
|----|------|------|
| 前端工具链 | ✅ 完成 | eslint 10 flat config + eslint-plugin-vue 10 + @vue/eslint-config-typescript 14 + prettier 3.9（printWidth 120 / 无分号 / 单引号）；`skip-formatting` 桥接消除规则打架；`packages/types/bindings.ts` 参考件豁免 |
| 存量清零 | ✅ 完成 | eslint 首跑 12 error（9 个未使用变量/导入 + vite-env.d.ts `{}`/any + bindings 参考件）全部清零；prettier 全量一次性格式化；**vitest 109/109 复验绿** |
| `pnpm check` | ✅ 完成 | lint + format:check + test 三合一实跑全绿 |
| rustfmt | ✅ 完成 | `rustfmt.toml` + `cargo fmt --all` 一次性格式化 + `--check` 复验通过 |
| cargo clippy / cargo test | ✅ 完成 | 2026-10-26 当日公司电脑环境重建后全绿（见下节）；clippy 揪出 rust 1.99 新 lint `manual_is_multiple_of` 一处已修（`lines.rs` 行检查点判断，家里旧工具链查不出——**新工具链上线带来的 lint 漂移正是门禁价值所在**） |
| 文档回写 | ✅ 完成 | README 重写（独立安装警告 + 门禁跑法 + lint/格式分层说明）；本文档状态回写 |

### 实测沉淀（环境坑）

- rustup 官方源 `static.rust-lang.org` 直连超时，须 `RUSTUP_DIST_SERVER=https://rsproxy.cn RUSTUP_UPDATE_ROOT=https://rsproxy.cn/rustup` 镜像安装。
- cargo 走 crates.io 直连 `transfer too slow`，机器级 `~/.cargo/config.toml` 配 rsproxy sparse 源解决（不放仓库，避免镜像策略入库）。
- Git Bash 下 PATH 中的 coreutils `link.exe` 会伪装 MSVC 链接器（报 `link: extra operand`），见到此错先查 MSVC 工具链是否真的存在。

### 公司电脑环境重建记录（2026-10-26）

> 背景：昨日 open-it 开发在**家里电脑**完成；今日在公司电脑发现开发环境几乎全空，当日重建。

| 组件 | 状态 | 备注 |
|------|------|------|
| Rust stable（rustc 1.99.1） | ✅ 重装 | rsproxy 镜像；`~/.cargo/config.toml` 镜像配置持久化 |
| VS Build Tools 2022（VCTools 工作负载，MSVC 14.44.35207） | ✅ 新装 | winget 静默安装，`--installPath D:\VS2022BuildTools`；包缓存经注册表策略重定向 `D:\VSPackageCache`（`HKLM\SOFTWARE\Policies\Microsoft\VisualStudio\setup\CachePath`） |
| WebView2 Runtime | ✅ 已有 | 155.0.4283.62，无需重装 |
| C 盘腾挪 | ✅ | 原仅 1.9GB 可用装不下 VS——关休眠（+1.7GB）+ 首次失败安装残留清理 + **pagefile 注册表移 D 盘**（`PagingFiles = D:\pagefile.sys 0 0`，重启后彻底生效再省 21GB）；现 22GB 可用 |
| 验收 | ✅ 全绿 | cargo test **63/63**、clippy `-D warnings` 通过、`pnpm check:rust`（fmt+clippy）exit 0、前端 `pnpm check`（lint+format+vitest 109）全绿 |

⚠️ 遗留：**建议近期重启一次**——pagefile 已注册表指向 D 盘，重启后 C 盘 `pagefile.sys`（21GB）自动删除；重启前 C 盘余量虽够用但未达最优。首次 VS 安装因 C 盘满盘中途失败，缓存目录残留已随第二次安装覆盖清理，`D:\VSPackageCache` 约 1.3GB 属正常体积（KeepDownloadedPayloads=1 保留缓存加速后续组件安装）。
