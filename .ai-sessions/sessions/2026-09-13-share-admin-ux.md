# 2026-09-13 share 后台 UX 三连(滚动美化 / 弹窗刷新 / 详情过滤下架)

- 任务:① SearchTable 滚动条美化 + 后台分享列表双滚动条收敛;② 手动匹配成功后自动关闭弹窗并刷新列表;③ C 端详情接口过滤下架资源。
- 文件范围:packages/core(search-table table.tsx / styles)、apps/admin views/admin/share/list(index.tsx/.scss)、backend ShareController / ShareService(detail)、.temp 无新增。
- git 写操作:**是**(每个需求完成即独立提交,只 add 上述文件)。
- 不触碰:codeScope、probers 重构、.task 等其他会话未提交内容。

## 提交记录

- f934d63c fix(share): 后台分享列表滚动体验——收敛双滚动条并美化滚动条样式
- 618c60f1 feat(share): 手动匹配绑定成功后自动关闭弹窗并刷新列表
- b85f3eba fix(share): C 端详情接口过滤下架资源

状态:completed
