# gen-default-avatar（生成 public/defaultAvatar.png）

> 创建：2026-09-13　用途：生成 admin 应用 public 目录下的默认头像 PNG

## 背景

远程库 `icestone` 用户（及历史数据）的 `avatar` 字段存的是 `/defaultAvatar.png`，但 admin 应用 `public/` 目录下从来没有这个文件，导致账号设置页（/setting/profile）头像破图 404。

本脚本不依赖任何图像库，用 Node 内置 `zlib` 手写 PNG 编码，生成一张 256×256 的圆底人形剪影默认头像。

## 用法

```bash
node .temp/gen-default-avatar/gen-png.mjs
```

输出：`frontApps/apps/admin/public/defaultAvatar.png`

## 配套代码

`frontApps/apps/admin/src/views/setting/profile/index.tsx` 的 `resolveAvatarSrc()`：
应用部署在 `/pkg-admin/` 子路径，库里存的根绝对路径 `/defaultAvatar.png` 会被浏览器解析到域名根 404，
该函数统一补 `import.meta.env.BASE` 前缀；完整 URL（http/data/blob）原样返回。

## 注意

- 若 dev server 已在跑，新增 public 文件后无需重启，直接刷新页面即可生效。
- 线上生产 base 为 `/`（见 vite.config.ts publicBase 逻辑），前缀补 `/` 后与现状一致，无影响。
