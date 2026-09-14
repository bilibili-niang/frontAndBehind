# 免费搜索源横向评测 Demo

## 脚本是干什么的

评测 UAPI（付费）之外的免费搜索源能否用于网盘资源搜索（2026-09-14 需求：找免费备胎）。四个候选源 × 3 部测试片（已知 UAPI 能搜到的），复用生产 `extractPanLinks` 提链，结论对管线直接有效。

## 怎么运行

```bash
cd backend/apps/crossPlatformBackend
npx tsx --tsconfig tsconfig.json ../../../.temp/free-search-demo/run-demo.mts
```

## 2026-09-14 实测结论（本地网络）

| 源 | HTTP | 提链 | 结论 |
|----|------|------|------|
| **百度搜索爬页** | 3/3 ✅ | **18 条 / 带码 15**（首轮） | ✅ **唯一有产出**：直链+提取码格式干净（pan.baidu.com/s/xxx 码=xxxx），还白捡 aliyun 旧域名链接。但**反爬极严**：连续 ~4 次请求后返回 1KB 安全验证页（本轮复测 HTML 从 900KB 掉到 1KB，提链归零）——只能分钟级间隔低频当补充源 |
| Bing HTML | 3/3 ✅ | 0 | 结果 snippet 不含裸盘链，无正文通道（UAPI 的 fetch_full 是它的核心优势）——要出链必须「结果 URL 二次抓页」（管线 harvestPageCandidates 路子），且 Bing 结果站与 UAPI 聚合资源站重叠度未知 |
| 搜狗爬页 | 3/3 ✅ | 0 | HTML 仅 5KB（反爬跳转/验证页），无真实结果 |
| DuckDuckGo | 0/3 ❌ | — | fetch failed（被墙，本地与腾讯云服务器大概率都不通） |

## 结论

1. **免费源里只有百度爬页可用**，但限频严，定位是「UAPI 之外的分钟级补充源」，不能替代主力（3000 部批量至少要几小时级节流，跑不完批量）
2. Bing 要用得补二次抓页链路，产出存疑，投入产出比低
3. UAPI 的价值被实测反向证明：`fetch_full` 正文通道（服务端代抓页面提正文）是免费爬页源难以低成本复制的
4. 百度爬页若要投产：做成 provider 时必须加「HTML < 10KB 即判定安全页」的熔断标记 + 分钟级限频，避免烧请求

## 维护说明

- 测试片名可改脚本顶部 `MOVIES`；提链逻辑复用 `panLinkExtractor`（传 `pageHtml` 字段才是正文通道，`snippet` 不被读取——demo 曾踩此坑）
- 百度安全页特征：HTML < 10KB（正常结果页 500KB+）
