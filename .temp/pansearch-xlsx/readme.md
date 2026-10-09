# 网盘搜索站清单 + 网盘链接表格转换脚本

## 任务一：网盘搜索站清单（2026-10-09 上午）
用 ZCode 内置浏览器在必应/百度/搜狗/360 四个搜索引擎、7 组关键词下搜索「网盘搜索站」，汇总 56 个站点生成 `C:\Users\icestone\Downloads\网盘搜索站清单_2026-10-09.xlsx`。
- 脚本：`build_xlsx.py`（样式复用 spreadsheets skill 的 templates/base.py）

## 任务二：现成网盘链接表格（2026-10-09 下午，用户澄清后的真实需求）
用户要的是「网上现成的、内容全是网盘链接、可直接批量导入的表格」，不是自整理清单。

### 找到的最佳来源
GitHub 仓库 **acoooder/aliyunpanshare**（1666+ 星）：「百度网盘、夸克网盘、阿里云盘影视资源分享，每日发布最新资源」。
- 1262 个 md 文件，全部是标准 Markdown 表格（资源名称|资源类型|分享链接|发布时间）
- 原始 59095 表格行，去重后 **35085 条唯一分享链接**（夸克 29840 / 阿里 4099 / 百度 1145 / 迅雷 1）
- 最近更新 2026-09-30，持续活跃
- 仓库页 https://github.com/acoooder/aliyunpanshare

### 交付物（均在 C:\Users\icestone\Downloads\）
1. `网盘链接汇总表_aliyunpanshare_2026-10-09.xlsx` —— 合并去重后的可直接导入表单（列：序号/资源名称/资源类型/网盘平台/分享链接/提取码/发布时间/来源文件；1112 行带提取码，从链接 pwd 参数拆出）
2. `aliyunpanshare-main.zip` —— 浏览器下载的仓库原始包（2.8MB）
3. `网盘链接表格_aliyunpanshare/` —— 解压目录（1262 个原始 md 表格）

### 脚本
- `merge_md_to_xlsx.py`：解析全部 md 表格行 → 按基链接去重 → 拆 pwd 提取码 → write_only 模式写 xlsx。内容零改动，仅格式转换。
- 坑：openpyxl write_only 模式不支持 `ws.cell()` 随机访问，表头样式须用 `WriteOnlyCell`；IAB 浏览器下载事件在下载开始时即触发，zip 需等落盘稳定后用 `unzip -t` 校验完整性（第一次 1.8MB 截断，重试等 90s 后 2.8MB 完整）。

## 其他评估过的来源（未采用）
- `ctwj/urldb`（478 星）：自建网盘资源数据库系统的代码仓，不带现成数据，是工具不是表格。
- `laoma528/awesome-zhuiju-free`：资源站导航指南，明确不托管作品链接。
- 豆瓣笔记 870707603：反爬拦截打不开。
