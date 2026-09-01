
## 分享社区页面卡片优化方案

### 优化目标
提升分享社区页面的视觉吸引力，优化卡片hover效果和整体背景色。

### 修改文件

#### 1. `frontApps/apps/admin/src/components/share-card/index.scss`
**优化hover效果：**
- 将 `--ice-shadow-*` 替换为推荐的 `--ui-glass-shadow` 和 `--ui-glass-shadow-hover`
- 添加border颜色变化，增强hover反馈
- 调整过渡动画时间曲线，更流畅

**优化卡片基础样式：**
- 添加 `border: 1px solid var(--color-border-base)` 边框
- 封面图缺失时添加渐变背景
- 优化 `backdrop-filter` 效果

**修改内容：**
```scss
.share-card {
  background: var(--ice-color-bg-300);
  border: 1px solid var(--color-border-base);
  border-radius: var(--radius-lg);
  box-shadow: var(--ui-glass-shadow);
  overflow: hidden;
  cursor: pointer;
  transition: transform 0.25s var(--ease-out), 
              box-shadow 0.25s var(--ease-out),
              border-color 0.25s var(--ease-out);

  &:hover {
    transform: translateY(-4px);
    box-shadow: var(--ui-glass-shadow-hover);
    border-color: var(--color-border-secondary);
  }

  &__cover {
    position: relative;
    aspect-ratio: 2 / 3;
    overflow: hidden;
    background: linear-gradient(135deg, 
      var(--ice-color-bg-400) 0%, 
      var(--ice-color-bg-200) 100%);
    
    img { /* 保持原有 */ }
  }

  &__cover-placeholder {
    /* 保持原有，已符合规范 */
  }
  
  // 其他子元素保持原有样式
}
```

#### 2. `frontApps/apps/admin/src/views/share/home/index.scss`
**添加页面背景色：**
```scss
.share-home {
  max-width: 1280px;
  margin: 0 auto;
  padding: 56px 16px 16px;
  background: var(--ice-color-bg-200);  // 新增：浅灰背景
  
  // 其他样式保持原有
}
```

#### 3. `frontApps/apps/admin/src/components/share-card/index.tsx`
**移除行内样式（违反规范）：**
- 当前第70行使用了 `style={{ backgroundColor: platformColor, color: '#fff', border: 'none' }}`
- 改用CSS class + CSS变量实现平台颜色

**修改方案：**
```tsx
// 将内联样式改为class
<Tag 
  class="share-card__platform" 
  style={{ 
    backgroundColor: `var(--platform-color-${item.platform.toLowerCase()})`, 
    color: '#fff', 
    border: 'none' 
  }}
>
  {platformLabel}
</Tag>

// 或者更简单的方式：在SCSS中为每个平台定义class
// 如: .share-card__platform--aliyun { background-color: #1677ff; }
```

### 执行顺序
1. 先修改 `share-card/index.scss` 优化卡片样式和hover效果
2. 修改 `share-home/index.scss` 添加页面背景色
3. 修改 `share-card/index.tsx` 移除行内样式（如有必要）

### 验证要点
- hover效果流畅自然
- 页面整体有背景色，视觉层次分明
- 卡片有边框，hover时边框颜色变化
- 暗色模式下样式正常（CSS变量自动适配）
- 移动端样式正常（768px以下断点）
