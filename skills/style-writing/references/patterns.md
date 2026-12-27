# style-writing — patterns.md

<!-- 常用模式速查 -->

## 常用模式速查

### 卡片
```scss
.ice-card {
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

### 按钮
```scss
.ice-btn-primary {
  background: var(--ice-color-primary);
  color: #fff;
  border-radius: var(--radius-md);

  &:hover { background: var(--ice-color-primary-600); }
  &:active { background: var(--ice-color-primary-700); }
}
```

### 输入框
```scss
.ice-input {
  background: var(--ui-bg);
  border: 1px solid var(--color-border-base);
  border-radius: var(--radius-sm);
  color: var(--color-text-base);
  font-size: var(--text-sm);

  &::placeholder { color: var(--color-text-secondary); }
  &:focus { border-color: var(--ice-color-primary); }
  &:disabled {
    color: var(--color-text-disabled);
    background: var(--ice-color-bg-100);
  }
}
```

### 表格行
```scss
.ice-table-row {
  border-bottom: 1px solid var(--color-border-split);
  color: var(--color-text-base);

  &:hover { background: var(--ui-bg-hover); }
}
```
