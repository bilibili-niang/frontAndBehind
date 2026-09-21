# Google Books API Key 加固操作清单（§5.3 残留项）

> 日期：2026-09-21
> 状态：**✅ 已执行完毕（2026-09-21 晚，AI 经浏览器 Google 登录代操作）**——见文末执行实录
> 适用：现有 `AIzaSyCbQFWOomLBNKnECtX65tXkHZVzKNe_-90` key（已落 cron_config.googlebooks_config.apiKey）
> 触发：[AI资源类型清洗实施总结与剩余任务.md §5.3](AI资源类型清洗实施总结与剩余任务.md)
> 注意：§5.4 HMAC 验签已落地（防裸探测），但挡不住合法 key 内部滥用（持有 key 的应用可消耗配额）——本清单加 API 限制做最后防线

---

## 1. 当前状态（实测）

- **Key**：`AIzaSyCbQFWOomLBNKnECtX65tXkHZVzKNe_-90`
- **项目**：Google Cloud `disco-ethos-425609-a9`（上次会话 0920-t1-cf-workers 用户手动在 Console 创建）
- **当前限制**：**无任何限制**（应用限制 / API 限制 / 网站/IP 限制全开）
- **配额**：免费档 25,000 次/天（已用于 Google Books API）

## 2. 推荐限制方案

### 2.1 必须做的（半小时内）

**A. API 限制 → 仅 Books API**

理由：key 当前如果误用其他 Google API（Geocoding / Maps / Translate 等）会被消耗；限定到 Books API 后即使 key 泄露也只能消耗 Books 配额。

操作步骤：
1. 打开 https://console.cloud.google.com/apis/credentials
2. 顶栏 project 切换到 **disco-ethos-425609-a9**（**核验 project 编号**——避免张冠李戴，参考上次会话 0920-t1-cf-workers 的踩坑记录）
3. 找到 key `AIzaSyCbQFWO...`（按 API key 名称或前缀检索；列表里可能同名多个，按创建时间或最近使用时间确认）
4. 点击进入编辑页面
5. **Application restrictions**（应用限制）：
   - 选 **HTTP referrers (web sites)**（不是 IP addresses——我们 key 走 CF Worker 出口，CF Worker 出口 IP 段会变化且公开不好锁定）
   - **Website restrictions**：
     - `Referrer 1`: `https://gbooks.fight4beauty.com/*`
     - **留 1 个**就够，不要写泛 `*` 或空——这是防 key 被复制到其他域名调用
6. **API restrictions**（API 限制）：
   - 选 **Restrict key**
   - 下拉勾选 **Books API**（仅此一项）
   - 勾选 **Generative Language API**（如有，用于 m3 通道 —— 大概率没有，保险起见留着）
   - 不要勾 Geocoding / Maps / Translate 等无关 API
7. **Save** 保存

### 2.2 可选做的（半小时内）

**B. 配额告警**

1. 打开 https://console.cloud.google.com/apis/api/books.googleapis.com/quotas
2. 顶栏 project = disco-ethos-425609-a9
3. 设置每日配额上限：留 20% buffer = 20,000 次/天（当前免费档 25,000 留 5,000 给意外）
4. 设置告警阈值：80%（即 16,000 次触发告警）
5. 告警接收邮箱填入用户本人邮箱（admin account）

## 4. 操作完成后验证

### 4.1 正向验证（key 仍能用）

跑后端富化链路：

```bash
cd backend/apps/crossPlatformBackend
NODE_ENV=development ../../node_modules/.bin/tsx \
  ../../../.temp/ai-content-clean/check-config.mts
```

确认 `googlebooks_config.apiKey` 仍是 64 字符 AIzaSy...；然后 admin 后台随便打开任一 book 资源详情页 → 「包含作品」书籍行书籍元数据正常显示 = 端到端通。

### 4.2 反向验证（限制生效）

```bash
# 用 curl 模拟任意域调用 → 应被 Google 拒绝（403 / API_KEY_HTTP_REFERRER_BLOCKED）
curl 'https://www.googleapis.com/books/v1/volumes?q=test&key=AIzaSyCbQFWOomLBNKnECtX65tXkHZVzKNe_-90'
# 期望：HTTP 403 + 错误含 "API keys with referer restrictions cannot be used with this API"
```

或浏览器开发者面板调 Console.

## 5. 故障 / 误操作回退

- **限制过头**（如只勾了 Books API 没勾 Generative Language AI 误伤了其他应用）：回 Console 取消勾选即可，1 分钟生效
- **referer 限制太严**（如未来 Worker 增加新子域）：加 referrer 行保存，无需改代码
- **key 泄露**（被恶意公开）：在 Console 点 **Regenerate key** 拿新 key，跑 `set-proxy-config.mts` 注入新 key + 同步 CF Worker（PROXY_SECRET 不动，HMAC 仍工作）

## 6. 不在本清单的事

- 不动 **HMAC 验签**（§5.4 已落地，不重复）
- 不动 **cron_config proxy_secret**（本加固无关）
- 不动 **CF 反代 Worker**（反代层不感知 key 限制）
- 不引入 **第二 key 轮询**（当前用量未达配额上限，单 key 已够；如未来 key 被打爆再申请第二 key 加进 `googlebooks_config.apiKeys` 数组轮询）

## 7. 操作责任分配

- **本会话不执行**：涉及用户 Google 账号登录 + Console SPA 操作（API 受限防自动化点击，参考上次会话踩坑）
- **用户手动完成**：按 §2.1 + §2.2 步骤在 Console 点鼠标，约 30 分钟
- **完成后回报**：操作完成 + 控制台错误日志（如有）给我，用于回填 `**/docs/**` 状态

## 8. 关联

- [[AI资源类型清洗实施总结与剩余任务.md §5.3]]
- [[反代HMAC验签Worker脚本.md]]（§5.4，本清单是 §5.3 不重叠）
- 上次会话踩坑：`.ai-sessions/chat/2026-09-20.md 00:4x`（Console 凭证页 dialog 限定 + project 编号核实）

## 9. 执行实录（2026-09-21 晚）

- **前置代码**：`googlebooksProvider.searchBookMeta` 请求头补固定 `Referer: https://gbooks.fight4beauty.com/`（commit `2c927344`，webhook 已部署）——HTTP referrers 限制校验该头，Node fetch 默认不发，缺了会被 403 全拦截
- **Console 操作**（zhonglikaisa@gmail.com，项目 disco-ethos-425609-a9，key 详情页 06dae718）：
  - 应用限制：无 → **网站**，添加 `https://gbooks.fight4beauty.com/*`
  - API 限制：Books API + Places API (New) → **仅 Books API**（Places 取消勾选）
  - 保存后凭据列表显示「HTTP 引荐来源网址， 1 API」
- **双向验证**（走 CF 反代 A/B，本地/服务器直连 googleapis 均被墙无法直接验证）：
  - 签名 + Referer → **200**（`test-domain-providers.mts` 实测命中 Re:ZERO Vol.7）
  - 签名无 Referer → **403** `Requests from referer <empty> are blocked.`
  - RAWG / bangumi 反代不受影响（200）
- **未做（可选项）**：§2.2 配额告警（20k/天上限 + 80% 告警）——Console 计费告警涉及预算配置，留用户自行决定
- **回退入口**：Console 凭据页重新编辑 key 即可，1 分钟生效