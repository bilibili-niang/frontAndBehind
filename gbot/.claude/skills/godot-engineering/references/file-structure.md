# 文件结构与模块划分

> 配套 SKILL.md,定义 Godot 项目的目录结构和模块划分原则。

---

## 一、目录结构(标准)

```
Z:\gbot\
├── scenes/                       # 场景文件(.tscn)
│   ├── main.tscn                 # 主场景
│   ├── home_world.tscn           # 故乡场景
│   └── ui/                       # UI 场景
│
├── scripts/                      # 脚本文件(.gd)
│   ├── player/                   # 玩家相关
│   │   ├── player_movement.gd
│   │   └── climb_controller.gd
│   │
│   ├── world/                    # 世界相关
│   │   ├── terrain_generator.gd
│   │   ├── water_generator.gd
│   │   ├── decoration_spawner.gd
│   │   └── world_builder.gd      # 旧版,保留兼容
│   │
│   ├── managers/                 # 单例管理器
│   │   ├── view_manager.gd
│   │   ├── scene_manager.gd
│   │   ├── quest_manager.gd
│   │   ├── inventory_manager.gd
│   │   ├── currency_manager.gd
│   │   └── character_manager.gd
│   │
│   ├── ui/                       # UI 控件
│   │   ├── hud.gd
│   │   ├── minimap.gd
│   │   └── dialog_box.gd
│   │
│   ├── utils/                    # 工具函数
│   │   ├── noise_helper.gd
│   │   ├── math_utils.gd
│   │   └── color_utils.gd
│   │
│   ├── data/                     # 静态数据
│   │   ├── npc_database.gd
│   │   ├── price_database.gd
│   │   └── quest_database.gd
│   │
│   └── autoload/                 # 自动加载单例
│       └── game_state.gd
│
├── assets/                       # 资产
│   ├── models/
│   ├── textures/
│   ├── audio/
│   └── fonts/
│
├── .docs/                        # 设计文档
│   └── YYYY-MM-DD/
│
├── .claude/                      # Claude 工程化
│   └── skills/
│
├── addons/                       # Godot 插件
│
└── project.godot
```

---

## 二、模块划分原则

### 2.1 按"领域"划分,不按"层"划分

```
# ✅ 推荐:按领域分(player / world / ui)
scripts/player/
scripts/world/
scripts/ui/

# ❌ 不推荐:按层分(controllers / models / views)
scripts/controllers/
scripts/models/
scripts/views/
```

理由:Godot 的组件化思想强调"实体",按领域划分符合组件树思维。

### 2.2 单例放 managers/

```
scripts/managers/
├── view_manager.gd      # 视角管理(已有 skill)
├── scene_manager.gd     # 场景切换
├── quest_manager.gd     # 任务
├── inventory_manager.gd # 物品
├── currency_manager.gd  # 货币
├── character_manager.gd # 角色
└── combat_score_manager.gd  # 战斗评分
```

### 2.3 数据放 data/

```
scripts/data/
├── npc_database.gd      # NPC 名字 + 简介
├── price_database.gd    # 物品价格
├── quest_database.gd    # 任务定义
└── country_database.gd  # 7 国数据
```

### 2.4 工具放 utils/

```
scripts/utils/
├── noise_helper.gd      # 噪声辅助
├── math_utils.gd        # 数学工具
└── performance_monitor.gd  # 性能监控
```

---

## 三、模块依赖规则

### 3.1 依赖方向(单向)

```
player/ ──→ managers/ ──→ data/
   │            │
   │            └─→ utils/
   │
   └─→ utils/
world/ ──→ managers/
ui/    ──→ managers/ ──→ player/(获取数据)
```

**禁止循环依赖**:
- `player/` 不能依赖 `ui/`
- `world/` 不能依赖 `player/`
- `managers/` 可以被任何人依赖,但只依赖 `data/` + `utils/`

### 3.2 跨模块通信用信号

```gdscript
# ✅ 用信号解耦
# scripts/managers/quest_manager.gd
signal quest_completed(quest_id: String)

func complete_quest(id: String) -> void:
    ...
    quest_completed.emit(id)

# scripts/ui/hud.gd
func _ready() -> void:
    QuestManager.quest_completed.connect(_on_quest_completed)

func _on_quest_completed(quest_id: String) -> void:
    _show_notification("任务完成: %s" % quest_id)
```

### 3.3 单例访问用 `Class.method()`

```gdscript
# ✅ 用单例全局访问
ViewManager.switch_to(ViewManager.ViewMode.PERSPECTIVE_3D)
SceneManager.goto_home_world()
CurrencyManager.spend(100)

# ❌ 每次都 get_node
var view = get_node("/root/ViewManager")  # 难维护
```

---

## 四、文件大小管理

### 4.1 单文件 300 行红线

| 当前大小 | 操作 |
|----------|------|
| < 200 行 | 保留 |
| 200-300 行 | 考虑拆分 |
| > 300 行 | **必须拆分** |

### 4.2 拆分策略

按"职责"拆分:

```
# 原:terrain_generator.gd (450 行)
# 拆为:
scripts/world/
├── terrain_generator.gd     # 主类,150 行
├── terrain_visual.gd         # 视觉 mesh,100 行
├── terrain_physics.gd        # 物理碰撞,80 行
└── terrain_noise.gd          # 噪声配置,50 行
```

### 4.3 拆分后如何协作

```gdscript
# scripts/world/terrain_generator.gd
@onready var visual: TerrainVisual = $Visual
@onready var physics: TerrainPhysics = $Physics
@onready var noise: TerrainNoise = $Noise

func _ready() -> void:
    visual.build(noise.heights)
    physics.build(noise.heights)
```

---

## 五、新模块创建流程

### 5.1 Checklist(创建新模块时)

| # | 步骤 |
|---|------|
| 1 | 在合适目录创建 .gd 文件 |
| 2 | 顶部加 docstring |
| 3 | 文件 < 300 行 |
| 4 | 加 @onready 引用节点 |
| 5 | 关键函数加注释 |
| 6 | 如果是单例,Engine.register_singleton |
| 7 | 在 .docs/<日期>/<主题>.md 记录设计 |
| 8 | 在 Godot 中按 F5 测试 |

### 5.2 命名一致性

| 场景 | 命名 |
|------|------|
| 文件 | snake_case(如 `terrain_generator.gd`) |
| 类 | PascalCase(如 `class_name TerrainGenerator`) |
| 场景文件 | snake_case(如 `home_world.tscn`) |
| 场景根节点 | PascalCase(如 `Main`, `HomeWorld`) |

---

## 六、节点命名规范

### 6.1 节点类型命名

| 类型 | 命名 | 例子 |
|------|------|------|
| Node3D 容器 | snake_case(描述性) | `Terrain`, `Decorations` |
| MeshInstance3D | snake_case(对象) | `BodyMesh`, `HeadMesh` |
| CollisionShape3D | snake_case(对象) | `BodyCollision` |
| Camera3D | 视情况 | `Camera3D`, `MinimapCamera` |
| Light | snake_case | `SunLight`, `PointLight01` |
| Area3D | snake_case(功能) | `PickupArea`, `DamageArea` |

### 6.2 父子节点命名

```
Player (CharacterBody3D)
├── CameraPivot (Node3D)             ← 清晰表达父子关系
│   └── Camera3D (Camera3D)
├── CollisionShape3D (CollisionShape3D)
├── BodyMesh (MeshInstance3D)         ← 用对象命名,不重复父节点
└── HeadMesh (MeshInstance3D)
```

---

## 七、跨平台路径

### 7.1 资源路径用 `res://`

```gdscript
# ✅ Godot 资源路径
const PLAYER_SCENE := "res://scenes/player.tscn"
var texture = preload("res://assets/textures/player.png")

# ❌ 绝对路径(跨平台会崩)
const PLAYER_SCENE := "C:/Users/admin/project/scenes/player.tscn"
```

### 7.2 文件 I/O 用 user://

```gdscript
# ✅ 存档用 user://(操作系统用户目录)
var save_path = "user://save.json"

# ❌ 不用 res:// 写文件(res:// 只读)
var save_path = "res://save.json"  # 写不进去
```

---

## 八、模块间通信模式

### 8.1 信号(最常用)

```gdscript
# 定义
signal health_changed(new_value: int, max_value: int)

# 发射
health_changed.emit(current_hp, max_hp)

# 监听
player.health_changed.connect(_on_health_changed)
```

### 8.2 全局状态(单例)

```gdscript
# scripts/autoload/game_state.gd
extends Node

var current_country: String = "home"
var collected_items: Dictionary = {}
```

### 8.3 直接调用(避免)

```gdscript
# ❌ 直接调用跨模块
var player = get_tree().get_first_node_in_group("player")
player.take_damage(10)

# ✅ 通过信号或单例
GameState.player_take_damage.emit(10)
```

---

## 九、删除文件注意事项

### 9.1 旧脚本不要直接删

```
# 旧脚本标记 @deprecated
extends Node3D
## ⚠️ 已废弃:由 terrain_generator.gd 替代
## 保留以兼容旧场景(.tscn)
```

### 9.2 .gd.uid 文件不能删

Godot 4.4+ 的 UID 关联文件,删除会破坏场景引用。

### 9.3 清理流程

1. 标记 `@deprecated`
2. 在新代码中替换调用
3. 确认无引用后再删
4. 提交时用 `git rm` 保留历史