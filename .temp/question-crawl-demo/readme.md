# 题目收集平台 · 爬取最小 Demo

> 2026-09-12 创建。回答一个前置问题：**「中小学各学科题目」自动爬取有哪些可行思路？**
> 用两个真实源把「发现文章 → 抓正文 → 切成单题 → 结构化落盘」整条链路真跑通。

## 这是什么

为「题库收集平台」新需求（独立 tab，非资源分享域；对标小猿搜题的题库形态）做的爬取思路验证 demo：

- **零第三方依赖**：原生 `fetch` + `TextDecoder('gbk')` + 正则切题，Node >= 18 直接跑
- **Provider 插拔结构**：对齐 PanCrawl 的 provider 模式，加新源只需实现 `QuestionProvider`
- **统一题目结构**：`questionSchema.ts` 里的 `CrawledQuestion` 即未来入库表的雏形

## 怎么跑

```bash
cd backend/apps/crossPlatformBackend
npx tsx ../../../.temp/question-crawl-demo/run.ts
```

产物在 `output/`：`questions.jsonl`（逐题一行）+ `summary.json`（统计）。
demo 每源限 8 篇文章、请求间隔 400ms，只验证链路，不做规模爬取。

## 实测结果（2026-09-12）

| 指标 | 数值 |
|------|------|
| 抓取试卷 | 7 份（瑞文网） |
| 切出题目 | 253 题，题干全唯一 |
| 学科分布 | 数学 68 / 语文 34 / 未知 151（标题无学科词） |
| 答案配对 | 198 / 253 = 78% |
| 选择题选项提取 | 26 题带 options |

## 爬取思路调研结论

| 路线 | 结论 | 依据 |
|------|------|------|
| ① 开放资源站爬试卷（瑞文网等） | **✅ demo 已实证** | 静态 HTML（GBK），带 Chrome UA 即 200；栏目页→文章→切题全通 |
| ② 主流题库站直爬（菁优/学科网/组卷网） | ❌ 不可行 | 登录墙 + VIP 权限 + 字体混淆反爬 |
| ③ 同类资源站（unjs 大学网） | ⚠️ 半可行 | 栏目页可爬，**文章页 405 + sec-captcha JS 验证（WAF）**，纯 fetch 过不去，需 headless 浏览器或换源 |
| ④ 公开数据集导入（APE210K / Math23K） | ⚠️ 数据可用，链路受限 | 数学单科 21 万+2.3 万题（题干/算式/答案）；**GitHub raw 被公司网络拦截，hf-mirror 域名可达但 gated**；正式实施放服务器（腾讯云）下载 |
| ⑤ 复用 UAPI 聚合搜索定位试题页 | 💡 可选扩展 | 项目已有 PanCrawl 搜索管线，关键词+`site:` 限定可发现更多资源站 |

**推荐正式方案**：路线①为主（多源 provider 持续扩站），路线④做数学题底量，路线⑤按需补充发现源。

## 目录结构

```
question-crawl-demo/
├── README.md              # 本文件
├── questionSchema.ts      # CrawledQuestion 统一题目结构（未来建表雏形）
├── fetcher.ts             # fetch + GBK/UTF8 自动解码 + 通用正文提取（最长文本 div）
├── questionSplitter.ts    # 试卷文本切题：大题分节 → 小题编号切分 → 选项提取 → 答案顺序配对
├── providers/
│   ├── types.ts           # QuestionProvider 接口
│   ├── metaInfer.ts       # 标题 → 学科/年级推断 + K12 过滤（目标词/噪声词）
│   ├── ruiwenProvider.ts  # 瑞文网（✅ 实证：标题关键词过滤定位）
│   └── unjsProvider.ts    # unjs 大学网（⚠️ 文章页 WAF，保留作结论依据）
├── run.ts                 # 入口：跑全部 provider → 题干 hash 去重 → 落盘
└── output/                # 运行产物（questions.jsonl / summary.json）
```

## demo 已知损耗（正式版要解决的）

1. **数学公式丢失**：分数/乘方以 HTML 上下标存在，剥标签后展平成「甲数的34」这类伪数字；图形题图片信息丢失
2. **答案顺序配对会漂移**：答案区按出现顺序与题目一对一消费，遇到答案区编号粘连/缺号会整体错位（样例 3 的「5、30 3000」）
3. **subject「未知」偏多**：标题无学科词（「三年级修改病句练习题」）推断不出，需题干关键词二次推断或 LLM 分类
4. **噪声未穷尽**：「好爸爸测试题」这类非学科卷仍会漏进（正式版需质量分级 + 人工审核队列）
5. **切题偏碎**：阅读理解/材料题按编号切分会把材料与题目分离

## 正式化路径（建议，未实施）

- **存储**：`question` 表（stem/options/answer/analysis/subject/grade/questionType/source/sourceUrl/contentHash 唯一索引）+ 爬取源表；注意 AGENTS.md §17.13：唯一索引放表级 `indexes`，不要写在列上（Sequelize alter 重复索引坑）
- **规模爬取**：复用 PanCrawl 的 WS 进度推送 + 安全超时模式（AGENTS.md §17.2），题量大了走 cron 增量
- **tab 页**：前端独立路由（非 share 域），管理端复用 useSearchTable
- **版权合规**：题目内容受著作权保护，正式上线前需评估来源与用途
