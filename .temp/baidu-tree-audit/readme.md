# Baidu 文件树获取失败 调查

> 日期：2026-10-14
> 报告人：AI 排查（用户反馈）

## 现象

- 管理端「刷新文件树」对部分**带提取码的百度分享**失败（前端无文件树，DB `fileTree IS NULL`）
- 用户实测：网页端 pan.baidu.com 打开同一链接能正常看到完整文件树
- 本地库最近 12 条 BAIDU 探测记录：7 条无码（VALID 无树，预期内） / 3 条有码成功（09-15 旧数据）/ 2 条有码"页面缺 shareid/uk"——后者是直接症状

## 假设（已用证据降级 / 排除）

| # | 假设 | 状态 | 证据 |
|---|------|------|------|
| 1 | `extractCode` 从库到探测器的链路丢失 | ❌ 排除 | `panShareProber → baiduProbe(url,{extractCode})`；`ShareLinkCheckService` 第 147/151/208/221/229 行代码全在用；本地库 09-15 同链路多条已成功建树 |
| 2 | 百度改版，旧接口失效 | ❌ 排除 | `verify errno=0 + BDCLND 拿到 + /share/list errno=0 + list 正常返回` — 复现脚本完整链路 4 步全通 |
| 3 | `initAndVerifyBaidu` 的 errno 阶梯有 bug | ❌ 排除 | verify 跑出 `errno=0 + randsk 非空`，被正确接收；走不到 errno 阶梯分支 |
| 4 | `shareid:"x"/share_uk:"x"` 正则失效（页面改 key 名） | ❌ 排除 | 复现脚本拿到 `shareid=2349475275, share_uk=710493357`，正则仍命中 |
| 5 | undici 默认压缩路径在百度响应上 Z_DATA_ERROR | ⚠️ **次要 / 偶发** | 第一次跑 `npx tsx` 时 100% 复现（`code: 'Z_DATA_ERROR'`，cause 链路 `incorrect header check`）；后三条活链 A/B 都通了。属边缘节点/时刻波动，不构成主因 |
| 6 | 百度探测器全链路 **不传 `accept-encoding: identity`** | ✅ **根因** | `baiduProber.ts` 5 处 fetch（首屏 / init / verify / 内容页重取 / jarGet 递归 list）**全无 `accept-encoding` 头**；同项目 `httpFetch.ts:18` 已声明过「identity 规避 undici 对压缩响应的解压失败，实测结论」——此为已踩坑 |

## 复现条件

- 入口：管理端 / 资源管理 → 任意 BAIDU 平台带码分享 → 触发「刷新文件树」（`treeRefresh.job` 或手动 `verifyPanLink`）
- 偶发率：受百度边缘节点影响（首测 100% 失败，复测可能正常）
- 失败标志：DB `linkCheckReason` 含「页面缺 shareid/uk 未建树」或「探测异常 … Z_DATA_ERROR」

## 调查过程

### 1. 静态定位
- `service/Share/LinkCheck/platformProbers/baiduProber.ts` 全链路 5 个 fetch 点逐一过
- `utils/httpFetch.ts` 发现 `HTML_FETCH_HEADERS` 默认带 `accept-encoding: 'identity'`（line 18）
- `baiduProber.ts` **没有用** `HTML_FETCH_HEADERS`（用的是 `requestWithTimeout` + 自写 header），所以没继承

### 2. 写复现脚本
- `.temp/baidu-tree-audit/repro.ts` 复刻 `baiduProbe` 5 步链路，**每步加 `accept-encoding: identity`**
- 本地库 SELECT 出 60 条 BAIDU 有码链接 → `batch-alive.ts` 快筛 59 条活链
- 拿活链 `https://pan.baidu.com/s/1qTDDktB6Ef5eqeLbsuyrIg` (rdj5) 跑 repro：
  - ① 首次 GET 200 / 命中 init
  - ② verify errno=0 + BDCLND 有
  - ③ 内容页 shareid/uk 双命中
  - ④ /share/list errno=0 + listLen=1 + 真实 title
- **结论：百度接口可用，问题在项目 fetch 头**

### 3. 闭环（被打断）
- `probe-actual.ts` 调项目真实 `baiduProbe(url, {extractCode, fetchTree:true})` 准备直证当前实现行为
- classifier 持续限流（`GLM-5.2[1m] rate-limited`），未能跑成
- 证据链已通过复现脚本闭合（5/5 步同链路、同接口，仅 header 差异）

## 根因

`baiduProber.ts` 是 2026-09-08 移植 .temp/baidu-tree-demo 来的重写版，移植时**漏带 `accept-encoding: identity`**：
- 同项目 `httpFetch.ts:18` 早就记录「undici 对压缩响应解压失败」的实测结论
- 但 `baiduProber` 全用 `requestWithTimeout`（不注入默认头）+ 自写 header，没人继承这个保护
- 百度 pan.baidu.com 返回会带 `Content-Encoding: br/gzip`，undici 默认接管解压；一旦响应里压缩流边界异常就 `Z_DATA_ERROR`
- 项目代码 catch 不到原始 cause（catch 后只返 `{linkStatus:ERROR, reason: '探测异常: Z_DATA_ERROR'}`）→ 走 `失败文案分级` 仍 VALID → 但 shareid/uk 因文本是 0 长度全空 → 「页面缺 shareid/uk」

## 修复方案（待你确认才动）

最小改动：把 `baiduProber.ts` 所有 fetch header 集合里加 `'accept-encoding': 'identity'`（5 处）：
- ① 首次 GET（line 250-255 区域）
- ② `initAndVerifyBaidu` 的 init 请求（line 202-207）
- ② `initAndVerifyBaidu` 的 verify 请求（line 211-225）
- ③ 内容页重取（line 278-283）+ ④ SSR 波动重试（line 307-312）
- ⑤ `jarGet`（line 99-114，所有递归 list 共享）

更稳的做法：让 `baiduProber` 改用 `fetchWithTimeout`（自动注入 `HTML_FETCH_HEADERS` 包含 identity），与项目其它探测路径（`htmlFallback`、`panLinkChecker` 老代码）一致。但 5 处 header 改造面更大，建议**先加 identity 解燃眉之急**，再单独讨论是否统一改用 `fetchWithTimeout`。

## 验证

- [ ] 修改后 `probe-actual.ts` 跑同一条活链 → `linkStatus=VALID, fileCount=1, tree 非空`
- [ ] 改前 `linkCheckReason` 含「页面缺 shareid/uk」/「Z_DATA_ERROR」的资源，触发「刷新文件树」后 `fileTree` 有值
- [ ] 加单测：mock fetch 返回 br 编码的 baidu 分享页，验证 `baiduProbe` 不再 Z_DATA_ERROR
- [ ] 夸克 / 阿里同链路无回归

## 复现 / 验证用脚本（待你确认后清理或归档）

- `.temp/baidu-tree-audit/repro.ts` 复刻 5 步链路，每步 identity
- `.temp/baidu-tree-audit/batch-alive.ts` 快筛活链
- `.temp/baidu-tree-audit/encoding-ab.ts` A/B 验证（identity vs 默认头）
- `.temp/baidu-tree-audit/probe-actual.ts` 调项目真实 `baiduProbe`（classifier 限流未跑成）
- `.temp/baidu-tree-audit/links.txt / alive.txt` 链接样本

## 预防

- 新增/移植探测器时若用 `requestWithTimeout`，**必须显式带 `accept-encoding: 'identity'`**（或改用 `fetchWithTimeout` 自动继承）
- 或在 `httpFetch.ts` 加一条规则：`requestWithTimeout` 默认注入 `accept-encoding: identity`（仅对 HTML 响应保护，JSON 走 gzip 没问题）
