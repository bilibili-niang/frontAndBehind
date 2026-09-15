# 纯 LLM 全流程资源审查 demo

## 这是干什么的

对 `aiReviewStatus='failed'` 的资源，把**判断流程完全交给 LLM 自主决策**——代码不再预设任何判断规则，只提供 3 个工具，LLM 自己决定调什么、看什么、何时下结论。

## Agent 循环

1. 把资源信息（标题/平台/分享链接）+ 工具清单交给 LLM
2. LLM 自主决策：调 `browser_read` 看分享页？调 `tmdb_search` 核实影视？还是直接 `finish` 下结论
3. 代码执行工具、回填结果，循环（最多 8 步）
4. `finish` 负载 = 最终结论（verdict/confidence/reason/matchedTitle/tmdbId）

## 三个工具

| 工具 | 作用 | 关键实现细节 |
|------|------|-------------|
| `browser_read` | headless Chrome 打开分享页，返回 title+可见文本（4000 字截断） | `--no-proxy-server` 必带：Chrome 默认走 Windows 用户级代理（公司 Squid 172.19.102.82:3128 拦外网），Node 不读系统代理所以没这问题 |
| `tmdb_search` | TMDB 搜影视，返回候选清单 | 必须 fixedIp 直连：node fetch 在公司环境 DNS 污染（假 IP 67.228.235.93）+ 代理拦截全挂；走 node https + `cron_config.tmdb_config.fixedIp`（servername/Host 仍写域名保 SNI），与生产 `TmdbMetaService.tmdbGet` 同源 |
| `finish` | 提交最终结论，结束循环 | verdict 枚举：passed / offline_illegal / unbound / suspicious |

## 实测结果（2026-09-15，3 条 failed 资源，apply=false 未落库）

| 资源 | 旧代码结论 | LLM agent 结论 | 步数 | 用时 |
|------|-----------|---------------|------|------|
| Fate (QUARK) | failed | suspicious（标题过于模糊，实为 Fate 系列合集） | 4 | 52s |
| 命运之夜 (ALIYUN) | failed | passed（文件夹「型月」下空之境界/月姬/Fate 三子目录，匹配正确） | 4 | 32s |
| 81号档案 (QUARK) | failed | unbound（链接有效但内容是 1290 文件综合资源，非 Archive 81 剧集） | 4 | 29s |

亮点：LLM 自己看页面拿到了代码探测拿不到的信息（阿里云盘的子目录结构、夸克页面的空壳/SVG 渲染波动会自动重试一次），TMDB 候选带 id/年份/原名佐证匹配。

## 用法

```bash
# backend/apps/crossPlatformBackend 目录下
../../node_modules/.bin/tsx ../../../.temp/llm-agent-review/agent.mts
LIMIT=5 ../../node_modules/.bin/tsx ../../../.temp/llm-agent-review/agent.mts
```

apply=false（只打印不落库）。正式接入需把 `finish` 结果写入 `aiReviewStatus/aiReviewResult/aiReviewedAt`。

## 环境依赖

- 全局 playwright（`C:/Users/admin/AppData/Roaming/npm/node_modules/playwright`，1.57.0）+ 系统 Chrome（`C:/Program Files/Google/Chrome/Application/chrome.exe`；playwright 自带的 headless shell 缺失，ms-playwright 只有 chromium-1200 全量版有头可用）
- 内网 LLM 网关（litellm/m3 通道，走公司 8050 代理）
- `cron_config.tmdb_config` 的 accessToken + fixedIp
