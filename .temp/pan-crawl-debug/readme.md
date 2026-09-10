# pan-crawl-debug 爬取链路调试

PanCrawl / UAPI / 夸克 / 阿里爬取链路的调试脚本与轻量单测。

## 清单（主要）

| 文件 | 用途 |
|------|------|
| `check-pan-link.ts` | 网盘链接有效性检测 demo（valid/invalid/unknown + 标题抓取） |
| `check-filetree-probe.mjs` / `verify-panlink-opts-test.ts` | 文件树探测 / verifyPanLink 参数验证 |
| `debug-uapi-deepparse.ts` | Uapi Provider deepParse 调试 |
| `debug-crawl.js` / `debug-search*.js` / `crawl-test*.js` | 爬取与搜索链路调试 |
| `pan-crawl-counter-test.ts` / `pan-crawl-fixes.test.ts` / `pan-crawl-httputil.test.ts` / `pan-crawl-pipeline-demo.ts` | 计数/修复/HTTP 工具单测与管线 demo |
| `pan-url-normalize-test.ts` | 链接 URL 归一化测试 |
| `bocha-freshness-test.ts` | 博查搜索新鲜度测试 |
| `dump-uapi-config.ts` / `gen-uapi-report.ts` | UAPI 配置导出 / 报告生成 |
| `decide-title-test.ts` / `html-parse-pan-link-test.ts` | 标题决策 / HTML 解析测试 |
| `collector-cooldown-test.ts` / `cleanup-keyword-test.ts` / `test-keyword-repo.ts` | 关键词采集/冷却/仓库测试 |
| `rezero-*` | rezero 站点爬取采样（body 快照/页面探测/查库） |
| `alias-*.mjs` / `try-resolve.mjs` / `tsx-paths.mjs` / `dbg-loader.mjs` / `dp-refs.mjs` | tsx 路径别名/模块解析调试 |
| `cfgtest.mts` / `genz.cjs` / `compiled-list.js` / `sniff-writer.mjs` / `tmp-x-doh-probe.mts` / `test-concat*.mts` | 零散小调试 |

运行姿势与注意事项见 [../README.md](../README.md)。
