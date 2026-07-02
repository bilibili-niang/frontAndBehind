# 资源管理规范

> 配套 SKILL.md,定义 Godot 项目中资源(场景 / 贴图 / 音频 / 数据)的加载、引用、释放规范。

---

## 一、节点引用

### 1.1 用 @onready(强制)

```gdscript
# ✅ 用 @onready
@onready var camera: Camera3D = $CameraPivot/Camera3D
@onready var mesh: MeshInstance3D = $Mesh

func _ready() -> void:
    camera.current = true  # 安全
    mesh.visible = true

# ❌ 不用 @onready(慢 + 不安全)
func _ready() -> void:
    var camera = get_node("CameraPivot/Camera3D")  # 每次查
    camera.current = true
```

### 1.2 路径用 $/NodeName

```gdscript
# ✅ 直接子节点用 $
@onready var mesh: MeshInstance3D = $Mesh

# ✅ 嵌套用 $/Child/Grandchild
@onready var camera: Camera3D = $CameraPivot/Camera3D

# ❌ 不用绝对路径(跨场景会崩)
@onready var player = get_node("/root/Main/Player")
```

### 1.3 跨节点引用

```gdscript
# ✅ 用 group + get_first_node_in_group
func _ready() -> void:
    add_to_group("enemies")

# 其他脚本查找
var enemy = get_tree().get_first_node_in_group("enemies")
```

---

## 二、资源加载

### 2.1 静态资源用 preload

```gdscript
# ✅ preload(编译时加载,更快)
const PLAYER_SCENE := preload("res://scenes/player.tscn")
const DEFAULT_TEXTURE := preload("res://assets/textures/default.png")

# ❌ load(运行时加载,慢)
var player_scene = load("res://scenes/player.tscn")
```

### 2.2 动态资源用 load + 检查

```gdscript
# ✅ 动态路径用 load + null 检查
func load_texture(path: String) -> Texture2D:
    var tex: Texture2D = load(path)
    if tex == null:
        push_error("纹理加载失败: %s" % path)
        return DEFAULT_TEXTURE
    return tex

# ❌ 不检查
func load_texture(path: String) -> Texture2D:
    return load(path)
```

### 2.3 大量资源用 ResourceLoader

```gdscript
# ✅ 异步加载(不阻塞主线程)
func load_async(path: String) -> void:
    ResourceLoader.load_threaded_request(path)

# 之后轮询
func _process(delta: float) -> void:
    var progress: Array = []
    var result = ResourceLoader.load_threaded_get_status(path, progress)
    if result == ResourceLoader.THREAD_LOAD_LOADED:
        var texture: Texture2D = ResourceLoader.load_threaded_get(path)
        _on_texture_loaded(texture)
```

### 2.4 缓存常用资源

```gdscript
# scripts/utils/resource_cache.gd
class_name ResourceCache

var _cache: Dictionary = {}

static func get_mesh(path: String) -> Mesh:
    if path in _cache:
        return _cache[path]
    var mesh: Mesh = load(path)
    if mesh:
        _cache[path] = mesh
    return mesh

static func clear() -> void:
    _cache.clear()
```

---

## 三、场景实例化

### 3.1 标准实例化

```gdscript
# ✅ 实例化 + 检查
func spawn_enemy(pos: Vector3) -> Node3D:
    var scene: PackedScene = preload("res://scenes/enemy.tscn")
    var enemy: Node3D = scene.instantiate()
    if enemy == null:
        push_error("敌人实例化失败")
        return null
    enemy.position = pos
    add_child(enemy)
    return enemy

# ❌ 不检查
func spawn_enemy(pos: Vector3) -> void:
    var enemy = preload("res://scenes/enemy.tscn").instantiate()
    enemy.position = pos
    add_child(enemy)
```

### 3.2 大量实例用对象池

```gdscript
# 子弹 / 粒子 / 怪物用对象池
# 见 performance.md 的 ObjectPool
```

---

## 四、资源释放

### 4.1 节点释放

```gdscript
# ✅ queue_free 安全释放
func cleanup() -> void:
    enemy.queue_free()  # 在当前帧结束时释放

# ❌ free 立即释放(可能出问题)
func cleanup() -> void:
    enemy.free()  # 如果节点还在处理中,会崩
```

### 4.2 Texture / Mesh 释放

```gdscript
# RefCounted 资源自动 GC,只需解除引用
func cleanup() -> void:
    _temp_texture = null  # 解除引用

# 显式释放(不常用)
func cleanup() -> void:
    ResourceLoader.remove_resource_cache_entry(path)
```

---

## 五、存档(用户数据)

### 5.1 路径用 user://

```gdscript
# ✅ 跨平台用户目录
var save_path := "user://save.json"

# ❌ 绝对路径(Windows / Mac / Linux 不同)
var save_path := "C:/Users/admin/save.json"
```

### 5.2 存档 IO

```gdscript
# 写入
func save_game() -> bool:
    var data := {
        "version": "0.1.0",
        "timestamp": Time.get_unix_time_from_system(),
        "player": {...}
    }

    var file := FileAccess.open(SAVE_PATH, FileAccess.WRITE)
    if file == null:
        push_error("无法写入存档: %s,错误=%s" % [SAVE_PATH, error_string(FileAccess.get_open_error())])
        return false

    file.store_string(JSON.stringify(data, "  "))
    file.close()
    return true

# 读取
func load_game() -> Dictionary:
    if not FileAccess.file_exists(SAVE_PATH):
        return {}

    var file := FileAccess.open(SAVE_PATH, FileAccess.READ)
    if file == null:
        push_error("无法读取存档")
        return {}

    var text := file.get_as_text()
    file.close()

    var data: Variant = JSON.parse_string(text)
    if data == null:
        push_error("存档 JSON 解析失败")
        return {}

    return data
```

### 5.3 存档目录

```gdscript
# 创建子目录
DirAccess.make_dir_recursive_absolute("user://saves/")

# 列出存档文件
var dir := DirAccess.open("user://saves/")
if dir:
    dir.list_dir_begin()
    var file_name := dir.get_next()
    while file_name != "":
        print(file_name)
        file_name = dir.get_next()
    dir.list_dir_end()
```

---

## 六、跨场景资源

### 6.1 Autoload 单例

```ini
# project.godot
[autoload]

GameState="*res://scripts/autoload/game_state.gd"
```

```gdscript
# scripts/autoload/game_state.gd
extends Node

var current_country: String = "home"
var collected_items: Dictionary = {}
```

### 6.2 全局资源

```gdscript
# scripts/data/global_resources.gd
extends Node

var player_data: PlayerData = preload("res://resources/player_data.tres")
var config: ConfigData = preload("res://resources/config.tres")
```

---

## 七、内存泄漏检测

### 7.1 节点泄漏

```gdscript
# 检测未释放的节点
func _process(_delta: float) -> void:
    var total_nodes: int = get_tree().get_node_count()
    if total_nodes > 10000:
        push_warning("节点数过多: %d(可能有泄漏)" % total_nodes)
```

### 7.2 内存监控

```gdscript
func _process(_delta: float) -> void:
    var mem: int = OS.get_static_memory_usage()
    if mem > 500 * 1024 * 1024:  # 500 MB
        push_warning("内存使用过高: %d MB" % (mem / 1024 / 1024))
```

---

## 八、Asset 导入设置

### 8.1 纹理导入

```ini
# texture.tres.import
[remap]

importer="texture"
type="CompressedTexture2D"
[deps]

source_file="res://assets/textures/grass.png"
[params]

compress/mode=1
compress/high_quality=false
mipmaps/generate=true
```

### 8.2 Mesh 导入

```ini
# mesh.glb.import
[params]

nodes/root_type="Node3D"
meshes/create_shadow_meshes=true
meshes/light_baking=1
```

### 8.3 音频导入

```ini
# audio.ogg.import
[params]

compress/mode=2  # Ogg Vorbis
```

---

## 九、资源 Checklist

| # | 检查项 | 通过标准 |
|---|--------|----------|
| 1 | 静态资源用 preload | ✅ |
| 2 | 动态资源用 load + null 检查 | ✅ |
| 3 | 节点引用用 @onready | ✅ |
| 4 | 不在 _process 内 load | ✅ |
| 5 | 路径用 res:// 或 user:// | ✅ |
| 6 | 释放用 queue_free | ✅ |
| 7 | 大量对象用对象池 | ✅ |
| 8 | RefCounted 资源 GC | ✅ |
| 9 | 大量异步加载用 thread | ✅ |
| 10 | 定期监控内存 | ✅ |