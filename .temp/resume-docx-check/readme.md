# resume-docx-check — Word 导出产物结构校验

## 背景

2026-11-17 简历编写与导出打磨需求③（`.docs/11-17/简历样式与导出补全需求.md`）：
新增「导出 Word」功能（`frontApps/packages/resume/src/utils/exportDocx.ts`，依赖 docx@9.15.4）。
本脚本在 Node 侧直接执行生成函数，校验产物是合法 docx（zip/PK 魔数 + word/document.xml）
且 Markdown 剥语法正确——浏览器侧已验证下载链路与 toast，本脚本验证文件内容本身。

## 校验项

1. blob MIME = `application/vnd.openxmlformats-officedocument.wordprocessingml.document`
2. 魔数 `504b`（PK zip）
3. 包内存在 `word/document.xml`
4. 关键文本齐全（姓名/教育/获奖/技能/至今）
5. Markdown 剥语法：`**粗体**`/`- 列表`/`[链接](url)` 均转纯文本无残留

## 运行

```bash
cd backend/apps/crossPlatformBackend
../../node_modules/.bin/tsx ../../../.temp/resume-docx-check/check.ts
```

产物 `out.docx` 生成在本目录，可用 Word/WPS 手动打开复核（手动项）。

## 执行记录

- 2026-11-17：ALL PASS（size 10044B，9 项内容检查全过）
