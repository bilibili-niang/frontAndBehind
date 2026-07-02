---
name: godot-engineering
description: Godot 项目的工程化规范。当开始 Godot 项目开发、添加新模块、重构现有代码、准备发布时触发。提供命名规范、文件结构、错误处理、性能优化、资源管理、测试等标准。强制约束代码风格和工程实践。
license: MIT
metadata:
  author: gbot-dev
  version: "0.1.0"
  project: 跨 Godot 项目通用
compatibility: Godot 4.x(GDScript / C#)
---

# Godot 项目工程化规范

## Tasks Checklist

写代码前自检:

- [ ] 命名符合规范(PascalCase 类 / snake_case 函数 / UPPER_SNAKE 常量)
- [ ] 文件顶部有 docstring 注释
- [ ] 文件不超过 300 行(超了拆分)
- [ ] 函数不超过 50 行(超了拆分)
- [ ] 不在 _process 内做 IO 或重计算
- [ ] 所有数组访问加边界检查
- [ ] 关键操作加 assert / 错误处理
- [ ] 用 @onready 引用节点(不用 get_node)
- [ ] 资源用 preload(不用 load 除非动态)
- [ ] 函数前一行注释说明作用
- [ ] 完成后跑一次游戏验证

---

## 一、命名规范(强制)

### 1.1 类 / 节点命名

| 类型 | 规范 | 例子 |
|------|------|------|
| 类 | PascalCase | `PlayerMovement`, `TerrainGenerator` |
| 场景根节点 | PascalCase | `Main`, `HomeWorld` |
| 子节点 | snake_case | `camera_pivot`, `body_mesh` |
| 场景文件 | snake_case | `home_world.tscn`, `player_movement.gd` |

### 1.2 函数 / 变量

| 类型 | 规范 | 例子 |
|------|------|------|
| 公共函数 | snake_case | `get_height_at`, `spawn_decoration` |
| 私有函数 | _snake_case | `_setup_noise`, `_build_mesh` |
| 局部变量 | snake_case | `var input_dir` |
| 成员变量 | snake_case | `var max_height` |
| 常量 | UPPER_SNAKE | `const MAX_STAMINA = 100.0` |
| 导出变量 | snake_case | `@export var speed := 5.0` |
| 枚举 | PascalCase + 成员 PascalCase | `enum ViewMode { PERSPECTIVE_3D }` |
| 信号 | snake_case 过去式 | `signal view_changed(new_view)` |

### 1.3 反例(禁止)

| ❌ 错误 | ✅ 正确 |
|---------|---------|
| `getPlayerPosition` | `get_player_position` |
| `var MyVar` | `var my_var` |
| `const max_speed = 5.0` | `const MAX_SPEED = 5.0` |
| `function _ready` | `func _ready` |
| `extends characterbody3d` | `extends CharacterBody3D` |

---

## 二、文件结构(强制)

### 2.1 目录约定

```
Z:\gbot\
├── scenes/                       # 场景文件(.tscn)
│   ├── main.tscn                 # 主场景
│   └── home_world.tscn           # 故乡场景
├── scripts/                      # 脚本文件(.gd)
│   ├── player/                   # 玩家相关
│   ├── world/                    # 世界相关(地形 / 装饰 / 水)
│   ├── managers/                 # 单例管理器(ViewManager / SceneManager)
│   ├── ui/                       # UI 控件
│   ├── utils/                    # 工具函数
│   └── data/                     # 静态数据(价格表 / NPC 数据库)
├── assets/                       # 资产(模型 / 贴图 / 音频)
│   ├── models/
│   ├── textures/
│   └── audio/
├── .docs/                        # 设计文档(.docs/<日期>/)
├── .claude/                      # Claude 工程化文件
│   └── skills/                   # 项目级 skills
└── project.godot                 # 项目配置
```

### 2.2 文件大小红线

| 类型 | 最大行数 | 超过时 |
|------|----------|--------|
| .gd 文件 | **300 行** | 拆分为多个文件 |
| 单个函数 | **50 行** | 拆分为多个函数 |
| .tscn 场景 | **< 200 节点** | 拆分为子场景 |

### 2.3 每个脚本顶部必须有 docstring

```gdscript
extends Node3D
## 程序化地形生成器
## 用 Perlin 噪声生成旷野 + 山丘地形
## 自动创建视觉 mesh + 物理碰撞

@export var map_size: Vector2 = Vector2(200.0, 200.0)
...
```

---

## 三、错误处理(强制)

### 3.1 三种日志级别

| 级别 | 函数 | 用途 |
|------|------|------|
| 错误 | `push_error()` | 影响游戏运行的错误 |
| 警告 | `push_warning()` | 可能影响功能,但能继续 |
| 普通 | `print()` | 调试信息,不影响行为 |

### 3.2 必须的错误处理场景

```gdscript
# ✅ 节点获取加 null 检查
var player: Node3D = get_node_or_null("Player")
if player == null:
    push_error("[%s] 未找到 Player 节点" % name)
    return

# ✅ 数组 / 字典访问加边界
if idx >= 0 and idx < array.size():
    return array[idx]

# ✅ 资源加载加 fallback
var texture: Texture2D = load(path)
if texture == null:
    push_warning("资源加载失败: %s,使用默认" % path)
    texture = default_texture

# ✅ 关键操作加 assert
assert(stamina >= 0.0, "体力不能为负")
```

### 3.3 反例(禁止)

```gdscript
# ❌ 静默忽略错误
var player = get_node("Player")  # 不存在时崩溃

# ❌ 吞掉异常
try:
    do_something()
except:
    pass  # 错误被吞掉

# ❌ 不检查边界
var item = array[idx]  # idx 可能越界
```

---

## 四、性能红线(强制)

### 4.1 帧率红线

| 指标 | 红线 | 超出后果 |
|------|------|----------|
| 单帧时间 | < 16ms(60 FPS) | 玩家感到卡顿 |
| 顶点总数(单场景) | < 100K | GPU 瓶颈 |
| DrawCall | < 200 | CPU 瓶颈 |
| 物理对象 | < 100 | 物理计算慢 |
| 内存占用 | < 500 MB | 低端机崩溃 |

### 4.2 禁止行为

```gdscript
# ❌ 在 _process 内做重计算
func _process(delta: float) -> void:
    var result = expensive_calculation()  # 每帧都算

# ❌ 在 _process 内做 IO
func _process(delta: float) -> void:
    var data = file.read_line()  # 每帧都读文件

# ❌ 字符串拼接热路径
func _process(delta: float) -> void:
    var s = "frame:" + str(frame_count)  # 每帧拼接

# ✅ 应该用缓存
var _cached_result = expensive_calculation()  # _ready 算一次

# ✅ 复杂计算放在 _physics_process(物理帧)
# ✅ IO 放在 _ready 或触发事件时
```

### 4.3 性能监控

```gdscript
# scripts/utils/performance_monitor.gd
func _process(delta: float) -> void:
    if delta > 0.020:  # 超过 20ms(50 FPS)
        push_warning("帧率警告: %.1fms (%.1f FPS)" % [delta * 1000.0, 1.0 / delta])
```

---

## 五、资源管理(强制)

### 5.1 节点引用

```gdscript
# ✅ 用 @onready
@onready var camera: Camera3D = $CameraPivot/Camera3D

# ❌ 不要用 get_node
var camera = get_node("CameraPivot/Camera3D")  # 每次都查
```

### 5.2 资源加载

```gdscript
# ✅ 静态资源用 preload
const PLAYER_SCENE = preload("res://scenes/player.tscn")

# ✅ 动态资源用 load + 检查
var data = ResourceLoader.load(path)
if data == null:
    push_error("加载失败: %s" % path)
    return

# ❌ 不要在热路径 load
func _process(delta: float) -> void:
    var tex = load(texture_path)  # 每帧加载,卡爆
```

### 5.3 释放资源

```gdscript
# ✅ 不再用的资源 queue_free
func cleanup() -> void:
    if temp_node:
        temp_node.queue_free()

# ✅ Texture / Mesh 用 ref_counted,自动 GC
# ❌ 不要持有 .tres 引用到永远
```

---

## 六、测试(强制)

### 6.1 写代码 + 跑测试

| 步骤 | 操作 |
|------|------|
| 1 | 写代码 |
| 2 | 在 Godot 中按 F5 运行 |
| 3 | 检查输出无 error / warning |
| 4 | 测试核心功能 |
| 5 | 验收:跑通主流程 |

### 6.2 单元测试(可选)

```gdscript
# test/test_terrain_generator.gd
extends GutTest

func test_terrain_generation() -> void:
    var terrain = TerrainGenerator.new()
    terrain.map_size = Vector2(50, 50)
    terrain._ready()
    assert(terrain.heights.size() > 0, "高度图应非空")
```

### 6.3 集成测试(手动)

| 测试项 | 操作 | 预期 |
|--------|------|------|
| 启动 | F5 | 进入 home_world.tscn |
| 移动 | WASD | 角色移动 |
| 跳跃 | Space | 角色跳跃 |
| 攀爬 | 走到墙前 + W | 进入攀爬 |
| 地形 | 看向四周 | 看到山丘 |
| 装饰 | 看向四周 | 看到树 / 岩石 |

---

## 七、强制约束清单

> 以下约束**违反即视为错误**,AI 写代码时必须遵守。

| # | 约束 | 违反后果 |
|---|------|----------|
| 1 | 类名 PascalCase | 可读性差 |
| 2 | 函数 / 变量 snake_case | 违反 Godot 惯例 |
| 3 | 文件不超过 300 行 | 维护困难 |
| 4 | 函数不超过 50 行 | 单函数复杂度 |
| 5 | 每个脚本顶部 docstring | 维护困难 |
| 6 | 用 @onready 而非 get_node | 性能 + 健壮性 |
| 7 | 资源用 preload 而非 load | 性能 |
| 8 | 节点获取加 null 检查 | 崩溃 |
| 9 | 数组访问加边界检查 | 越界崩溃 |
| 10 | 关键操作加 assert | 隐性 bug |
| 11 | _process 内不做 IO | 帧率灾难 |
| 12 | _process 内不做重计算 | 帧率灾难 |
| 13 | 字符串拼接不进热路径 | 内存 / GC 压力 |
| 14 | 改代码前看 .docs/ | 改错方向 |
| 15 | 改完更新 .docs/ | 文档失修 |
| 16 | **不自动 git commit** | 全局规则 |

---

## 八、与其他 Skill 的关系

| Skill | 关系 |
|-------|------|
| **game-design-doc** | 设计先于代码,这个 skill 实施设计 |
| **godot-multi-view-architecture** | 架构方案,这个 skill 规范实施细节 |
| **doc-driven-development** | 文档流程,这个 skill 规范代码风格 |

---

## 九、参考资源

| 资源 | 说明 |
|------|------|
| `references/code-style.md` | GDScript 风格详解 |
| `references/file-structure.md` | 目录结构 + 模块划分 |
| `references/error-handling.md` | 错误处理模式 + 日志规范 |
| `references/performance.md` | 性能优化 + 监控 |
| `references/resource-management.md` | 资源加载 + 释放 |
| Godot 官方风格指南 | https://docs.godotengine.org/en/stable/tutorials/scripting/gdscript/gdscript_styleguide.html |