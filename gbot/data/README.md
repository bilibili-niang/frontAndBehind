# res://data/ — 配置数据目录

> **类型**:游戏内不变的"模板数据",所有玩家共享同一份
> **格式**:Godot Resource 文件(`.tres` = 文本,`.res` = 二进制)
> **作者**:开发者 + 设计师(可在 Godot 编辑器双击 .tres → Inspector 可视化编辑)
> **本文件作用**:说明目录结构 / 命名规范 / 字段要求

---

## 1. 目录结构

```
res://data/
├── items/                          # 物品
│   ├── foods/                      # 食物(extends Food)
│   │   ├── croissant.tres          # 可颂
│   │   ├── sushi_set.tres          # 寿司
│   │   └── ...
│   ├── souvenirs/                  # 纪念品(extends Souvenir)
│   ├── photos/                     # 照片(extends Photo)
│   └── diaries/                    # 日记(extends DiaryEntry)
├── characters/                     # 角色(extends CharacterBase)
│   ├── caixukun.tres
│   ├── malaoshi.tres
│   └── dongbeidaoge.tres
├── npcs/                           # NPC(extends NpcBase)
│   ├── verron.tres
│   └── ...
├── quests/                         # 任务(extends Quest)
│   ├── main/                       # 主线
│   ├── side/                       # 支线
│   └── challenge/                  # 挑战
├── furniture/                      # 家具(extends Furniture)
│   └── ...
└── prices.tres                     # 价格表(单文件)
```

---

## 2. 命名规范

| 项 | 规范 | 例子 |
|----|------|------|
| **文件名** | 小写 + 下划线 + `.tres` | `croissant.tres` / `golden_basketball.tres` |
| **id 字段** | 同文件名(去掉 .tres) | 文件 `croissant.tres` → `id = "croissant"` |
| **国家 id** | `lowercase + _` | `verona_kingdom` / `asahi_kingdom` |
| **分类** | 4 类固定 | `souvenir` / `photo` / `food` / `diary` |

---

## 3. 字段要求(各基类)

### 3.1 通用字段(`item_base.gd` 所有子类)

```ini
id = "unique_id"             # String,必填,全唯一
display_name = "中文名"        # String
description = "描述"          # String
country = "country_id"       # String,如 "verona_kingdom"
icon_color = Color(r, g, b, a)  # Color,4 元素(r, g, b, a)
collected = false            # bool,运行时收集状态(初始 false)
```

### 3.2 食物子类(`food.gd`,extends ItemBase)

```ini
# 基础字段(从 ItemBase 继承)
id = "croissant"
display_name = "可颂"
description = "..."
country = "verona_kingdom"
icon_color = Color(0.95, 0.78, 0.4, 1)
collected = false
# 食物特有字段
price = 8.0                  # float,人民币元
hunger_restore = 20          # int,饱腹值
mood_restore = 5             # int,心情值
```

### 3.3 纪念品子类(`souvenir.gd`,extends ItemBase)

```ini
# 基础字段(从 ItemBase 继承)
id = "verona_eiffel_model"
display_name = "紫晶尖塔模型"
description = "..."
country = "verona_kingdom"
icon_color = Color(...)
collected = false
# 纪念品特有字段
price = 50.0                 # float
size = "small"               # String: small / medium / large
```

### 3.4 照片子类(`photo.gd`,extends ItemBase)

```ini
# 基础字段
id = "verona_eiffel_tower"
display_name = "紫晶尖塔"
description = "..."
country = "verona_kingdom"
icon_color = Color(...)
collected = false
# 照片特有字段
scene_path = "..."           # String,拍照位置(可选)
```

### 3.5 日记子类(`diary_entry.gd`,extends ItemBase)

```ini
# 基础字段
id = "verona_arrival"
display_name = "抵达维罗纳"
description = "..."           # 2-4 句(玩法定义 §3.3.4)
country = "verona_kingdom"
icon_color = Color(...)
collected = false
# 日记特有字段
trigger = "quest_completed_main_painter"  # String,触发条件
```

---

## 4. .tres 文件结构示例

```ini
[gd_resource type="Resource" script_class="Food" load_steps=2 format=3]

[ext_resource type="Script" path="res://scripts/data/food.gd" id="1_food"]

[resource]
script = ExtResource("1_food")
id = "croissant"
display_name = "可颂"
description = "维罗纳的经典早餐,黄油香气扑鼻"
country = "verona_kingdom"
icon_color = Color(0.95, 0.78, 0.4, 1)
price = 8.0
hunger_restore = 20
mood_restore = 5
collected = false
```

**关键**:
- `type="Resource"` ← Godot 4.x 固定
- `script_class="Food"` ← 对应 `class_name Food` 的脚本
- `load_steps=2` ← 1 个 ext_resource + 1 个 resource = 2(必须正确,否则编辑器报错)
- 所有字段值用**双引号**包裹(String / StringName)
- Color / float / int / bool 不加引号
- 文件末尾空行(Godot 习惯)

---

## 5. 如何新增一个 .tres

### 方式 A:在 Godot 编辑器(推荐)

1. 打开 Godot 编辑器
2. FileSystem 面板 → 右键 `data/items/foods/` → New → Resource
3. 选类型 `Food` (或对应基类)
4. 命名:小写下划线,例 `golden_basketball`
5. 双击打开 → Inspector 填字段
6. Ctrl+S 保存

### 方式 B:手写 .tres 文件

1. 复制现有 .tres(如 `croissant.tres`)
2. 改名 + 改 `id` 字段
3. 改 `display_name` / `description` / `price` / 等字段
4. 保持 `script_class` 和 `load_steps` 不变

### 方式 C:程序生成(批量)

```gdscript
# 开发者工具脚本,运行一次生成所有 .tres
extends EditorScript

func _run() -> void:
    var items := [
        {"id": "croissant", "display_name": "可颂", "price": 8.0, ...},
        {"id": "sushi_set", "display_name": "寿司", "price": 30.0, ...},
    ]
    for item in items:
        var res := Food.new()
        res.id = item.id
        res.display_name = item.display_name
        res.price = item.price
        var path := "res://data/items/foods/%s.tres" % item.id
        ResourceSaver.save(res, path)
```

---

## 6. 加载方式

### 6.1 单个加载(已知 id)

```gdscript
const CROISSANT := preload("res://data/items/foods/croissant.tres")

func _ready() -> void:
    print(CROISSANT.display_name)  # "可颂"
```

### 6.2 动态加载(用 load_from_path 助手)

```gdscript
var croissant: ItemBase = ItemBase.load_from_path("res://data/items/foods/croissant.tres")
if croissant != null:
    print(croissant.display_name)
```

### 6.3 批量扫描(未来用,本期不实装)

```gdscript
func _load_all_items() -> Dictionary:
    var items: Dictionary = {}
    var dir := DirAccess.open("res://data/items/")
    for subdir_name in dir.get_directories():
        var sub := DirAccess.open("res://data/items/" + subdir_name)
        for file in sub.get_files():
            if file.ends_with(".tres"):
                var path: String = "res://data/items/%s/%s" % [subdir_name, file]
                var res: ItemBase = ItemBase.load_from_path(path)
                if res != null:
                    items[res.id] = res
    return items
```

---

## 7. 常见错误

| 错误 | 解决 |
|------|------|
| `script_class="Food"` 报 "Unknown class" | 检查 `food.gd` 是否有 `class_name Food` |
| 字段填了但 .tres 看不到 | 检查字段是否在 `@export` 列表 |
| `load_steps` 报错 | 重新数 ext_resource 数量(应该 = load_steps) |
| 编辑器打开 .tres 看到乱码 | 文件不是 UTF-8,重存为 UTF-8 无 BOM |
| Color 报"Expected 4 arguments" | 必须是 `Color(r, g, b, a)`,4 个数 |

---

## 8. 不在这里存什么

- ❌ 玩家进度(货币 / 等级 / 收集状态)→ `user://save_slot_X.json`
- ❌ 玩家偏好(音量 / 键位)→ `user://settings.cfg`
- ❌ 运行时状态(敌人存活 / NPC 好感度)→ 不存,世界重新生成

**口诀**:**模板进 .tres,实例进 .json**

---

**目录创建日期**:2026-07-02(阶段 A 实施)
