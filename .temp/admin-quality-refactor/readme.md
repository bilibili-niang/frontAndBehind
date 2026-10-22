# admin 代码质量整改临时脚本（2026-10-22）

配合 `.docs/10-22/admin项目代码质量审查报告.md` 的整改任务，用 Python 做批量机械替换（正则精确匹配 + 逐文件断言，防 CRLF 差异漏改）。

## 脚本清单

- `step3_batch_bar.py`：share 四管理页（list/items/report/review）多选状态与批量条切换到 `useRowSelection` + `BatchSelection` 组件，删除四处镜像 scss 块。
- `step4_split_api.py`：把 `api/share/index.ts`（1255 行）按域拆分为 types/public/admin/jobs/report/itemManage 六文件，导出名集合前后比对校验。

## 状态

一次性执行完毕，保留作整改过程留痕；不再重复执行（重复跑会因目标代码已迁移而断言失败，属预期防护）。
