# ButtonEffect 渐变边框光晕按钮组件

基于 Figma 设计稿实现的 Vue 3 按钮组件，具有渐变边框、鼠标跟随光晕和点击波纹效果。

## 特性

- **渐变边框效果**：支持 7 种预设渐变配色
- **鼠标跟随光晕**：悬停时内部光晕跟随鼠标移动
- **点击波纹动画**：点击时产生扩散波纹效果
- **多种尺寸**：small、default、large 三种尺寸
- **状态支持**：禁用状态、加载状态
- **深色模式**：自动适配深色主题
- **无障碍支持**：支持键盘导航和减少动画偏好

## 安装

组件位于 `@pkg/ui` 包中，确保已安装依赖：

```bash
pnpm add @pkg/ui
```

## 基础用法

### 1. 引入组件

```tsx
import ButtonEffect from '@pkg/ui/src/components/buttonEffect'
```

### 2. 基本使用

```tsx
// 默认按钮
<ButtonEffect text="点击我" />

// 使用插槽
<ButtonEffect>自定义内容</ButtonEffect>
```

## Props 属性

| 属性名 | 类型 | 默认值 | 说明 |
|--------|------|--------|------|
| text | string | 'Button' | 按钮文本 |
| type | `'default' \| 'primary' \| 'success' \| 'warning' \| 'danger' \| 'info'` | 'default' | 按钮类型，影响默认渐变配色 |
| size | `'small' \| 'default' \| 'large'` | 'default' | 按钮尺寸 |
| gradient | `'blue' \| 'purple' \| 'orange' \| 'green' \| 'pink' \| 'cyan' \| 'rainbow'` | undefined | 渐变类型，优先级高于 type |
| disabled | boolean | false | 是否禁用 |
| loading | boolean | false | 是否加载中 |
| round | boolean | false | 是否圆角 |
| block | boolean | false | 是否块级按钮（宽度100%） |
| customClass | string | '' | 自定义类名 |

## 事件

| 事件名 | 说明 | 参数 |
|--------|------|------|
| click | 点击事件 | (event: MouseEvent) |

## 使用示例

### 按类型使用

```tsx
// 默认蓝色渐变
<ButtonEffect text="默认按钮" />

// 主要按钮（蓝色）
<ButtonEffect text="主要按钮" type="primary" />

// 成功按钮（绿色）
<ButtonEffect text="成功按钮" type="success" />

// 警告按钮（橙色）
<ButtonEffect text="警告按钮" type="warning" />

// 危险按钮（粉色/红色）
<ButtonEffect text="危险按钮" type="danger" />

// 信息按钮（青色）
<ButtonEffect text="信息按钮" type="info" />
```

### 按尺寸使用

```tsx
<ButtonEffect text="小按钮" size="small" />
<ButtonEffect text="默认按钮" size="default" />
<ButtonEffect text="大按钮" size="large" />
```

### 渐变配色

```tsx
// 直接指定渐变配色（优先级高于 type）
<ButtonEffect text="紫色渐变" gradient="purple" />
<ButtonEffect text="橙色渐变" gradient="orange" />
<ButtonEffect text="绿色渐变" gradient="green" />
<ButtonEffect text="粉色渐变" gradient="pink" />
<ButtonEffect text="青色渐变" gradient="cyan" />

// 彩虹渐变（流动动画效果）
<ButtonEffect text="彩虹渐变" gradient="rainbow" />
```

### 状态示例

```tsx
// 禁用状态
<ButtonEffect text="禁用按钮" disabled />

// 加载状态
<ButtonEffect text="加载中" loading />

// 圆角按钮
<ButtonEffect text="圆角按钮" round />

// 块级按钮
<ButtonEffect text="块级按钮" block />
```

### 组合使用

```tsx
<ButtonEffect
  text="提交"
  type="primary"
  size="large"
  :loading="isLoading"
  @click="handleSubmit"
/>
```

### 在 Vue 组件中的完整示例

```vue
<template>
  <div class="button-demo">
    <h3>基础用法</h3>
    <div class="button-row">
      <ButtonEffect text="默认" @click="handleClick" />
      <ButtonEffect text="主要" type="primary" />
      <ButtonEffect text="成功" type="success" />
      <ButtonEffect text="警告" type="warning" />
      <ButtonEffect text="危险" type="danger" />
    </div>

    <h3>渐变配色</h3>
    <div class="button-row">
      <ButtonEffect text="蓝色" gradient="blue" />
      <ButtonEffect text="紫色" gradient="purple" />
      <ButtonEffect text="橙色" gradient="orange" />
      <ButtonEffect text="绿色" gradient="green" />
      <ButtonEffect text="彩虹" gradient="rainbow" />
    </div>

    <h3>尺寸变体</h3>
    <div class="button-row">
      <ButtonEffect text="小尺寸" size="small" />
      <ButtonEffect text="默认尺寸" />
      <ButtonEffect text="大尺寸" size="large" />
    </div>

    <h3>状态示例</h3>
    <div class="button-row">
      <ButtonEffect text="禁用" disabled />
      <ButtonEffect text="加载中" :loading="true" />
      <ButtonEffect text="圆角" round />
    </div>

    <h3>块级按钮</h3>
    <ButtonEffect text="块级按钮" block type="primary" />
  </div>
</template>

<script setup lang="ts">
import ButtonEffect from '@pkg/ui/src/components/buttonEffect'

const handleClick = (event: MouseEvent) => {
  console.log('按钮被点击', event)
}
</script>

<style scoped>
.button-demo {
  padding: 20px;
}

.button-row {
  display: flex;
  gap: 16px;
  margin-bottom: 20px;
  flex-wrap: wrap;
}

h3 {
  margin: 20px 0 12px;
  font-size: 16px;
  color: #333;
}
</style>
```

## 渐变配色对照表

| 渐变名称 | 起始色 | 中间色 | 结束色 | 适用场景 |
|----------|--------|--------|--------|----------|
| blue | #667eea | #3b82f6 | #06b6d4 | 主要操作、默认按钮 |
| purple | #8b5cf6 | #a855f7 | #ec4899 | 特色功能、VIP |
| orange | #f97316 | #f59e0b | #eab308 | 警告、提示 |
| green | #10b981 | #22c55e | #84cc16 | 成功、确认 |
| pink | #ec4899 | #f43f5e | #f97316 | 危险、删除 |
| cyan | #06b6d4 | #0ea5e9 | #3b82f6 | 信息、次要 |
| rainbow | 多色流动 | 多色流动 | 多色流动 | 特殊展示 |

## 技术实现

### 渐变边框实现

使用 CSS mask 技术实现渐变边框效果：

```scss
.button-effect__border {
  background: linear-gradient(135deg, var(--gradient-start), var(--gradient-mid), var(--gradient-end));
  -webkit-mask:
    linear-gradient(#fff 0 0) content-box,
    linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
}
```

### 鼠标跟随光晕

通过 Vue 响应式变量追踪鼠标位置，使用 CSS 变量传递坐标：

```tsx
const mouseX = ref(50)
const mouseY = ref(50)

const onMouseMove = (e: MouseEvent) => {
  const rect = el.getBoundingClientRect()
  mouseX.value = ((e.clientX - rect.left) / rect.width) * 100
  mouseY.value = ((e.clientY - rect.top) / rect.height) * 100
}
```

### 点击波纹效果

使用 CSS 动画实现波纹扩散：

```scss
@keyframes button-ripple {
  0% {
    transform: scale(1);
    opacity: 0.6;
  }
  100% {
    transform: scale(50);
    opacity: 0;
  }
}
```

## 浏览器兼容性

- Chrome 88+
- Firefox 78+
- Safari 14+
- Edge 88+

> 注意：使用 `color-mix()` 和 `mask` 等现代 CSS 特性，旧版浏览器可能不支持。

## 更新日志

### v1.0.0

- 初始版本发布
- 支持 7 种渐变配色
- 实现渐变边框、鼠标光晕、点击波纹效果
- 支持深色模式
- 支持无障碍访问
