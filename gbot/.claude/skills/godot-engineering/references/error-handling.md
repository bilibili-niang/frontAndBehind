# 错误处理与日志规范

> 配套 SKILL.md,定义 Godot 项目中的错误处理模式和日志规范。

---

## 一、日志级别

### 1.1 三种级别

| 级别 | 函数 | 用途 | 是否阻塞 |
|------|------|------|----------|
| 错误 | `push_error()` | 影响游戏运行 | 否(记录但不崩溃) |
| 警告 | `push_warning()` | 可能影响功能 | 否 |
| 普通 | `print()` | 调试信息 | 否 |

### 1.2 使用场景

```gdscript
# ✅ 资源加载失败 → push_error
var tex: Texture2D = load(path)
if tex == null:
    push_error("资源加载失败: %s" % path)

# ✅ 功能异常但不致命 → push_warning
if stamina < 0.0:
    push_warning("体力异常: %.1f,重置为 0" % stamina)
    stamina = 0.0

# ✅ 调试信息 → print
print("[Player] 初始化完成,位置: %s" % global_position)
```

### 1.3 不要用 print 处理错误

```gdscript
# ❌ 错误:用 print 报告错误
print("资源加载失败")  # 不会在 Editor 中标红

# ✅ 正确:用 push_error
push_error("资源加载失败")  # Editor 会标红
```

---

## 二、必须错误处理的场景

### 2.1 节点获取

```gdscript
# ✅ 加 null 检查
var player: Node3D = get_node_or_null("Player")
if player == null:
    push_error("[%s] 未找到 Player 节点" % name)
    return

# ❌ 不检查(不存在就崩)
var player: Node3D = get_node("Player")
```

### 2.2 数组访问

```gdscript
# ✅ 加边界
func get_item(idx: int) -> Variant:
    if idx < 0 or idx >= items.size():
        push_warning("索引越界: %d (size=%d)" % [idx, items.size()])
        return null
    return items[idx]

# ❌ 直接访问
var item = items[idx]  # 越界崩溃
```

### 2.3 Dictionary 访问

```gdscript
# ✅ 用 get + 默认值
var speed: float = config.get("speed", 5.0)

# ❌ 用 [] 访问
var speed: float = config["speed"]  # 不存在就崩
```

### 2.4 资源加载

```gdscript
# ✅ 检查加载结果
var scene: PackedScene = load(scene_path)
if scene == null:
    push_error("场景加载失败: %s" % scene_path)
    return null
var instance: Node = scene.instantiate()
if instance == null:
    push_error("场景实例化失败: %s" % scene_path)
    return null

# ❌ 直接用
var instance: Node = load(scene_path).instantiate()
```

### 2.5 物理查询

```gdscript
# ✅ 检查 raycast 结果
var result: Dictionary = space.intersect_ray(query)
if result.is_empty():
    return  # 没有命中

var collider: Object = result.get("collider")
if collider == null:
    return

# ❌ 不检查
var collider = result["collider"]  # 可能为空
```

---

## 三、Assert 断言

### 3.1 什么时候用 assert

- 程序员错误(违反前提条件)
- 不变量检查
- 类型/数值约束

### 3.2 用法

```gdscript
# ✅ 数值约束
func take_damage(amount: float) -> void:
    assert(amount >= 0.0, "伤害不能为负")
    hp -= amount

# ✅ 状态机约束
func _enter_state(new_state: State) -> void:
    assert(_is_valid_transition(current_state, new_state), "非法状态转移")
    current_state = new_state

# ✅ 节点引用
@onready var player: Node3D = $Player
func _ready() -> void:
    assert(player != null, "Player 节点必须在场景中")
```

### 3.3 不要用 assert 处理用户输入

```gdscript
# ❌ 错误:用 assert 处理用户输入
func _on_button_pressed() -> void:
    var count: int = int(input_field.text)
    assert(count > 0)  # 用户输入 0 就崩

# ✅ 正确:用条件判断
func _on_button_pressed() -> void:
    var count_str: String = input_field.text
    if not count_str.is_valid_int():
        push_warning("无效输入: %s" % count_str)
        return
    var count: int = int(count_str)
    if count <= 0:
        push_warning("数量必须大于 0: %d" % count)
        return
```

---

## 四、自定义异常

### 4.1 错误返回值

```gdscript
# ✅ 函数返回错误码或 null
func load_save(path: String) -> Dictionary:
    if not FileAccess.file_exists(path):
        push_error("存档不存在: %s" % path)
        return {}

    var file := FileAccess.open(path, FileAccess.READ)
    if file == null:
        push_error("无法打开存档: %s" % path)
        return {}

    var data: Dictionary = JSON.parse_string(file.get_as_text())
    if data == null:
        push_error("存档 JSON 解析失败")
        return {}

    return data
```

### 4.2 信号传递错误

```gdscript
# 发出错误信号
signal save_loaded(data: Dictionary)
signal save_failed(reason: String)

func load_save_async(path: String) -> void:
    if not FileAccess.file_exists(path):
        save_failed.emit("存档不存在")
        return
    # ...
    save_loaded.emit(data)
```

---

## 五、错误恢复策略

### 5.1 重试

```gdscript
var retry_count: int = 0
const MAX_RETRIES := 3

func _try_connect() -> bool:
    if not _connect():
        retry_count += 1
        if retry_count < MAX_RETRIES:
            push_warning("连接失败,重试 %d/%d" % [retry_count, MAX_RETRIES])
            await get_tree().create_timer(1.0).timeout
            return _try_connect()
        push_error("连接失败,已达最大重试次数")
        return false
    return true
```

### 5.2 Fallback 默认值

```gdscript
# ✅ 加载失败用默认值
func get_texture(path: String) -> Texture2D:
    var tex: Texture2D = load(path)
    if tex == null:
        push_warning("资源加载失败: %s,使用默认" % path)
        return default_texture
    return tex
```

### 5.3 安全降级

```gdscript
# ✅ 功能不可用时降级
func get_player_count() -> int:
    if not multiplayer.has_multiplayer_peer():
        return 1  # 单人模式
    return multiplayer.get_peers().size()
```

---

## 六、错误日志格式

### 6.1 统一前缀

```gdscript
# ✅ 用模块名前缀,方便过滤
print("[TerrainGenerator] 地形生成完成")
push_error("[Player] 体力异常: %.1f" % stamina)

# ❌ 无前缀
print("地形生成完成")  # 不知道哪个模块
```

### 6.2 关键信息必须含

```gdscript
# ✅ 含模块名 + 上下文 + 数值
push_error("[SaveManager] 存档读取失败: 路径=%s, 错误=%s" % [path, error_msg])

# ❌ 信息不足
push_error("读取失败")  # 不知道是哪个文件
```

### 6.3 中文 vs 英文

| 选择 | 建议 |
|------|------|
| 用户可见 | 中文 |
| 开发者日志 | 中文(项目主要是中文) |
| 库代码 | 英文(开源考虑) |

---

## 七、断言 vs 错误处理

| 场景 | 用 assert | 用 if + push_error |
|------|-----------|---------------------|
| 程序员违反前提 | ✅ | |
| 用户输入错误 | | ✅ |
| 资源加载失败 | | ✅ |
| 状态机非法转移 | ✅ | |
| 文件不存在 | | ✅ |
| 函数参数范围 | ✅ | |
| 网络连接失败 | | ✅ |

**核心原则**:`assert` 用于"不可能发生"的情况,`if + push_error` 用于"可能发生"的情况。

---

## 八、调试模式

### 8.1 Debug 输出开关

```gdscript
# scripts/utils/debug.gd
class_name Debug
extends Node

static var enabled: bool = OS.is_debug_build()

static func log(msg: String) -> void:
    if enabled:
        print(msg)

static func warn(msg: String) -> void:
    if enabled:
        push_warning(msg)
```

```gdscript
# 使用
Debug.log("[Player] 移动到: %s" % global_position)
```

### 8.2 Editor 标记

```gdscript
@tool
extends Node3D
## Editor 中也执行的脚本(用于编辑器扩展)

func _process(delta: float) -> void:
    if Engine.is_editor_hint():
        _update_gizmos()
```

---

## 九、错误处理 Checklist

写代码时自检:

| # | 检查项 |
|---|--------|
| 1 | 节点获取加 null 检查 |
| 2 | 数组访问加边界检查 |
| 3 | Dictionary 用 .get() + 默认值 |
| 4 | 资源加载加 null 检查 |
| 5 | 物理查询加 is_empty() 检查 |
| 6 | 关键操作加 assert |
| 7 | 错误用 push_error,不用 print |
| 8 | 用户输入不触发 assert |
| 9 | 错误日志含模块名 + 上下文 |
| 10 | 关键函数有 fallback / 重试逻辑 |