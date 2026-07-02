# 性能优化与监控

> 配套 SKILL.md,提供 Godot 项目性能优化的标准做法和监控手段。

---

## 一、帧率红线

| 指标 | 红线 | 超出后果 |
|------|------|----------|
| 单帧时间 | < 16ms(60 FPS) | 玩家感到卡顿 |
| 顶点总数(单场景) | < 100K | GPU 瓶颈 |
| DrawCall | < 200 | CPU 瓶颈 |
| 物理对象 | < 100 | 物理计算慢 |
| 内存占用 | < 500 MB | 低端机崩溃 |

---

## 二、_process 优化

### 2.1 不要在 _process 做重计算

```gdscript
# ❌ 每帧计算
func _process(delta: float) -> void:
    var nearby_enemies = find_nearby_enemies()  # O(n) 扫描
    update_ai(nearby_enemies)

# ✅ 用 timer 间隔
var _scan_timer: float = 0.0
const SCAN_INTERVAL := 0.5

func _process(delta: float) -> void:
    _scan_timer += delta
    if _scan_timer >= SCAN_INTERVAL:
        _scan_timer = 0.0
        var nearby_enemies = find_nearby_enemies()
        update_ai(nearby_enemies)
```

### 2.2 不要在 _process 做 IO

```gdscript
# ❌ 每帧读文件
func _process(delta: float) -> void:
    var data = file.read_line()

# ✅ _ready 一次性读
var _config_data: Dictionary

func _ready() -> void:
    var file = FileAccess.open(CONFIG_PATH, FileAccess.READ)
    _config_data = JSON.parse_string(file.get_as_text())
```

### 2.3 不要在 _process 做字符串拼接

```gdscript
# ❌ 每帧拼接字符串
func _process(delta: float) -> void:
    debug_label.text = "HP: " + str(hp) + " / " + str(max_hp)

# ✅ 只在数值变化时更新
var _last_hp: int = -1

func _process(delta: float) -> void:
    if hp != _last_hp:
        _last_hp = hp
        debug_label.text = "HP: %d / %d" % [hp, max_hp]
```

---

## 三、物理优化

### 3.1 物理对象数量

```gdscript
# 控制同屏物理对象 < 100
# - 远处的敌人用静态代理
# - 大群粒子用 GPUParticles3D(不用 RigidBody)
```

### 3.2 物理查询频率

```gdscript
# ❌ 每物理帧 raycast
func _physics_process(delta: float) -> void:
    var result = space.intersect_ray(query)

# ✅ 间隔触发
var _raycast_timer: float = 0.0
const RAYCAST_INTERVAL := 0.1

func _physics_process(delta: float) -> void:
    _raycast_timer += delta
    if _raycast_timer >= RAYCAST_INTERVAL:
        _raycast_timer = 0.0
        var result = space.intersect_ray(query)
        _process_result(result)
```

### 3.3 Shape 选择

| 用途 | 推荐 Shape |
|------|-----------|
| 角色胶囊 | `CapsuleShape3D` |
| 地形碰撞 | `HeightMapShape3D` |
| 简单盒子 | `BoxShape3D` |
| 球形区域 | `SphereShape3D` |
| 复杂形状 | `ConcavePolygonShape3D`(慎用,慢) |

---

## 四、Mesh / Vertex 优化

### 4.1 LOD(Level of Detail)

```gdscript
# scripts/utils/lod_manager.gd
@export var high_lod_distance := 50.0
@export var medium_lod_distance := 100.0
@export var low_lod_distance := 200.0

func _process(_delta: float) -> void:
    var dist_to_camera: float = global_position.distance_to(camera.global_position)
    if dist_to_camera < high_lod_distance:
        _set_lod(LOD.HIGH)
    elif dist_to_camera < medium_lod_distance:
        _set_lod(LOD.MEDIUM)
    elif dist_to_camera < low_lod_distance:
        _set_lod(LOD.LOW)
    else:
        visible = false  # 不可见
```

### 4.2 静态物体的 Instancing

```gdscript
# ✅ 多个相同装饰用 MultiMeshInstance3D
var _multi_mesh: MultiMeshInstance3D

func _spawn_many_trees(count: int) -> void:
    _multi_mesh = MultiMeshInstance3D.new()
    _multi_mesh.multimesh = MultiMesh.new()
    _multi_mesh.multimesh.transform_format = MultiMesh.TRANSFORM_3D
    _multi_mesh.multimesh.mesh = tree_mesh
    _multi_mesh.multimesh.instance_count = count

    for i in range(count):
        var transform_3d := Transform3D(Basis(), random_position())
        _multi_mesh.multimesh.set_instance_transform(i, transform_3d)
```

### 4.3 Mesh 复用

```gdscript
# ✅ 相同 mesh 引用同一资源
var _rock_mesh: Mesh = preload("res://assets/models/rock.tres")

func _create_rock(pos: Vector3) -> void:
    var rock := MeshInstance3D.new()
    rock.mesh = _rock_mesh  # 复用
    rock.position = pos
```

---

## 五、DrawCall 优化

### 5.1 减少透明物体

```gdscript
# 透明物体不写深度,排序代价高
# - 水面用半透明 + 简化
# - 粒子用 GPUParticles(不是 CPUParticles)
```

### 5.2 合并材质

```gdscript
# ✅ 多个 mesh 共用同一材质(减少 material 切换)
var _grass_material := StandardMaterial3D.new()
_grass_material.albedo_color = Color(0.3, 0.6, 0.2)

for mesh in grass_meshes:
    mesh.material_override = _grass_material
```

---

## 六、内存优化

### 6.1 释放不用的资源

```gdscript
func cleanup() -> void:
    # 释放临时资源
    if _temp_texture:
        _temp_texture = null  # 解除引用,触发 GC

    # 释放动态节点
    for node in _temp_nodes:
        node.queue_free()
    _temp_nodes.clear()
```

### 6.2 复用对象池

```gdscript
# scripts/utils/object_pool.gd
class_name ObjectPool

var _pool: Array = []
var _factory: Callable

func _init(factory: Callable) -> void:
    _factory = factory

func get() -> Object:
    if _pool.is_empty():
        return _factory.call()
    return _pool.pop_back()

func release(obj: Object) -> void:
    _pool.append(obj)

# 使用:子弹 / 粒子 / 怪物
var _bullet_pool: ObjectPool

func _ready() -> void:
    _bullet_pool = ObjectPool.new(_create_bullet)

func _shoot() -> void:
    var bullet = _bullet_pool.get()
    bullet.fire(target_position)
```

---

## 七、性能监控

### 7.1 FPS 显示

```gdscript
# scripts/utils/performance_monitor.gd
extends Label

var _update_timer: float = 0.0

func _process(delta: float) -> void:
    _update_timer += delta
    if _update_timer >= 0.5:
        _update_timer = 0.0
        var fps: float = Engine.get_frames_per_second()
        var frame_time: float = delta * 1000.0
        text = "FPS: %d | %.1fms" % [fps, frame_time]
```

### 7.2 性能警告

```gdscript
# scripts/utils/performance_monitor.gd
extends Node

var _last_warning: float = 0.0

func _process(delta: float) -> void:
    if delta > 0.020:  # 超过 50 FPS
        var now: float = Time.get_ticks_msec() / 1000.0
        if now - _last_warning > 5.0:  # 5 秒最多警告一次
            _last_warning = now
            push_warning("帧率警告: %.1fms (%.1f FPS)" % [delta * 1000.0, 1.0 / delta])
```

---

## 八、Profile 工具

### 8.1 Godot Profiler

```
Godot Editor → Debug → Profiler
- 查看每帧耗时分布
- 找出瓶颈函数
- 查看内存使用
```

### 8.2 自建 Profile 点

```gdscript
# scripts/utils/profiler.gd
class_name Profiler

var _sections: Dictionary = {}

static func begin(section: String) -> void:
    _sections[section] = Time.get_ticks_usec()

static func end(section: String) -> void:
    if not section in _sections:
        return
    var elapsed: int = Time.get_ticks_usec() - _sections[section]
    print("[Profile] %s: %.2fms" % [section, elapsed / 1000.0])
    _sections.erase(section)

# 使用
Profiler.begin("terrain_generation")
_generate_heights()
Profiler.end("terrain_generation")
```

---

## 九、性能优化 Checklist

| # | 检查项 | 通过标准 |
|---|--------|----------|
| 1 | _process 内不做 IO | ✅ |
| 2 | _process 内不做重计算 | ✅ |
| 3 | 字符串拼接不进热路径 | ✅ |
| 4 | 物理对象 < 100 | ✅ |
| 5 | 顶点 < 100K | ✅ |
| 6 | 用 MultiMesh 处理大量重复 | ✅ |
| 7 | LOD 远距离降级 | ✅ |
| 8 | 用 @onready 缓存节点 | ✅ |
| 9 | 资源用 preload | ✅ |
| 10 | 临时节点 queue_free | ✅ |
| 11 | 帧率 < 16ms(60 FPS) | ✅ |
| 12 | 内存 < 500 MB | ✅ |