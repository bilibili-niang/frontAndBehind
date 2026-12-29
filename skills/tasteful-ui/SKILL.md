---
name: tasteful-ui
description: 品味化界面评审与浏览器实测。Invoke when 评审或对比界面截图、视觉改版拿不准该保留什么、或前端改动需按 §15 做桌面与手机实测时。保留现有设计系统与变量，用表达/解释/决策三透镜定位最值得改的一处；与 frontend-design（创作）、page-design（流程）分工。
---

# tasteful-ui（品味化界面评审）

> 来源：[DonkeyKing01/tasteful-ui-skill](https://github.com/DonkeyKing01/tasteful-ui-skill) v3.1（MIT，2026-12-15 最后推送）。按项目规范本地化引入：只取评审与实测方法论，不引入上游 68 份第三方风格参考，避免其硬编码色值描述冲击 `--ice-color-*` 变量纪律。

## 何时使用

- 评审、对比两张截图或两版实现，只报告问题不改文件（AGENTS.md §3.6）
- 视觉改版拿不准「保留什么、改哪一处最值得」
- 前端改动完成后按 AGENTS.md §15 做浏览器自测，核验桌面与手机（768/540 断点）布局与主操作闭环
- 判断首屏焦点、图片裁切、数值可比性、主操作是否就近

## 何时不使用

- 从零设计页面或走完整改版流程 → `page-design` + `frontend-design`
- 只写样式或查变量值 → `style-writing` + `css-variable-reference`
- 决定组件是否抽离 → `component-extract`
- 提交前代码审查 → `code-review-checklist`

## 强制阅读

- AGENTS.md §2（C 端定位）、§7.3（样式约束）、§15（前端改动默认浏览器自测）
- `frontend-design`（反模板化两遍法）、`page-design`（六步流程与六态自检）
- `style-writing` + `css-variable-reference`（评审后落地时的变量纪律）

## 核心规则（Must Follow）

### 1. 先守住现有契约

评审与改版以「保留产品词汇、设计系统、无障碍、技术栈与行为」为前提。颜色、圆角、间距、字号、动效一律引用既有 CSS 变量（`--ice-color-*` / `--color-text-*` / `--radius-*` / `--text-*` / `--interaction-transition`），禁止因参考图引入硬编码值；业务组件只从 `@pkg/ui` 导入，禁止直引第三方 UI 库或写行内样式。

### 2. 按任务选一把透镜

| 透镜 | 要问的问题 | 项目内参照 |
|------|-----------|-----------|
| **表达** | 首屏的情绪与视觉语言，能否延续到真实内容？裁切后主体关系是否仍成立？ | `frontApps/apps/admin/src/components/landing/` |
| **解释** | 看图能否预测结果？沿着图形、标签与控件走一遍某次变化是否自洽？数值能否纵向比？ | `frontApps/apps/admin/src/views/share/home/index.tsx`、`views/market/chartTheme.ts` |
| **决策** | 手机上能否在一处识别正确条目、看到后果并直接动手？比较时是否沿共同属性纵向读、跨单条横向读？ | `frontApps/apps/admin/src/views/admin/share/list/`、`src/components/ShareResourceActions/` |

### 3. 不确定时只比有争议的区域

用**相同内容、相同尺寸、真实状态**对比局部；方向明确时，把第二轮精力投在最难的交互而非反复换构图。文字密集页须检查目标语言真实换行，以及最长真实条目与控件的并排效果。

### 4. 浏览器实测再给结论

桌面 + 窄屏手机均要看；改版需保留原版对照。走完主操作（含一个吃力状态）再返回。用极值与真实长文本检查裁剪、可读性、对比度、相关数值/总计是否仍指向同一对象；验证触摸与键盘可用性、当前选中态与焦点变化、语义色保留、`prefers-reduced-motion` 降级。

### 5. 改动要「挣得占位」

与同尺寸同状态的最强现有版本对比：什么变好、什么变难？收益不明确就保留原版。报告必须写明关键视觉决策、实际走查路径与遗留限制，并**区分「浏览器里实际看到的」与「从代码推断的」**。

## 项目适配

- 与 `frontend-design` 分工：本 skill 管「评审 / 对比 / 实测」，`frontend-design` 管「创作与反模板化自检」；改版任务先走 `page-design` 六步流程，再用本 skill 做第 5 步与验收。
- 检索锚点：评审结论引用 `文件:行号` 与可见标签 / i18n key，便于从页面元素反查代码（AGENTS.md §7.11）。
- 风格参考按需访问上游 `tasteful-ui/references/catalog.md`（68 份），仅借鉴构图关系，不照搬其配色与字体。

## Checklist

- [ ] 守住 `--ice-color-*` 变量体系与 `@pkg/ui` 边界，无硬编码与行内样式
- [ ] 已选对透镜（表达 / 解释 / 决策），对比内容、尺寸、状态等价
- [ ] 保留首稿最强部分，仅针对有争议区域试第二版
- [ ] 桌面与手机（768/540）实测，走完主操作并返回
- [ ] 极值 / 最长真实条目、焦点、键盘、对比度、reduced-motion 已核验
- [ ] 报告区分实测所见与代码推断，写明收益、代价与遗留限制

## 详细参考（references/）

- [art-direction.md](references/art-direction.md)：五类构图练习（像套件、主图 incidental、页面平淡、没有安静区、手机像缩小桌面）
