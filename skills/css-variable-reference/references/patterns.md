# css-variable-reference — patterns.md

<!-- 常用模式速查 -->

## 常用模式速查

### 卡片样式
```scss
.my-card {
  background: var(--ice-color-bg-300);
  border: 1px solid var(--color-border-base);
  border-radius: var(--radius-lg);
  box-shadow: var(--ui-shadow-soft);
  transition: box-shadow var(--interaction-transition) var(--interaction-easing);

  &:hover {
    box-shadow: var(--ui-shadow-soft-hover);
  }
}
```

### 表格行
```scss
.table-row {
  border-bottom: 1px solid var(--color-border-split);
  color: var(--color-text-base);

  &:hover {
    background: var(--ui-bg-hover);
  }
}
```

### 主按钮
```scss
.btn-primary {
  background: var(--ice-color-primary);
  color: #fff;
  border-radius: var(--radius-md);

  &:hover {
    background: var(--ice-color-primary-600);
  }

  &:active {
    background: var(--ice-color-primary-700);
  }
}
```

### 危险操作
```scss
.btn-danger {
  color: var(--ice-color-danger);

  &:hover {
    color: var(--ice-color-danger-hover);
  }

  &:active {
    color: var(--ice-color-danger-active);
  }
}
```

### 输入框
```scss
.my-input {
  background: var(--ui-bg);
  border: 1px solid var(--color-border-base);
  border-radius: var(--radius-sm);
  color: var(--color-text-base);
  font-size: var(--text-sm);

  &::placeholder {
    color: var(--color-text-secondary);
  }

  &:focus {
    border-color: var(--ice-color-primary);
  }

  &:disabled {
    color: var(--color-text-disabled);
    background: var(--ice-color-bg-100);
  }
}
```

### 标签/徽章
```scss
.badge {
  background: var(--ice-color-primary-50);
  color: var(--ice-color-primary-600);
  border-radius: var(--radius-sm);
  font-size: var(--text-xs);
}
```

---
