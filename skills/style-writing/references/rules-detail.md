# style-writing — rules-detail.md

<!-- 自创变量名与 color-mix 详规 -->

### 4. 禁止自创变量名

```scss
// ❌
--my-custom-color: #fafafa;

// ✅ 改用已有设计令牌
background: var(--ice-color-bg-200);
```

**例外**：允许在**组件/页面级别**定义语义化局部变量，但其值**必须引用已有 CSS 变量**，禁止硬编码新颜色。这类变量仅用于提升可读性，不得引入新的颜色值或设计令牌。

```scss
// ✅ 组件级语义化别名，值引用已有变量
.board-component {
  --board-paper: var(--ice-color-bg-100);
  --board-accent: var(--ice-color-primary);
  --board-text: var(--color-text-base);
}

// ❌ 仍禁止：自创变量且硬编码新颜色
.board-component {
  --my-bg: #f0f0f0;
}
```

### 4.1 颜色透明度：必须使用 `color-mix()`

CSS 变量里存的是完整颜色字符串（如 `#fcfcfc`、`rgba(0,0,0,0.6)`），**不能直接塞进 `rgba()` 第一个参数**。

| 写法 | 是否可用 | 说明 |
|------|---------|------|
| `rgba(var(--ice-color-bg-100), 0.8)` | ❌ **不工作** | `var()` 展开后是 `#fcfcfc`，`rgba(#fcfcfc, 0.8)` 不是合法 CSS 函数调用，整条规则被浏览器丢弃 |
| `color-mix(in srgb, var(--ice-color-bg-100) 80%, transparent)` | ✅ **推荐** | 取 80% 的目标色 + 20% 透明 → α = 0.8；支持任意 CSS 变量 / 颜色形式 |
| `rgb(var(--ice-color-bg-100-rgb) / 0.8)` | ⚠️ 仅当变量层提供 `*-rgb` 拆通道形式时可用 | 项目现行变量是完整颜色字符串，不适用 |
| `rgba(252, 252, 252, 0.8)` | ❌ 违反规则 1，硬编码颜色 | 主题切换失效 |

**写法对照**（百分比 = α × 100%）：

```scss
// ❌ 错误：rgba() 不接受颜色字符串作为第一个参数
background: rgba(var(--ice-color-bg-100), 0.8);
border: 1px solid rgba(var(--color-text-base), 0.12);

// ✅ 正确：用 color-mix(in srgb, <颜色> <百分比>, transparent)
background: color-mix(in srgb, var(--ice-color-bg-100) 80%, transparent);
border: 1px solid color-mix(in srgb, var(--color-text-base) 12%, transparent);
```

**已有透明度阶梯优先**：项目对部分主色已提供透明度变量，能直接用就直接用，不要再 `color-mix`：

```scss
// ✅ 主色 20% 透明已有现成变量，直接用
background: var(--ice-color-primary-02);

// ✅ bg-* 系列没有现成透明变量，用 color-mix
background: color-mix(in srgb, var(--ice-color-bg-100) 80%, transparent);
```

**浏览器支持**：Chrome 111+ / Safari 16.2+ / Firefox 113+（2023 起），admin 后台与小程序 H5 完全覆盖。


<!-- 禁止行内样式详规与例外 -->

### 8. 禁止行内样式（零容忍）

**TSX / Vue 模板中禁止任何形式的行内样式**：

| 类型 | 禁止写法 | 替代方式 |
|------|---------|---------|
| DOM 属性 | `style="..."`、`:style`、`style={{...}}` | `class` + `.scss` |
| 组件 API | `bodyStyle`、`listStyle`、`labelStyle` 等 | `class` + `:deep()` |
| 动态样式 | `:style="{ color: active ? 'red' : '' }"` | `.active { color: ... }` class 切换 |

**唯一例外（运行时动态值）**：经 CSS 变量注入的运行时计算值 `style={{ '--x': 计算值 }}`（进度/延迟/尺寸等 scss 无法承载的数据）；静态布局与颜色仍禁止。

**正确示例**：
```tsx
// ✅ Card 用 class + :deep() 控制
<Card class="my-card">
// .scss: .my-card { :deep(.ice-card-body) { padding: 16px; } }

// ✅ Transfer 用 :deep() 控制内部列表尺寸
<Transfer class="my-transfer">
// .scss: .my-transfer { :deep(.ice-transfer-list) { height: 400px; } }
```

**错误示例**：
```tsx
// ❌ bodyStyle 是行内样式的一种形式
<Card bodyStyle={{ padding: '16px' }}>
// ❌ listStyle 同理
<Transfer listStyle={{ width: '100%', height: '400px' }}>
```


<!-- 类名缩写与嵌套层级详规 -->

### 10. 禁止使用 `&` 缩写生成类名

**严禁使用 SCSS 的 `&` 嵌套来拼接/缩写类名，必须写完整的类名**：

“类名缩写”指的是用 `&` 拼接父选择器名生成新类名的写法，例如 `&__xxx`、`&-xxx`、`&_xxx`、`&--xxx` 等，全部禁止。

| 禁止的写法（类名缩写） | 正确写法（完整类名） |
|------------------------|----------------------|
| `&__inner { ... }`     | `.main-topbar__inner { ... }` |
| `&-item { ... }`       | `.nav-item { ... }` |
| `&_item { ... }`       | `.menu_item { ... }` |
| `&--active { ... }`    | `.btn--active { ... }` |

**原因**：完整类名便于全局搜索（Ctrl+F / Cmd+F），在排查样式问题时能快速定位类名出处；同时避免出现「在 SCSS 里搜不到 `.main-topbar__inner` 这个串」的情况。

**例外**：伪类选择器（`:hover`、`:focus`、`:active`、`:first-child` 等）和伪元素（`::before`、`::after`）允许使用 `&`，因为它们不是“生成新类名”，而是基于当前选择器追加状态/伪元素。

```scss
// ✅ 允许：& 用于伪类、伪元素
.button {
  &:hover { ... }
  &::after { ... }
}

// ❌ 禁止：& 用于拼接/缩写类名
.button {
  &-primary { ... }     // 应写为 .button-primary
  &__icon { ... }       // 应写为 .button__icon
  &_text { ... }        // 应写为 .button_text
  &--active { ... }     // 应写为 .button--active
}
```

### 11. 嵌套层级必须遵循 DOM 嵌套结构

**SCSS 的选择器嵌套层级必须与实际 DOM 的嵌套层级保持一致**，不允许：

- **跨层级扁平嵌套**：DOM 上是 `A > B > C`，但 SCSS 写成 `.a { .c {} }`，跳过中间层。
- **借嵌套强行作用域**：把所有子元素全部塞到根类下做“命名空间”，导致嵌套深度与 DOM 不一致。
- **嵌套深度 > DOM 深度**：用嵌套来制造选择器特异性，而非反映真实结构。

**原则**：

1. **能在 DOM 路径上找到的层级关系，才能在 SCSS 中嵌套**。
2. **DOM 上是兄弟/独立节点的元素，SCSS 中也必须是平级、独立的选择器**，不要塞到同一个父选择器下嵌套。
3. **嵌套只用来表达“父子/后代”关系**，不用来表达“逻辑归属”。
4. 嵌套层级建议 ≤ 3 层；超过 3 层通常说明 DOM 结构本身需要拆分组件，或样式应改为平铺写法。

**示例**：

假设 DOM 结构如下：

```html
<div class="main-layout">
  <header class="main-layout-header">
    <div class="main-layout-header-logo"></div>
  </header>
  <main class="main-layout-content"></main>
</div>
```

```scss
// ✅ 嵌套层级与 DOM 一致：layout > header > logo，content 与 header 平级
.main-layout {
  display: flex;

  .main-layout-header {
    height: 56px;

    .main-layout-header-logo {
      width: 120px;
    }
  }

  .main-layout-content {
    flex: 1;
  }
}

// ✅ 也可以全部平铺写（推荐，搜索更友好）
.main-layout { display: flex; }
.main-layout-header { height: 56px; }
.main-layout-header-logo { width: 120px; }
.main-layout-content { flex: 1; }

// ❌ 跨层级嵌套：DOM 上 logo 是 header 的子元素，不能直接挂在 .main-layout 下
.main-layout {
  .main-layout-header-logo { width: 120px; }
}

// ❌ 用 & 缩写 + 把所有子节点平铺到根下做“命名空间”：
//    既违反规则 10（类名缩写），也违反规则 11（嵌套层级与 DOM 不一致）
.main-layout {
  &-header { height: 56px; }
  &-header-logo { width: 120px; }
  &-content { flex: 1; }
}
```
