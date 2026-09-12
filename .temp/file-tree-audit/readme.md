# 文件树数据审计与各平台爬取实测

## 干什么

2026-09-12 排查「部分爬取资源的文件树不对，只爬一层」问题：

1. `stats.js` — 直连远程库统计 share 表各平台 fileTree 数据特征
   （平台分布 / 树深度 / fileCount 与实际节点背离 / 空目录 / probedAt 按日分布）
2. `probe-test.mts dump` — 打印库内疑似样本的完整树结构对照
3. `probe-test.mts probe` — 各平台随机抽活链资源，用当前 probeShare 实测并输出树形态
4. `probe-test.mts diag` — 定向诊断（阿里 root 原始返回 / 百度 reason 明细 / 同链重测波动率）

## 怎么跑

```bash
# 统计（node 直连 .env 的 DATABASE_*）
node .temp/file-tree-audit/stats.js

# dump / probe / diag（复用 app 内探测代码，需 tsx）
cd backend/apps/crossPlatformBackend
npx tsx ../../../.temp/file-tree-audit/probe-test.mts dump
npx tsx ../../../.temp/file-tree-audit/probe-test.mts probe
npx tsx ../../../.temp/file-tree-audit/probe-test.mts diag
```

## 结论速记（2026-09-12 实测 + 处置结果）

- 库内 321 条有树，其中 177 条（55%）probedAt=2026-09-03（百度递归 09-08 实装前的旧逻辑产物）——「只爬一层」最大来源是旧数据
- **处置**：已用「更新文件树」`scope=stale` 批刷修复（103 条百度旧树经多轮补刷至个位数残余，断网拖尾由自愈监控收尾）；夸克 99 条旧树全量分析健康（深度1=0）未刷
- 百度：递归正常；树空的三个原因 = 需码未提供（数据缺码）/ 骨架页波动（同链时好时坏）/ 列表处罚态
- 夸克：递归全部正常；fileCount 字段是顶层条目数不是总数（fc=1 但树 161 节点）
- 阿里：递归正常；「file_count=1 但 root list 返回空」为**平台屏蔽内容**（分享者 file_infos 被抹空、三个不同分享者的同名分享全空壳、分享页显示"该文件夹下没有分享的文件"）——已修 aliyunProber 空 root 置 null + 清理 8 条空壳存量
- 活链无树 51 条 = 全部缺提取码（百度 37 / 阿里 10 / 夸克 4），百度/夸克可走提码找回管线
- probe-test.mts 的 platform 列显示 undefined 是脚本 SELECT 漏选该列，不影响结论
