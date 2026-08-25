# pan-search-pipeline

本目录用于统一管理网盘搜索 demo 的：
- 代码脚本
- 输入 CSV
- 输出 CSV
- 运行日志

当前阶段目标：
1. 读取 `movie-keyword-seeds.csv`
2. 按批次执行 SerpAPI 搜索
3. 将中间结果和最终结果写入 `output/`
4. 将运行日志写入 `logs/`

## 目录结构

```
.demo/pan-search-pipeline/
├─ README.md
├─ movie-keyword-seeds.csv
├─ run-batch.ts
├─ output/
└─ logs/
```

## 运行方式

```bash
set -a; source backend/apps/crossPlatformBackend/.env; set +a
pnpm exec tsx .demo/pan-search-pipeline/run-batch.ts
```
