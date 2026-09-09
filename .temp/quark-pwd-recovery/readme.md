# quark-pwd-recovery（夸克无文件树资源提码找回 demo）

> **强关联需求文档**：[.docs/09-08/百度无码链接提取码找回需求.md](../../.docs/09-08/百度无码链接提取码找回需求.md)——本目录是该需求向夸克平台的扩展实施（2026-09-09），业务逻辑进了项目正式代码，本目录 demo 只负责调用与实测。
> 创建：2026-09-09　状态：已跑完（12 条目标：2 条找回码 + 8 条补上文件树 + 4 条缺码无收录页待查）

## 背景

用户发现夸克也存在需要提取码的资源（此前认知是"夸克分享免码"）。夸克无文件树的成因：探测器（quarkProber）在 token 接口返回 41008（需码未提供）时判 VALID 但 `tree=null`——缺码资源因此全部没有文件树。目标：找出库里「夸克 + 无文件树 + 活着」的 item 逐条处理，找回码即更新远程库，并把树补上。

## 正式代码改动（业务逻辑所在）

| 文件 | 导出 | 职责 |
|------|------|------|
| `backend/.../service/Share/LinkCheck/platformProbers/quarkProber.ts` | `verifyQuarkPasscode(url, passcode)` | 轻量取件码验证：token 接口单请求出结论（code=0 码对 / 41007 码错 / 41008 需码），不列目录不建树 |
| `backend/.../service/Share/LinkCheck/passcodeRecovery.ts`（新建） | `searchPasscodeCandidates(platform, target, { search })` | 反搜收录页 → 页面必须含目标资源 ID（百度 surl / 夸克 pwd_id）→ 含 ID 盘链位置 220 字窗内就近配对候选码；搜索实现由调用方注入 |

## 脚本清单

| 脚本 | 干什么 | 用法 |
|------|--------|------|
| `stat-quark-notree.mts` | 只读统计：夸克无树资源分布（总览/linkStatus/linkCheckReason/目标样本） | `npx tsx stat-quark-notree.mts` |
| `recover-quark.mts` | **主 demo**：查库取目标 → 逐条空码诊断（need-code 才找码；ok=码不缺跳过）→ UAPI 反搜配对 → 夸克 verify → 命中回填 extractCode（无码守卫） | `cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/quark-pwd-recovery/recover-quark.mts [limit]` |
| `backfill-tree.mts` | 补树：对「无树 + 活链」用正式入口 probeShare（带码/免码）重新探测建树，回填 fileTree（与 persistResource 落库结构一致 version:1） | 同上姿势 `... backfill-tree.mts` |
| `s5-backfill-all.mts` | **S5 存量补探测**（FR-1/Q6）：58 条活链无树重探（verifyPanLink fetchTree 带码），21 条建树回血，C 端可见 268→289；无树条目仅刷新 linkStatus/linkCheckReason（含 1 条如实改判失效） | 同上姿势 `... s5-backfill-all.mts` |
| `s5-targets.mts` / `stat-filetree.mts` / `verify-fr1.mts` | 只读统计与验证：S5 目标分布 / fileTree 平台覆盖（S5 前后对照）/ FR-1 双层 null+EXPLAIN | `npx tsx xxx.mts` |
| `run-migration.mts` | 手动执行 2026-09-09-001 share.recoveryPages migration（幂等；⚠️ 勿设 NODE_ENV=development，会连本地 birthdayDb） | 同上姿势 `... run-migration.mts` |
| `test-recover-api.mts` | **接口逻辑测试**：直调 `sharePasscodeRecoveryService.startJob` 覆盖全分支（空 ids/超限/空目标/已有码/免码/失效/不支持平台/真缺码），用已知答案资源断言 outcome 分类 + 守卫不误写库，10 用例 | 同上姿势 `... test-recover-api.mts`（注意脚本开头须先 import `@/config/db` 注册模型） |

## 实测结果（2026-09-09，远程库 admin_project）

1. **目标集 12 条**（夸克/无树/linkStatus=1/无码）：诊断发现只有 5~6 条真缺码，其余 6 条**空码即可通过（分享本身免码）**——夸克无树的第一大成因不是缺码。
2. **找回 2 条**：Re：从零上卷码 `Zima`、下卷码 `5PM5`——标题线命中收录页 → pwd_id 锚定 → 就近配对 → 夸克 verify 实证 → 回填（affectedRows=1）。
3. **补树 8 条**：找回码的 2 条带码建树（上卷/下卷）+ 免码 6 条直接建树（归来首跑预算耗尽，重试成功）。
4. **剩余 4 条真缺码无收录页**（速度与激情7 / 西部世界×2 / 废用身）——与百度 31 条 0% 命中同根源：长尾资源不被第三方收录，保持 VALID 不误杀，待后续。
5. 数据终态：夸克有树 143 → **151**，无树活链 12 → **4**。

## 真因发现（调试沉淀）

1. **结构性缺陷**：persistResource 入库验活走 `fetchTree:false`（快路径，reason="stoken 分享存在"），之后没有补树机制——免码资源也一直没树。本次 backfill-tree 即手工补位；正式做法应把「验活通过后建树」或「定时链检带建树」接上。
2. **免码聚合盘 title 错位**：多条第目（归来/赌圣/遗落战境）真实内容是"XX更新"杂烩目录，TMDB 富化给了影片名 title，搜索词因此污染（"废用身"实为 Armbian 镜像）。
3. **提链脏数据**：`898028ef` 的 URL 尾带 `%EF%BC%88%E6%8F%90%E5%8F%96`（"（提取"）——panLinkExtractor 的 PAN_URL 排除集不含全角括号，URL 截断失败；pwd_id 靠正则在 `%` 处截断侥幸正确。
4. 夸克 token 接口比百度干净：无 cookie 会话/风控码，41007/41008/0 三态即够。

## 依赖说明

- demo import 项目正式代码用相对路径，**tsx 必须带 `--tsconfig tsconfig.json`**（解析 `@/` 别名），且在 `backend/apps/crossPlatformBackend` 目录下运行
- mysql2/dotenv 用 `createRequire(backend/package.json)` 解析；.env 连远程线上库 admin_project
- UAPI apiKey 从 `cron_config` 表 `pan_crawl_search_providers` 键的 `config.apiKey` 嵌套层读（列名 configKey/configValue）
- 脚本有写库动作（recover 回填 extractCode / backfill 回填 fileTree），均带守卫条件只更新目标行
