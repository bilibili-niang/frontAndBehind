# .temp 临时脚本目录

本目录存放项目开发过程中使用的临时调试/运维脚本。**所有脚本必须放 `.temp/<语义化子目录>/`，根目录只允许 README.md 与子目录**（禁止散文件）。

## 目录索引

| 子目录 | 用途 | 说明 |
|--------|------|------|
| `anime-crawl-test/` | 动漫爬取验证 | |
| `baidu-probe-debug/` | 百度网盘分享探测/协议调试批次 | 0903 递归树结论已回灌 baiduProber |
| `baidu-pwd-recovery-demo/` | 百度提取码找回 demo | 0% 收录率墙，已关闭 |
| `baidu-tree-demo/` | 百度目录树递归验证 | |
| `bmad-method/` | BMAD 相关临时产物 | |
| `db-fix-migrate/` | 一次性写库迁移/修复/seed | 大多已执行，勿重跑 |
| `db-inspect/` | 只读查库/表结构/日志排查 | |
| `filemove/` | 文件整理脚本 | |
| `misc-tools/` | 通用活工具（init-db 建库等） | 新环境搭建用 |
| `pan-crawl-debug/` | 爬取链路（PanCrawl/UAPI/夸克/阿里）调试与单测 | |
| `perm-audit/` | 权限审计 | |
| `quark-pwd-recovery/` | 夸克提取码找回 + S5 存量补探测 | S5 脚本常被复用 |
| `share-health-alert-0910/` | R11 健康度日报 / R12 管线告警验证脚本（0910 批次） | 自测结论见其 readme |
| `share-meta-backfill/` | TMDB 补全 / 缺口统计脚本 | stat-meta-gaps.mts 常被复用 |
| `swiss-knife-icon/` | 图标相关临时产物 | |
| `tmdb-debug/` | TMDB 匹配/富化调试 | |
| `tmdb-demo/` / `tmdb-rematch/` | TMDB demo / 重匹配批次 | |
| `uapi-explore/` | UAPI 接口探索 | |
| `zhihu-search-demo/` | 知乎搜索 demo | |

## 运行方式

```bash
cd backend/apps/crossPlatformBackend
npx tsx --tsconfig tsconfig.json ../../../.temp/<子目录>/<脚本>.mts
```

## 注意事项

- **脚本必须放语义化子目录**，根目录禁止散文件（用户多次强调）
- **挪动脚本必须同步修内部相对路径**：子目录内 `createRequire`/`import` 到 backend 是**两层** `..`（`__dirname, '..', '..', 'backend'`）；放根目录的一层写法挪进子目录后会 `MODULE_NOT_FOUND`
- 脚本经 `.env` 连库（admin_project 即远程生产库），写库脚本先 dry-run；勿设 `NODE_ENV=development`
- 脚本会提交到 git，作为项目历史的一部分；命名 kebab-case，每个子目录要有 readme.md 并随代码实时更新
