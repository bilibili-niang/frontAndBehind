1. 只修改当前生产实际命中的 `frontApps/api/proxy.js`，不改 Koa 路由、前端请求路径或 `/api` 前缀。
2. 在代理函数记录请求 URL、Vercel 请求标识、计算出的后端 URL、后端响应状态和耗时；网络异常时记录并返回 Node 错误的 `code/message/address/port` 等非敏感字段。
3. 新增受 `?diagnostic=1` 控制的诊断响应，供直接请求 `/api/proxy?diagnostic=1` 查看已脱敏的代理配置和最近一次连接错误；普通浏览器 API 响应格式保持不变。
4. 将调试变更提交并推送到 `main`，以触发当前仅部署 `main` 的 Vercel 生产环境。
5. 等待部署后，请求生产 `/api/proxy?diagnostic=1` 与 `/api/share/list`，依据实际错误码确定最终修复方向。诊断日志在问题解决前不会移除。