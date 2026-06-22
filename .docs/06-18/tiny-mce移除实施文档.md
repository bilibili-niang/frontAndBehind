# tiny-mce 移除实施文档

> 日期：2026-06-18
> 优先级：P1
> 预计效果：减少约 200 KB 打包体积

---

## 1. 背景

当前项目使用 `@tinymce/tinymce-vue` 作为富文本编辑器，占用约 200 KB 打包体积。需要移除该依赖并用轻量级方案替代。

## 2. 影响范围分析

### 2.1 tiny-mce 相关文件

| 文件路径 | 说明 | 操作 |
|---------|------|------|
| `packages/core/src/components/tiny-mce/index.tsx` | TinyMce 组件主文件 | 删除 |
| `packages/core/src/components/tiny-mce/editor-135.tsx` | 135 编辑器引导组件 | 删除 |
| `packages/core/src/components/tiny-mce/style.scss` | TinyMce 样式 | 删除 |
| `packages/core/src/components/tiny-mce/use135.ts` | 135 编辑器 hook | 删除 |
| `packages/core/src/components/tiny-mce/demo.ts` | 135 编辑器 demo 数据 | 删除 |
| `packages/core/src/components/tiny-mce/tiny-mce-guide-135-*.png/jpg` | 引导图片（3张） | 删除 |
| `packages/core/src/hooks/useRichTextEditor.tsx` | 富文本编辑器 hook | 重构 |
| `packages/core/lib.ts` | 导出 useRichTextEditor | 更新 |
| `packages/config/index.ts` | TINYMCE_API_KEY 配置 | 移除 |
| `packages/config/order.ts` | TINYMCE_API_KEY 配置 | 移除 |
| `packages/styles/src/base.scss` | tiny-mce 相关样式 | 移除 |
| `packages/jsf/src/theme/standard/widgets/rich-text/index.tsx` | 使用 useRichTextEditor | 更新 |

### 2.2 依赖文件

| 文件 | 依赖 |
|------|------|
| `frontApps/package.json` | `@tinymce/tinymce-vue` |
| `frontApps/apps/admin/package.json` | `@tinymce/tinymce-vue` |

### 2.3 环境变量

| 变量 | 说明 |
|------|------|
| `VITE_TINYMCE_API_KEY` | TinyMCE API Key（`.env` / `.env.example`） |

## 3. 替代方案

### 方案对比

| 方案 | 体积 | 功能 | 迁移成本 |
|------|------|------|---------|
| **Quill** | ~40 KB | 基础富文本 | 低 |
| **Tiptap** | ~50 KB | 扩展性强 | 中 |
| **wangEditor** | ~50 KB | 中文友好 | 低 |
| **保留 tiny-mce** | ~200 KB | 功能完整 | - |

**推荐方案**：使用 **wangEditor**（中文友好，API 简洁，体积小）

### 3.1 wangEditor 优势

- 中文文档完善
- API 简洁，迁移成本低
- 支持图片上传
- 支持自定义菜单
- 体积约 50 KB

## 4. 实施步骤

### Step 1: 移除 tiny-mce 依赖

```bash
# 根目录
cd z:\notebook\apiTemp\frontApps
pnpm remove @tinymce/tinymce-vue

# admin
cd z:\notebook\apiTemp\frontApps\apps\admin
pnpm remove @tinymce/tinymce-vue
```

### Step 2: 删除 tiny-mce 组件目录

删除以下目录：
- `packages/core/src/components/tiny-mce/`（整个目录）

### Step 3: 安装 wangEditor

```bash
cd z:\notebook\apiTemp\frontApps\packages\core
pnpm add @wangeditor/editor @wangeditor/editor-for-vue
```

### Step 4: 创建新的富文本编辑器组件

创建 `packages/core/src/components/rich-text-editor/index.tsx`：

```typescript
import { ref, onBeforeUnmount, defineComponent, watch } from 'vue'
import { Editor, Toolbar } from '@wangeditor/editor-for-vue'
import { IToolbarConfig, IEditorConfig } from '@wangeditor/editor'
import '@wangeditor/editor/dist/css/style.css'
import './style.scss'

export default defineComponent({
  name: 'RichTextEditor',
  props: {
    value: {
      type: String,
      default: ''
    },
    placeholder: {
      type: String,
      default: '请输入内容...'
    }
  },
  emits: {
    change: (value: string) => true
  },
  setup(props, { emit }) {
    const editorRef = ref()
    const valueHtml = ref(props.value)

    watch(() => props.value, (val) => {
      if (val !== valueHtml.value) {
        valueHtml.value = val
      }
    })

    const toolbarConfig: Partial<IToolbarConfig> = {}

    const editorConfig: Partial<IEditorConfig> = {
      placeholder: props.placeholder,
    }

    const handleChange = (editor: any) => {
      emit('change', editor.getHtml())
    }

    onBeforeUnmount(() => {
      const editor = editorRef.value
      if (editor) {
        editor.destroy()
      }
    })

    return () => (
      <div class="rich-text-editor">
        <Toolbar
          editor={editorRef.value}
          defaultConfig={toolbarConfig}
          class="rich-text-toolbar"
        />
        <Editor
          v-model={valueHtml.value}
          defaultConfig={editorConfig}
          class="rich-text-content"
          onOnCreated={(editor: any) => { editorRef.value = editor }}
          onChange={handleChange}
        />
      </div>
    )
  }
})
```

### Step 5: 创建样式文件

创建 `packages/core/src/components/rich-text-editor/style.scss`：

```scss
.rich-text-editor {
  border: 1px solid var(--ice-color-border);
  border-radius: var(--radius-md);
  overflow: hidden;

  .rich-text-toolbar {
    border-bottom: 1px solid var(--ice-color-border);
  }

  .rich-text-content {
    height: 400px;
    overflow-y: auto;
  }
}
```

### Step 6: 更新 useRichTextEditor hook

重构 `packages/core/src/hooks/useRichTextEditor.tsx`，使用新的 RichTextEditor 组件。

### Step 7: 更新导出

更新 `packages/core/lib.ts`，导出新的组件。

### Step 8: 移除配置

- 移除 `packages/config/index.ts` 中的 `TINYMCE_API_KEY`
- 移除 `packages/config/order.ts` 中的 `TINYMCE_API_KEY`
- 移除 `.env.example` 中的 `VITE_TINYMCE_API_KEY`
- 移除 `packages/styles/src/base.scss` 中 tiny-mce 相关样式

### Step 9: 更新使用方

更新 `packages/jsf/src/theme/standard/widgets/rich-text/index.tsx`，使用新的编辑器。

## 5. 验证清单

- [ ] 打包成功，无报错
- [ ] 富文本编辑器功能正常
- [ ] 图片上传功能正常
- [ ] 135 编辑器集成功能正常（如需要）
- [ ] 打包体积减少约 200 KB

## 6. 回滚方案

如果新编辑器有问题，可以：
1. 恢复 `packages/core/src/components/tiny-mce/` 目录
2. 重新安装 `@tinymce/tinymce-vue`
3. 恢复 `useRichTextEditor.tsx` 原始代码

## 7. 风险评估

| 风险 | 影响 | 缓解措施 |
|------|------|---------|
| wangEditor 功能不满足需求 | 编辑体验下降 | 提前测试核心功能 |
| 135 编辑器集成失败 | 失去模板素材功能 | 可暂时移除该功能 |
| 图片上传逻辑需要调整 | 上传功能异常 | 保持 API 接口不变 |
