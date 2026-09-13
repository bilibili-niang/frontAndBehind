# Changelog

本文件记录 CodeScope 的显著变更。格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)。

## [0.1.0] - 2026-09-13

首个 MVP 封版（总纲 M1 范围：A2/B1/B2/B3/C1/C4/D1~D3/E1/F4~F6 全部落地）。

### Added（引擎）
- 五阶段分析管线 `analyze(root, options)`：入口发现 → 文件扫描（gitignore/picomatch 排除）→ 符号提取（ts-morph）→ 引用解析（tsconfig paths 别名，含 references 展开）→ 结论分析（未引用文件/未引用导出）→ 索引写盘（原子写 tmp+rename）
- CLI 入口 `pnpm codeScope:cli`
- 引擎单测 46 例（scan/extract/resolve/detect/version）+ F4 渗透自测 7 例，合计 53 例全绿
- 基准实测：koa（4 文件 0 误报）、typescript-src（89 文件 1.1s）、admin 宿主（166 文件/648 符号/475 边，130 未引用文件/195 未引用导出，与 CLI 一致）

### Added（客户端，Electron 31 + Vue 3.5 + Pinia）
- 三进程模型（F6）：worker_threads 隔离解析（GUI 永不陪葬）、崩溃退避 1s/2s + 同任务 3 次熔断、engine:health 事件、单实例锁
- 安全基线（F4）：contextIsolation + sandbox + 禁 Node、IPC 白名单 + zod 入参校验 + realpath 越界断言、will-navigate/setWindowOpenHandler 拦截、生产禁 devTools
- 配置层（F5）：settings/projects/project-state 三层 schema + 原子写 + 损坏自愈（.bak）
- 三栏工作台（E1）：顶部工具栏（项目下拉/扫描/视图切换/状态栏），左栏统计，中部依赖图/清单双视图，右栏详情
- 依赖图（C1/C4）：G6 v5 力导向画布 + 未引用着色（不可达红/动态疑似橙/正常灰）+ 工具条（缩放/适配）+ 图例
- 问题清单（D1/D2）：类型卡片双色计数总览 + 档位/关键词筛选与分页明细表
- 代码详情（D3 MVP）：右栏文件内容 pre + 行号 + 定义行高亮 + 引用位置列表
- 查询通道：issues:summary / issues:query / graph:query / file:read / refs:query（消费 AnalyzeManager 内存态）
- E2E 钩子：`CODESCOPE_E2E_PROJECT` 环境变量自动打开项目并扫描

### Security
- `system:openExternal` 仅允许 https；`system:openPath` 白名单 userData 前缀；`file:read` resolve+realpath 双层项目边界断言
- CSP `script-src` 含 `unsafe-eval`（antd cssinjs 需要，阶段 5 复核收紧项）

### Known Issues
- renderer 截图自动化在 GPU 合成窗口下不可用（PrintWindow 截空白帧），视觉验收依赖 E2E 数据断言 + 手动走查
- C2 符号级视图、目录聚合下钻、F5 viewState 持久化、shiki 语法高亮为阶段 5+ 范围

## [Unreleased]
- C2 符号级视图与面包屑
- P3 设置页（内存上限/自动重试次数，F6 §4.3）
- P5 导出
- CSP 收紧复核
