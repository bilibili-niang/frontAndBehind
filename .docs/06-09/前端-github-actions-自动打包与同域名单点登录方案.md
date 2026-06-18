# 前端 GitHub Actions 自动打包与同域名单点登录方案

## 需求

- 为仓库中的两个前端增加 GitHub 自动打包能力。
- 两个前端未来部署在同一个域名下。
- 尽量为单点登录预留统一入口，避免后续再大改构建配置。

## 改动文件

- `.github/workflows/frontend-build.yml`
- `frontApps/apps/admin/vite.config.ts`
- `mini-app/apps/yesong/config/index.ts`

## 关键代码位置

- `frontApps/apps/admin/vite.config.ts`
  - 新增 `VITE_APP_PUBLIC_BASE` 支持，优先通过环境变量控制部署前缀。
- `mini-app/apps/yesong/config/index.ts`
  - 新增 `TARO_APP_H5_BASENAME` 支持，统一控制 H5 的 `basename` 与 `publicPath`。
- `.github/workflows/frontend-build.yml`
  - 新增 GitHub Actions，分别构建 `admin` 与 `yesong h5`，并上传构建产物。

## 改动作用

- `admin` 可以通过 `VITE_APP_PUBLIC_BASE=/admin/` 部署到同域名子路径。
- `mini-app` H5 可以通过 `TARO_APP_H5_BASENAME=/mini-app` 部署到同域名子路径。
- GitHub Actions 会在 `push`、`pull_request`、手动触发时自动执行前端构建。
- 构建完成后可直接从 Actions 下载产物，再交给 Nginx、对象存储或服务器发布。

## 推荐部署形态

- 主域名示例：`https://example.com`
- 管理后台：`https://example.com/admin/`
- 小程序 H5：`https://example.com/mini-app/`
- 统一登录中心：
  - 方案一：后端签发主域名 Cookie，例如 `Domain=example.com; Path=/`
  - 方案二：统一 SSO 服务，例如 `https://example.com/sso` 或 `https://sso.example.com`

## 单点登录建议

- 如果两个前端都在同一个主域名下，最稳妥的是共享后端登录态 Cookie。
- Cookie 建议至少具备：
  - `HttpOnly`
  - `Secure`
  - `SameSite=Lax` 或按业务需要调整
  - `Domain=example.com`
  - `Path=/`
- 前端请求时需要统一开启 `withCredentials`。
- 如果登录态现在存在 `localStorage`，建议后续逐步迁移到服务端 Cookie，会更适合真正的单点登录。

## GitHub 侧需要的前置操作

- 仓库 `Settings -> Actions -> General` 中开启 Actions。
- 如果构建依赖私有环境变量，需要在 `Settings -> Secrets and variables -> Actions` 中配置。
- 常见可选变量：
  - `VITE_APP_PROXY_TARGET`
  - `VITE_APP_REQUEST_BASE_URL`
  - `TARO_APP_REQUEST_PROXY_TARGET`

## 风险与验证方式

- 风险：
  - 根目录脚本里仍有旧的 `admin/` 路径别名，当前这次没有顺手修复。
  - `admin` 构建依赖环境变量时，若线上接口地址未配置，产物虽能打包但运行时可能请求失败。
  - 单点登录是否能真正打通，还取决于后端登录态是否支持主域共享。
- 验证：
  - 在 GitHub 上手动触发 `Frontend Build` 工作流，确认两个 job 都成功。
  - 下载 `admin-dist` 与 `mini-app-h5-dist`，分别部署到 `/admin/` 与 `/mini-app/`。
  - 访问静态资源，确认路径不再引用错误前缀。
  - 验证一个系统登录后，另一个系统是否能自动识别登录态。
