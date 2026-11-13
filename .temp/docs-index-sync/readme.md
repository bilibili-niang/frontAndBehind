# docs-index-sync — .docs/README.md 索引自动补全

## 用途

扫描 `.docs/` 全部 `*.md`（跳过 `excels/`、`importExcel/` 非文档目录，排除 `README.md` 自身），
与 `.docs/README.md` 索引表比对，输出**缺失**（盘上有、表里无）与**失效**（表里有、盘上无）清单；
`--apply` 时把缺失行补入并按 目录→文件名 重排全表（表头/说明段保留不动）。

对应任务：`.docs/11-13/日报统计与定时任务日志修复实施记录.md` §4.7「索引缺 77 篇」
（2026-11-13 实测缺 82 篇，一次补全至 154/154，失效 0）。

## 运行

```bash
PYTHONIOENCODING=utf-8 python .temp/docs-index-sync/sync_index.py           # dry-run 只打印
PYTHONIOENCODING=utf-8 python .temp/docs-index-sync/sync_index.py --apply   # 写入 README
```

## 输出口径

- `磁盘 N 篇 / 索引 M 行 / 缺失 X / 失效 Y`：一次跑完应为 `缺失 0 / 失效 0`
- 根目录散篇（`style.md` 等 5 篇）目录列写 `` `.` ``，避免空目录键导致复检漏计

## 维护

新增/改名 `.docs/` 文档后重跑 `--apply` 即可（规范见 `skills/docs-convention/SKILL.md`）。
本脚本只动 `README.md` 索引表，不触碰任何文档正文。
