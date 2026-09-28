# excel-share-import · 后台 Excel 导入资源功能（2026-09-28）

管理后台「Excel 导入」功能的开发调试脚本与 AI 识别产物。功能代码在仓库
（backend `ShareExcelImportService` + admin `ExcelImportModal`），需求与实施记录见
`.docs/09-28/Excel导入资源功能需求.md` / `.docs/09-28/Excel导入资源功能实施总结.md`。

## 文件

| 文件 | 用途 |
|------|------|
| `sample/*.xlsx` | 4 份样例的英文副本（中文文件名 curl -F 有编码坑），源：`.docs/importExcel/` |
| `identified/titles.json` | 导入后 share 表 `source='excel'` 的 1844 个 distinct 名称索引 |
| `identified/input-batch-XX.json` | 13 个识别批次输入（每批 150 个名称） |
| `identified/batch-XX.json` | ZCode 子 agent 识别产物：`[{i, ct(规整标题), k(movie/tv/other), conf}]`；batch-08 整批缺 ct（脚本已兜底回落原名） |
| `apply-excel-items.mts` | 条目挂边落库脚本（--dry 只读；resolve-or-create 幂等可重跑） |
| `preview-*.json` | 开发期 preview 接口响应留档（对账用） |

## AI 识别执行记录

- 2026-09-28：13 个子 agent 并行识别 1844 名称（首批 13 并行 3 批遇速率限制，逐个重试成功）；
  movie 713 / tv 1131 / other 0，平均置信度 0.846
- 落库：share_item 新建 1831（t: 键，seasonNumber=0，matchStatus='pending' 不刮削）；
  share_item_map 3441 条边（uk itemId+shareId 幂等；evidence.paths=`excel:<sheet>#r<row>`）

## 用法（backend/apps/crossPlatformBackend 目录下）

```bash
# 条目挂边 dry-run / 正式（幂等）
../../node_modules/.bin/tsx ../../../.temp/excel-share-import/apply-excel-items.mts --dry
../../node_modules/.bin/tsx ../../../.temp/excel-share-import/apply-excel-items.mts
```

重复导入 excel 直接走后台页面（分享管理 → Excel 导入），接口幂等（urlHash 去重 paranoid:false）。

## 坑记录

1. **batch-08 整批缺 ct**：子 agent 输出字段漂移（写了 t 没写 ct），落库前必须校验产物字段并在脚本兜底。
2. **ShareItem.create 必须显式传 groupKey**：模型无 defaultValue 的必填列，漏传直接 notNull 炸。
3. **首个新 item 建边前就 fatal 的残留**：重跑靠 uk_share_item_map 复用（首次 fatal 前写了 13 条边），幂等设计救场。
4. **子 agent 并行度 ≤10**：13 并行触发账户速率限制（1302），失败批逐个重试即可。
5. **IAB 浏览器不支持文件上传**：自测用 evaluate 构造 `File`+`DataTransfer` 塞原生 input 再 `dispatchEvent(new Event('change'))`（Vue JSX onChange 监听原生 change 可触发）。
