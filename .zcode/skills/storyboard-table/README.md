<p align="center">
  <h1 align="center">顾得猫-影视剧本分镜表制作</h1>
  <p align="center">
    <b>影视级剧本拆解 · 实拍级分镜表直出 · 导演风格匹配 · 铅笔线稿草图嵌表</b>
  </p>
  <p align="center">
    <img src="https://img.shields.io/badge/version-1.0.2-blue" alt="version">
    <img src="https://img.shields.io/badge/license-MIT-green" alt="license">
    <img src="https://img.shields.io/badge/platform-macOS%20%7C%20Windows%20%7C%20Linux-lightgrey" alt="platform">
  </p>
</p>

---

## 🏆 定位：专业实拍影视级别表格

不是普通的「把剧本分几段」，而是**按影视工业前期筹备标准**，把文字剧本/剧情描述直接拆解成可直接上实拍的分镜表。字段覆盖：场次、日/夜、内/外、场景、视效码、镜号、景别、摄法/运镜、分镜图、画面内容、页数、秒数、角色、特约、群众、道具、台词/对白、音效/音乐、备注——剧组拿到就能开会、制景、拍戏。

支持**剧集**与**影片**两种分镜表版式，自动处理合并单元格、页数归属、合计行、角色对位、道具/音效标注，并可为每个镜头生成**铅笔线稿风分镜草图**（clean graphite pencil line drawing），直接嵌进 Excel。

## 🎬 实拍级分镜表长什么样

> 以下是由本 Skill 生成的电影《雪魄》顺场分镜表（片段）：含 46 镜、314.5 秒、5.2 页，覆盖景别、运镜、台词、音效、角色、道具全字段，附带铅笔线稿风分镜草图。

<p align="center">
  <img src="assets/showcase.jpg" width="95%" alt="雪魄顺场分镜表展示">
</p>

## ✨ 核心能力

| 能力 | 说明 |
|------|------|
| **剧本→分镜** | 输入剧本或剧情描述，按影视工业标准自动拆成镜头级分镜 |
| **双格式输出** | 剧集版 / 影片版两种分镜表结构，页数、合计行规则自动适配 |
| **导演风格匹配** | 内置张艺谋《影》、王家卫、诺兰等导演风格参照库，作为构图/光线/调度参考 |
| **铅笔线稿草图** | 默认 clean graphite pencil line drawing，批量生成分镜草图并嵌表 |
| **专业字段完整性** | 景别、运镜、画面、台词、音效、秒数、页数、角色、道具、视效码全收录 |
| **Excel 即开即用** | 输出可直接投入前期筹备、打印、继续编辑的 .xlsx，含格式与图片锚定 |

## 🚀 适用场景

遇到这些需求时直接触发：

- 「把这段剧情拆成镜头」
- 「做个分镜 / 分镜表 / 镜头表」
- 「把我的剧本拆解成 storyboard」
- 已有镜头素材，整理成专业分镜表

**不适用于**：普通数据表格制作、非影视类排期表/进度表、纯文字剧本创作。

## 📦 安装

### SkillHub（推荐）

```bash
skillhub install storyboard-table --namespace user_23e58d64 --dir ~/.workbuddy/skills/
```

SkillHub 详情页：https://skillhub.cn/skills/user_23e58d64/storyboard-table

### 手动安装

```bash
git clone https://github.com/gujiapeng1991-droid/storyboard-table.git ~/.workbuddy/skills/storyboard-table
```

依赖：Python 3.9+，`openpyxl`（生成 xlsx 时自动安装）。

## 🛠 目录结构

```
storyboard-table/
├── SKILL.md                        # Skill 主文件（Agent 完整工作流）
├── manifest.yaml / manifest.json   # SkillHub 发布清单
├── references/
│   ├── storyboard-schema.md        # 分镜表标准 9 列 schema + 景别/运镜术语表
│   └── director-styles.md          # 导演风格参照库（构图/光线/调度）
└── scripts/
    └── make_storyboard.py          # JSON/CSV → 专业分镜表 xlsx 生成器（含草图嵌表）
```

## 📝 快速开始

把 `SKILL.md` 喂给你的 Agent，然后：

```
帮我把这个剧本拆成分镜表：
1. 夜 外 雪岳山·寂灭窟 —— 少女林荷踏入法阵，风雪骤起……
```

Agent 会先确认项目类型（剧集/影片）、是否需要分镜草图、选择导演风格参照，然后产出完整分镜表 Excel。

## ⚙️ 工作流

```
用户剧本/剧情描述
        │
        ▼
  交互式确认 ──► 项目类型 / 草图需求 / 导演风格
        │
        ▼
  AI 拆解成镜头（景别、运镜、画面、台词、音效、秒数、页数）
        │
        ▼
  批量生成分镜草图（可选，铅笔线稿风）
        │
        ▼
  make_storyboard.py 输出 Excel（含嵌图、合并单元格、合计行）
```

## 📄 License

MIT
