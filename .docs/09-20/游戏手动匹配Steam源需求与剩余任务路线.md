# 游戏手动匹配 Steam 源需求与剩余任务路线

> 日期：2026-09-20
> 作者：0916-three-model 系列延续会话
> 状态：**需求定稿（待评审拍板，未实施）**
> 关联：[AI资源类型清洗与多领域元数据匹配需求](./AI资源类型清洗与多领域元数据匹配需求.md)（M3 领域 API PoC 的首个子项提前立项）
> 触发：用户在游戏资源 `/share/detail/1c8653b9…`（资源名 "Game"，实为游戏合集包）上手动匹配时，弹窗只能搜 TMDB 影视库——自动绑定被误配到 TMDB 上的德国游戏节目「Game Two (2016)」，搜 "Game" 亦「未找到匹配结果」

---

## 1. 背景与根因

手动匹配在 2026-09-09/09-12 已改版为多来源 Provider 架构，但**三个来源全部是影视/动漫域**：

| 来源 | 域 | 状态 |
|---|---|---|
| tmdb | 影视（电影/剧集） | ✅ 主力 |
| anilist | 动漫 | ✅ |
| bangumi | 番剧 | ✅ |

搜索类型白名单硬编码 `movie/tv`（`ShareController.adminTmdbSearch`），`metaMatchService.search` 按 source 路由 Provider。**游戏的领域 API（Steam/RAWG/IGDB）与书籍的（Google Books）从未接入**——游戏资源只能被误配到 TMDB 影视条目（如本例：游戏合集被绑到德国节目）。

## 2. 领域 API 服务器可达性实测（2026-09-20）

| API | 服务器可达 | 免 key | 中文 | 结论 |
|---|---|---|---|---|
| **Steam 商店搜索** `store.steampowered.com/api/storesearch` | ✅ 200 | ✅ 免 key | ✅ 简中（`cc=cn&l=schinese`） | **本期游戏源：返回名称/封面/metascore/平台，结构化 JSON 实测通过** |
| RAWG `api.rawg.io` | ❌ 000 被墙 | 需 key | — | 需代理，暂缓 |
| IGDB `api.igdb.com` | ⚠️ 302 | 需 Twitch OAuth | — | 接入成本高，暂缓 |
| Google Books | ❌ 000 被墙 | — | — | 书籍匹配随 AI 清洗 M3 走代理或国内书源 |

## 3. 需求一（本期实施）：游戏手动匹配 · Steam 源

### 3.1 后端

1. **SteamMetaProvider**（新 Provider，进 `metaMatchService` 的 source 路由）：
   - 搜索：透传 `store.steampowered.com/api/storesearch/?term=&cc=cn&l=schinese`，返回映射为统一条目结构 `{ externalId: <steamAppId>, title: name, poster: tiny_image, rating: metascore, mediaType: 'game' }`
   - 限流与超时：复用 `requestWithTimeout`（15s）；Steam 无鉴权，不做 token 管理
2. **路由扩展**：`meta-search` 的 source 白名单加 `steam`；type 白名单加 `game`（source=steam 时 type 恒为 game）
3. **绑定扩展**：`manualBind/customBind` 支持 `source=steam`——绑定时 film 行写 `mediaType='game'`、`title/posterPath/year/voteAverage`（metascore÷10 映射 10 分制）取 Steam 数据；`tmdbMeta` 字段沿用为「外部元数据」容器（加 `source: 'steam'` 标记，展示层按 source 区分 TMDB 角标文案）
4. **works 识别边界**：本需求不改提链（works 仍影视域）；游戏资源的手动绑定是人工纠错通道

### 3.2 前端（手动匹配弹窗）

1. 来源切换组加「Steam 游戏」项（与 搜索匹配/自定义信息 平级或作为 source 下拉第四项）
2. source=steam 时：搜索结果卡片显示 Steam 封面 + metascore；绑定成功后详情页元数据卡展示游戏名/年份/评分（现有 film 渲染已支持 game 类型展示先例）
3. 错误绑定修正路径：重新手动匹配 → 选 Steam 源 → 搜正确条目 → 绑定覆盖

### 3.3 验收标准

1. 游戏资源（如 "Game"）经 Steam 源搜索「Game Two」能命中正确条目并绑定成功
2. 绑定后详情页元数据卡/「包含作品」卡片显示游戏名与评分，不再露德国节目
3. 影视资源的 TMDB 匹配链路回归无影响（source 默认仍是 tmdb）

## 4. 需求二（排期 AI 清洗 M3）：书籍匹配

- Google Books 服务器被墙（000），需代理出口或国内书源（豆瓣无开放 API）
- 与 AI 清洗管线合并实施（LLM 判定 contentType=book 后路由书源），不在本需求单独开
- 书籍量级：现存边中书籍占比待 dry-run 判定报告产出后确认

## 5. 剩余任务路线（全局）

| # | 任务 | 级别 | 依赖 | 出处 |
|---|---|---|---|---|
| 1 | **游戏手动匹配 Steam 源**（本文档 §3） | 高（游戏资源已实际出现且误配） | 无 | 本文档 |
| 2 | AI 资源类型清洗：规则粗分 + LLM 判定 dry-run（只读）+ 人工抽检 | 高 | 无 | [AI 清洗需求](./AI资源类型清洗与多领域元数据匹配需求.md) M2 |
| 3 | 清洗落地写库 + 展示分级回归（已匹配作品卡 / other 纯文本） | 高 | 2 抽检通过 | AI 清洗 M4 |
| 4 | 提链准入门槛（防新增污染：类型白名单/证据强制/伪影片不建边） | 高 | 与 2 同源评审 | AI 清洗 M5 |
| 5 | 书籍匹配（书源连通性 + 领域路由） | 中 | 代理/国内书源方案 | 本文档 §4 + AI 清洗 M3 |
| 6 | 详情页 tmdbId 上下文（影片级元数据跟随）+ canonical | 中 | — | 拆卡派对评审 P1 |
| 7 | admin 端版本卡标题与 C 端对齐（film 数据） | 中 | — | 拆卡派对评审 P1 |
| 8 | share.title 原名详情页保留展示（引流溯源） | 低 | — | 拆卡派对评审 P2 |
| 9 | 文件树高亮当前影片子目录 | 低 | — | 拆卡派对评审 P2 |
| 10 | 严格阈值 p5-parity（`--expect-after`）远程验收 | 低 | 部署满 1 周 | P5 文档 §7 |

## 6. 风险与备注

| 风险 | 缓解 |
|---|---|
| Steam 搜索对长尾游戏名命中率有限 | 保留「自定义信息」绑定兜底；后续可加 Steam app 详情接口补全简介 |
| metascore 与 TMDB 10 分制混排 | 绑定时统一换算 10 分制并在元数据标记来源 |
| Steam 接口无 SLA（非官方 API 形态） | 仅手动匹配低频调用；异常时降级提示，不阻塞其他来源 |
| 多会话并行提交竞争（0920 实测两次） | 提交前 `git status` 核对 staged，push 失败先 pull --rebase |

## 7. 关联文档与记忆

- [AI资源类型清洗与多领域元数据匹配需求](./AI资源类型清洗与多领域元数据匹配需求.md)（同日姊妹需求，M3 领域 API 的游戏子项提前落地）
- 三级模型系列：P4 部署清单 / P5 匹配管线直写（`.docs/09-17/`）
- 手动匹配多来源架构：2026-09-09/09-12 改版（tmdb/anilist/bangumi Provider）
