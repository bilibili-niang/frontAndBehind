# image-gen 生图工具

ZCode 环境没有 OpenAI 生态的内置 `image_gen` 工具,本目录用智谱 BigModel 生图 API
(CogView / GLM-Image)实现等效命令行工具,供 `ian-xiaohei-illustrations` 技能及
其他配图需求直接调用。

## 用法

```bash
node .temp/image-gen/gen.mjs --prompt "提示词" --output 输出.png \
  [--size 1280x800] [--model cogview-4-250304]
```

- `--model`:`cogview-4-250304`(默认,质量最好)/ `cogview-3-flash`(免费,仅 1024x1024)
- `--size`:宽x高,默认 `1280x800`;cogview-3-flash 固定 `1024x1024`
- key 解析顺序:`--key` > 环境变量 `BIGMODEL_API_KEY` / `ZAI_API_KEY`
  > 自动读取本机 `~/.zcode/v2/config.json` 里 bigmodel-coding-plan provider 的 apiKey
  > (只读本机文件,key 不落仓库、不打印)

## 实测记录

- 2026-09-10:创建工具,cogview-4-250304 + 1280x800 实测可用,
  已为 welcome 页「我的简历 / 资源分享」卡片生成两张小黑风封面
  (`frontApps/apps/admin/public/images/welcome/`)。
