# baidu-probe-debug 百度网盘分享探测/协议调试

2026-09 初百度分享链接探测协议排查批次（配合 0903 目录树递归验证）。逐变量隔离测试：cookie / UA / referer / csrf / signal / order / fullpath / urlparam / timing / replay / crosscheck 等。

## 清单

| 文件 | 用途 |
|------|------|
| `baidu-*.mts`（31 个） | 协议变量隔离测试（isolate 系列为准，命名即测试点） |
| `probe-baidu*.mts/ts` | 百度探测冒烟（含 via-project 走项目正式 prober、yundata 数据源） |
| `check-baidu-filetree-stats.mjs` / `check-baidu-raw-url.mjs` | 树统计/原始 URL 检查 |
| `tree903.mts` | 0903 树递归验证 |
| `baidu-probe-via-project-result.json` | via-project 探测结果快照 |

## 结论（已回灌正式代码）

- referer 必须写进 `headers`（undici init 顶层 referer 字段被丢弃 → errno=2 伪失效）
- 树递归到底 + SSR 骨架页 1 次重试，已在 `baiduProber` 实装
