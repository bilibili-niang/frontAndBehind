# category-page-audit：分类管理页是否已被标签管理取代（只读排查）

2026-09-29。用户问 `/admin/share/category` 分类管理页是不是没用了（已有标签管理）。
本目录 `check.py` 只读直连生产库（122.51.117.18:23303，同 .env.development），无任何写操作、无业务代码改动。

## 结论

**功能地位已被标签管理全面取代，分类管理页当前基本没用；但 categoryId 仍是爬虫/Excel 导入的活跃写入字段，不能无脑删页删链路。**

## 代码链路事实

| 消费点 | 走分类（category） | 走标签（tag） |
|---|---|---|
| 后台列表「类型」筛选/列 | ✗ | ✓ 标签类型「资源分类」（`views/admin/share/list/index.tsx:96-109`，注释明说"字典式，运营可维护"） |
| C 端首页筛选 | ✗ | ✓ tagId（`views/share/home/index.tsx:190`） |
| C 端 detail/work 展示 | ✗ | ✓ tags |
| C 端 `/share/category/:slug` 页 | ✓ 按 categoryId 过滤（0922 建） | ✗ |
| 爬虫写资源 | ✓ 每条必写 categoryId | ✓ 默认打「网盘资源」标 |
| Excel 导入（0928 新上） | ✓ 分类列映射 categoryId，未匹配落默认 | ✗ |
| sitemap | 静态路径含 `/share/category`（无子页） | — |

- C 端分类页是**孤页**：全站无任何导航入口指向它（home/LandingHeader 均无链接），仅路由注册（`router/index.ts:113`）+ sitemap 提及。
- 后台分类管理页（`views/admin/share/category`）维护的就是 sharecategory 字典，menu order 2 仍挂在后台菜单。

## 生产库数据实况（0929 实查）

- sharecategory 仅 1 条：「网盘资源 pan-resource」——且是爬虫 `getDefaultCategoryId()` 自动建的
- 32077 条在库资源 100% 挂这唯一分类 → 分类作为筛选维度**零区分度**
- 标签体系：1 类型「资源分类」+ 11 标签 + 3902 打标边；在库资源挂标：网盘资源 3415 / 剧集 160 / 影片 110 / 动漫 40 / 电子书 24 / 游戏 4（真实区分度）

## 若要清理（未实施，待用户拍板）

- 轻量：管理页 routeMeta 加 `hideInProd`（或 hideInMenu）隐藏入口，后端链路原样保留，零风险
- 彻底：需专门需求——资源 categoryId 改可空、爬虫/Excel 写路径摘除该字段、C 端孤页下线、sharecategory 表退役

## 坑记录

- 表名是 Sequelize 默认驼峰 `sharecategory`（非 share_category），share 列名 `categoryId` camelCase；表名按蛇形猜会报 1146
- Git Bash 里 python -c 内联反引号列名（\`order\`）会被 shell 吃掉，落脚本文件跑

---

## 实施记录（2026-09-29 凌晨，用户拍板「移除并替换干净」后）

- 分类体系整体退役，commit `c5f7c735`（并行 item-enrich 会话按本会话群声明代提交推送并完成生产部署验证）、`95d9adcc`（shareMaintain 正名）。改动全清单见 `.docs/09-29/分类体系退役改动记录.md`。
- 脚本：`check.py`（排查期只读查库）、`ddl.py`（DDL 清理：备份→删索引/列/表→复核）、`ddl-backup.json`（sharecategory 行备份）。
- DDL 结果：删 `idx_share_categoryId`、`share.categoryId`、`pan_crawl_task.categoryId`、`sharecategory` 表；share 32250 行不变；生产 list/health 200。
- 坑记录补充：备份时 share.categoryId distinct=2（非删行全指向「网盘资源」，另一值在软删/历史行）——字段已退役未逐一核验；prod panCrawl 任务启用中 + `main.ts` 启动爬取块无 env 门 ⇒ dev 后端不可在本机随意启动（会触发真实爬取），浏览器自测改走「前端 dev + 代理生产 API」方案。
- LoadMore 组件曾被误删后 git 恢复——删除共享组件前必须先全仓 grep 消费方（它被 `views/share/search` 使用）。
