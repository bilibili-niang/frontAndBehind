# navigation-admin-seed

2026-10-29 mini-app 底栏链路打通时的一次性种子数据。

## 背景

小程序首页底栏读 `GET /navigation/actived?origin=admin`（`ORIGIN_STORE='admin'`），但 `navigation` 表里只有一条 2026-08-23 自动生成的 scene='yesong' 默认导航，scene='admin' 零匹配 → 返回 `{items:{}}` → 底栏不渲染、首页白屏。同时后台装修域 scene 口径三套并存（小程序 'admin' / 导航 UI 写死 'yesong' / 编辑走 `VITE_APP_SCENE` 当时拼写错误 'amdin'）。

## 处理

1. `frontApps/apps/admin/.env` 的 `VITE_APP_SCENE=amdin` 拼写修正为 `admin`
2. `frontApps/packages/decoration/src/components/` 下导航/自定义页/系统页共 5 处硬编码 `SCENE_YESONG` 统一改为读 `import.meta.env.VITE_APP_SCENE`
3. 用本目录 `body.json` 创建 scene='admin' 的激活导航（四 tab，图标走小程序 `MAIN_PAGE_TABS` 内置默认）：
   `curl -X POST http://localhost:3279/api/navigation/create -H "content-type: application/json" -d @body.json`
4. 删除误建的空自定义装修页 `a1afec7daab840cf9cf70f353426e0f8`（22:52 误操作产物）

## 备注

- 同一 scene 仅保留一条激活记录（service 层 create 时自动停用同 scene 其它记录）
- 后台「装修 → 导航管理」后续编辑保存，scene 均随 env 写 'admin'
