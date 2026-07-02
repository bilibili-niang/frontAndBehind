# GDScript 代码风格详解

> 配套 SKILL.md,提供 GDScript 的完整代码风格规范。

---

## 一、缩进 + 空格

### 1.1 缩进用 Tab(不空格)

```gdscript
# ✅ 正确:Tab 缩进
func _ready() -> void:
    print("hello")
    if true:
        print("world")

# ❌ 错误:空格缩进
func _ready() -> void:
    print("hello")  # 4 空格
```

### 1.2 行宽限制 120 字符

```gdscript
# ✅ 正确(< 120)
func calculate_damage(attacker_atk: float, defender_def: float, is_crit: bool) -> float:
    var base: float = attacker_atk - defender_def
    return base * 2.0 if is_crit else base

# ❌ 错误(> 120)
func calculate_damage_with_all_factors(attacker_atk: float, defender_def: float, is_crit: bool, is_weakness: bool, weather_multiplier: float) -> float:
    ...
```

### 1.3 空行分隔逻辑块

```gdscript
# ✅ 正确:用空行分隔
func _ready() -> void:
    _setup_input()
    _setup_ui()

    _spawn_player()
    _spawn_npcs()

# ❌ 错误:无空行
func _ready() -> void:
    _setup_input()
    _setup_ui()
    _spawn_player()
    _spawn_npcs()
```

---

## 二、注释规范

### 2.1 docstring(## 开头)

```gdscript
extends CharacterBody3D
## 玩家移动控制器
## - WASD 移动
## - 鼠标视角
## - 空格跳跃
## - W/S 攀爬(自由吸附)

@export var speed: float = 5.0
```

### 2.2 函数注释

```gdscript
## 进入攀爬状态
## 调用前必须确保 _can_start_climb() 返回 true
func _start_climbing() -> void:
    ...
```

### 2.3 行内注释

```gdscript
# 检查墙面是否陡峭(法线 Y < 0.5 表示 > 60°)
var is_steep: bool = normal.dot(Vector3.UP) < 0.5
```

### 2.4 TODO / FIXME

```gdscript
# TODO: 优化 BFS 性能(当前 200x200 地形 ~500ms)
# FIXME: 边缘顶点法线计算错误
```

---

## 三、命名细节

### 3.1 命名汇总

| 类型 | 规范 | 例子 |
|------|------|------|
| 类 | PascalCase | `TerrainGenerator` |
| 场景根节点 | PascalCase | `Main` |
| 子节点(代码) | snake_case | `camera_pivot` |
| 场景节点(场景里) | snake_case | `body_mesh` |
| 公共函数 | snake_case | `get_player_position` |
| 私有函数 | _snake_case | `_setup_noise` |
| 局部变量 | snake_case | `var input_dir` |
| 成员变量 | snake_case | `var max_height` |
| 常量 | UPPER_SNAKE | `MAX_STAMINA` |
| 枚举值 | PascalCase 全大写 | `PERSPECTIVE_3D` |
| 信号名 | snake_case 过去式 | `view_changed` |
| 文件名 | snake_case | `terrain_generator.gd` |
| 场景名 | snake_case | `home_world.tscn` |

### 3.2 缩写

```gdscript
# ✅ 通用缩写(公认)
var pos: Vector3 = Vector3.ZERO
var dir: Vector3 = Vector3.FORWARD
var vel: Vector3 = Vector3.ZERO
var hp: int = 100
var atk: int = 10

# ❌ 自己造的缩写
var tgr: TerrainGenerator  # 看不懂
var ppos: Vector3  # 重复 p 没意义
```

### 3.3 布尔命名

```gdscript
# ✅ 布尔以 is_/can_/has_ 开头
var is_climbing: bool = false
var can_jump: bool = true
var has_weapon: bool = false
var is_alive: bool = true

# ❌ 直接用形容词
var climbing: bool = false  # 看不出是 bool
var dead: bool = true  # 不明确
```

### 3.4 集合命名

```gdscript
# ✅ 用复数或集合类型名
var enemies: Array[Enemy] = []
var heights: PackedFloat32Array = PackedFloat32Array()
var npc_data: Dictionary = {}

# ❌ 单数
var enemy: Array = []  # 是单个还是多个?
var height: PackedFloat32Array = []  # 一堆叫 height?
```

---

## 四、类型标注

### 4.1 必须标注类型

```gdscript
# ✅ 函数签名有类型
func get_height_at(world_x: float, world_z: float) -> float:
    ...

# ✅ 变量有类型
var max_height: float = 30.0
var is_active: bool = false

# ❌ 没类型
func get_height_at(world_x, world_z):  # 看不出类型
    ...
var max_height = 30.0  # 看不出是 int 还是 float
```

### 4.2 void 返回值必须写

```gdscript
# ✅ void 明确写
func _ready() -> void:
    ...

func _process(delta: float) -> void:
    ...

# ❌ 不写 void
func _ready():
    ...
```

### 4.3 Dictionary 用具体类型

```gdscript
# ✅ 简单配置用 Dictionary
var config: Dictionary = {
    "speed": 5.0,
    "jump_force": 8.0
}

# ✅ 复杂数据用自定义类
class_name PlayerData
extends Resource
var hp: int = 100
var atk: int = 10
```

---

## 五、控制流

### 5.1 早返回(推荐)

```gdscript
# ✅ 早返回减少嵌套
func _process_save() -> bool:
    if not is_ready:
        return false
    if file_path.is_empty():
        return false
    if not FileAccess.file_exists(file_path):
        return false
    # 真正的工作
    _do_save()
    return true

# ❌ 多层嵌套
func _process_save() -> bool:
    if is_ready:
        if not file_path.is_empty():
            if FileAccess.file_exists(file_path):
                _do_save()
                return true
    return false
```

### 5.2 三元运算符谨慎用

```gdscript
# ✅ 简单条件可用
var damage: float = base * 2.0 if is_crit else base

# ❌ 复杂条件不用
var result: int = (a + b) * 2 if (x > 0 and y < 10) else (c - d) / 3  # 难读
```

### 5.3 match vs if/elif

```gdscript
# ✅ 多分支用 match
match view_mode:
    ViewManager.ViewMode.PERSPECTIVE_3D:
        _switch_to_3d()
    ViewManager.ViewMode.ISOMETRIC_25D:
        _switch_to_25d()
    ViewManager.ViewMode.TOP_DOWN_2D:
        _switch_to_2d()

# ✅ 2-3 个用 if/elif
if is_climbing:
    _handle_climbing()
elif is_swimming:
    _handle_swimming()
else:
    _handle_normal()
```

---

## 六、注释 vs 文档

### 6.1 注释(给开发者看)

```gdscript
# 检查 1.5m 内是否有墙面
var space = get_world_3d().direct_space_state
```

### 6.2 docstring(给用户 / AI 看)

```gdscript
## 玩家攀爬控制器
## 提供自由吸附攀爬:
## - 走到墙面按 W 自动吸附
## - 攀爬消耗体力
## - 按 Space 跳开
class_name ClimbController
```

### 6.3 README.md(模块入口)

```markdown
# scripts/world/

地形相关脚本:
- terrain_generator.gd — 程序化地形
- water_generator.gd — 水面生成
- decoration_spawner.gd — 装饰散布
```

---

## 七、代码示例模板

### 7.1 标准脚本模板

```gdscript
extends Node3D
## 模块名称
## 一句话功能说明
## 关键特性 1
## 关键特性 2

# === 导出参数 ===
@export_group("Settings")
@export var some_param: float = 1.0

@export_group("Visuals")
@export var color: Color = Color.WHITE

# === 常量 ===
const MAX_VALUE := 100.0

# === 成员变量 ===
var state: int = 0

# === 节点引用 ===
@onready var mesh: MeshInstance3D = $Mesh


func _ready() -> void:
    _initialize()


func _initialize() -> void:
    pass


func _process(_delta: float) -> void:
    pass
```

### 7.2 标准单例模板

```gdscript
extends Node
## 单例管理器:XXX
## 全局状态管理

var state: Dictionary = {}


func _ready() -> void:
    Engine.register_singleton("XXXManager", self)


func do_something() -> void:
    pass
```