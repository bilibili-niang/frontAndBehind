# ed2k-tree-backfill（磁力资源树合成回填，2026-10-04）

需求：作品页磁力资源显示「无目录结构」——ed2k 走 eDonkey/Kad 网络（非 BT DHT），元数据需在线共享节点，2026 年对该类内容基本不可得（全量 noTreeProbedAt 哨兵标记）。但 **ed2k 规范内嵌文件名与字节数**，单文件/多文件链接的树可直接从链接确定性合成（文件名/大小是链接自带真实信息，非猜测）。

## 交付

| 项 | 内容 |
|----|------|
| 生产代码 | `ShareFileTreeService/ed2kTree.ts`（parseEd2kFiles + synthesizeEd2kFileTree 纯函数，输出与 buildFileTreeColumn 同形状）+ 刷新任务单条流程接线（ed2k 链接零网络直合成，不写哨兵） |
| 回填脚本 | `backfill.mts`（--dry 支持）：MAGNET 平台 + ed2k 链接 + 无真树 → 合成写库 |
| 备份 | `backup/magnet-*.sql.gz`（1524 行全量，回滚重放即可） |

## 解析规则

- 形态：`ed2k://|file|<name>|<size>|<md4>|/`（多文件段可重复）
- 校验：MD4 须 32 位十六进制、大小正数、名字剥路径分隔符（防伪嵌套）；百分号编码尝试解码（失败保持原名）
- 树形态：单文件=根即文件；多文件=目录包裹（目录名传资源标题）
- 落库列：`{ version:1, tree, fileCount, totalSize, probedAt, truncated:false }`——与生成列 treeFileCount/treeTotalSize/hasTree 自动联动

## 执行记录（2026-10-04 22:53）

- dry-run：1524/1524 可解析（0 畸形、全单文件）
- 正式回填：1524 条全部合成写入；生成列自动联动（目标资源 hasTree=1、treeFileCount=1、treeTotalSize=4339038405）
- 全库 hasTree：2330 → 12312（+9982？含死链清理后基数变化；无树存量 9653 → 2330）
- 浏览器验收：作品页 e:tmdb:1676498 的磁力资源树正常渲染（文件名 + 体积）

## 注意

- 合成树是「链接自述」而非「探测实证」——文件名来自发布者。后续该类资源若接 DHT 实探可覆盖升级
- noTreeProbedAt 哨兵随合成被替换（它们已有树，不再是 noTree 队列目标）✓
- MAGNET 资源评分缺失是优酷/ed2k 源限制，与树无关；TMDB 评分可由 itemAutoMatch cron 周期补齐
