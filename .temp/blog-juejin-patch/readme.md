# 博客掘金改造编辑器补丁脚本（edit-patch.py）

2026-10-15 博客对齐掘金改造：views/blog/edit/index.tsx 的发布流程改造补丁
（分类/标签/摘要/封面 state + 发布弹窗 + 封面上传）。因 shell heredoc 对长内容
截断/转义不稳，落成 python 脚本文件执行（一次性行级 patch，已应用完毕）。

归档性质：补丁已进主干（commit feat(blog) 对齐掘金改造），此脚本仅留档。
