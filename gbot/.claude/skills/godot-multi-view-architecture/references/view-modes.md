# 三种视角的详细实现

> 本文档配套 SKILL.md,提供 3D 透视 / 2.5D 等距 / 2D 俯视三种视角的**完整参数、相机配置、输入映射、拾取代码**。可直接复制到项目中使用。

---

## 一、3D 透视(FPS / TPS)

### 1.1 相机配置

```gdscript
# scripts/cameras/camera_3d_perspective.gd
extends Camera3D

func _ready() -> void:
    projection = PROJECTION_PERSPECTIVE
    fov = 75.0
    near = 0.05
    far = 500.0
    # 位置跟随玩家,由玩家脚本驱动
```

### 1.2 玩家移动

```gdscript
# scripts/player/player_3d_controller.gd
extends CharacterBody3D

@export var speed := 5.0
@export var mouse_sensitivity := 0.002
@export var gravity := 20.0
@export var jump_force := 8.0

@onready var camera_pivot: Node3D = $CameraPivot
@onready var camera: Camera3D = $CameraPivot/Camera3D

func _ready() -> void:
    if ViewManager.current_view == ViewManager.ViewMode.PERSPECTIVE_3D:
        Input.set_mouse_mode(Input.MOUSE_MODE_CAPTURED)

func _input(event: InputEvent) -> void:
    if not ViewManager.current_view == ViewManager.ViewMode.PERSPECTIVE_3D:
        return
    if event is InputEventMouseMotion and Input.get_mouse_mode() == Input.MOUSE_MODE_CAPTURED:
        rotate_y(-event.relative.x * mouse_sensitivity)
        camera_pivot.rotate_x(-event.relative.y * mouse_sensitivity)
        camera_pivot.rotation.x = clamp(camera_pivot.rotation.x, deg_to_rad(-80), deg_to_rad(80))
    if event.is_action_pressed("ui_cancel"):
        Input.set_mouse_mode(Input.MOUSE_MODE_VISIBLE)

func _physics_process(delta: float) -> void:
    if not is_on_floor():
        velocity.y -= gravity * delta
    if Input.is_action_just_pressed("jump") and is_on_floor():
        velocity.y = jump_force

    var dir := PlayerInputAdapter.get_movement_direction(global_transform.basis)
    if dir.length() > 0:
        velocity.x = dir.x * speed
        velocity.z = dir.z * speed
    else:
        velocity.x = move_toward(velocity.x, 0, speed * delta * 10)
        velocity.z = move_toward(velocity.z, 0, speed * delta * 10)
    move_and_slide()
```

### 1.3 拾取(从相机发射 3D 射线)

```gdscript
func _ray_pick_3d(screen_pos: Vector2) -> Dictionary:
    var camera := get_viewport().get_camera_3d()
    var from := camera.project_ray_origin(screen_pos)
    var to := from + camera.project_ray_normal(screen_pos) * 1000.0
    var space := get_world_3d().direct_space_state
    var query := PhysicsRayQueryParameters3D.create(from, to)
    var result := space.intersect_ray(query)
    return result  # { "position": Vector3, "collider": Object, ... }
```

### 1.4 适用玩法

- 近距离战斗
- 精细建造(对齐方块)
- 探索洞穴 / 室内
- 拾取小物件

---

## 二、2.5D 等距 / 斜俯视

### 2.1 相机配置

```gdscript
# scripts/cameras/camera_25d_isometric.gd
extends Camera3D

@export var size := 20.0  # 正交视域大小,数值越大看得越远
@export var angle_degrees := Vector3(-55, -45, 0)  # 经典 Diablo 角度

func _ready() -> void:
    projection = PROJECTION_ORTHOGONAL
    fov = size  # 正交模式下 fov 字段表示视域大小
    near = 0.05
    far = 1000.0
    rotation_degrees = angle_degrees
```

**常用角度组合**:

| 风格 | rotation_degrees | size | 视觉 |
|------|------------------|------|------|
| Diablo 经典 45° | (-55, -45, 0) | 15-25 | 斜俯视,信息密度高 |
| SimCity 等距 | (-35, -45, 0) | 30-50 | 浅俯视,地图视野大 |
| 复古 RPG | (-45, 0, 0) | 12-18 | 正前方 45°,贴 Don’t Starve 风 |

### 2.2 玩家移动

> 玩家仍然用 CharacterBody3D(3D 物理),但输入方向固定世界轴。

```gdscript
# 2.5D 模式下,InputAdapter 应该返回固定世界轴
# 在 input_adapter.gd 中:
ViewManager.ViewMode.ISOMETRIC_25D:
    return Vector3(input.x, 0, input.y).normalized()
```

**角色朝向**:可选锁定 4 方向(简化)或自由旋转(进阶)。

```gdscript
# 锁定 4 方向(根据最大输入分量决定朝向)
func _update_facing(direction: Vector3) -> void:
    if abs(direction.x) > abs(direction.z):
        rotation.y = PI / 2 if direction.x > 0 else -PI / 2
    else:
        rotation.y = 0 if direction.z > 0 else PI
```

### 2.3 拾取(倾斜射线)

```gdscript
func _ray_pick_isometric(screen_pos: Vector2) -> Dictionary:
    var camera := get_viewport().get_camera_3d()
    var from := camera.project_ray_origin(screen_pos)
    var normal := camera.project_ray_normal(screen_pos)
    var to := from + normal * 1000.0
    var space := get_world_3d().direct_space_state
    var query := PhysicsRayQueryParameters3D.create(from, to)
    return space.intersect_ray(query)
```

> 注意:从相机原点发射的射线方向 = 相机前向,所以从斜俯视相机发射的射线天然就是倾斜的。

### 2.4 视觉风格化(可选)

```gdscript
# scripts/post_process/pixelate.gdshader
shader_type canvas_item;

uniform float pixel_size : hint_range(1.0, 32.0) = 4.0;

void fragment() {
    vec2 pixelated_uv = floor(UV / pixel_size) * pixel_size + pixel_size * 0.5;
    COLOR = texture(SCREEN_TEXTURE, pixelated_uv);
}
```

把 shader 挂在 CanvasLayer 上,对整个屏幕像素化 → 出 2.5D 复古感。

### 2.5 适用玩法

- 探索 / 资源收集
- 多敌人战斗(Diablo 风)
- 村庄 / 城镇俯瞰
- 库存管理界面背景

---

## 三、2D 俯视(无纵深)

### 3.1 相机配置

```gdscript
# scripts/cameras/camera_2d_topdown.gd
extends Camera3D

@export var size := 20.0

func _ready() -> void:
    projection = PROJECTION_ORTHOGONAL
    fov = size
    near = 0.05
    far = 1000.0
    rotation_degrees = Vector3(-90, 0, 0)  # 完全俯视
```

### 3.2 玩家移动

> Y 轴始终对齐地面,不参与移动计算。

```gdscript
# 在 2D 模式下,玩家脚本应该强制 y 位置
func _physics_process(delta: float) -> void:
    var dir := PlayerInputAdapter.get_movement_direction(global_transform.basis)
    velocity.x = dir.x * speed
    velocity.z = dir.z * speed
    velocity.y = 0  # 2D 模式下不处理跳跃 / 重力
    move_and_slide()
```

### 3.3 拾取(纯垂直射线)

```gdscript
func _ray_pick_topdown(screen_pos: Vector2) -> Dictionary:
    var camera := get_viewport().get_camera_3d()
    # 2D 模式下相机完全俯视,射线天然垂直向下
    return _ray_pick_3d(screen_pos)  # 复用同一逻辑即可
```

### 3.4 高度信息保留(关键!)

> **2D 视角最大的问题:玩家看不出物体高度差。**

**解决方案**:

| 方案 | 实现 | 适用 |
|------|------|------|
| **阴影大小** | 物体在地面投影一个圆 / 椭圆形,半径与高度成正比 | 简单场景 |
| **高度条** | 物体头顶画一条细线 + 数字 | RTS 风 |
| **高度颜色** | 不同高度用不同颜色 / 透明度 | 战略游戏 |
| **光柱** | 高建筑从顶部发射光柱 | 突出关键目标 |

```gdscript
# 示例:玩家头顶画高度条
# scripts/ui/height_indicator.gd
extends Node3D

func _process(_delta: float) -> void:
    # 玩家身上挂一个 MeshInstance3D 作为高度条
    $HeightBar.scale.y = max(1.0, position.y)
    $HeightBar.visible = ViewManager.current_view == ViewManager.ViewMode.TOP_DOWN_2D
```

### 3.5 适用玩法

- 战略调度
- 大地图扫视
- RTS 视野管理
- 调试模式

---

## 四、视角切换的平滑过渡

### 4.1 简易方案:淡入淡出

```gdscript
# scripts/managers/view_transition.gd
extends CanvasLayer

@onready var fade_rect: ColorRect = $FadeRect

func fade_transition(duration: float, callback: Callable) -> void:
    var tween := create_tween()
    tween.tween_property(fade_rect, "modulate:a", 1.0, duration / 2.0)
    tween.tween_callback(callback)
    tween.tween_property(fade_rect, "modulate:a", 0.0, duration / 2.0)
```

### 4.2 进阶方案:相机插值

```gdscript
# scripts/managers/view_transition.gd
func animate_camera_transition(target: Camera3D, duration: float) -> void:
    var start_transform := $ActiveCamera.global_transform
    var end_transform := target.global_transform
    target.current = true
    var tween := create_tween()
    tween.tween_method(_interpolate_camera.bind(start_transform, end_transform), 0.0, 1.0, duration)

func _interpolate_camera(t: float, from: Transform3D, to: Transform3D) -> void:
    $ActiveCamera.global_transform = from.interpolate_with(to, t)
```

---

## 五、键盘 / 鼠标输入差异化

| 输入 | 3D 模式 | 2.5D 模式 | 2D 模式 |
|------|---------|-----------|---------|
| **WASD** | 相机朝向移动 | 世界轴移动 | 世界轴 XZ 移动 |
| **鼠标移动** | 视角旋转(捕获) | 无作用(光标模式) | 无作用(光标模式) |
| **左键点击** | 拾取 + 重新捕获鼠标 | 拾取 | 拾取 |
| **鼠标滚轮** | 武器切换 / 缩放 | 缩放相机 size | 缩放相机 size |
| **空格** | 跳跃 | 跳跃 / 互动(可选) | 无作用 |
| **E** | 互动 | 互动 | 互动 |
| **V** | 切换视角 | 切换视角 | 切换视角 |
| **ESC** | 释放鼠标 | 打开菜单 | 打开菜单 |

```gdscript
# 在 InputMap 中添加自定义动作
# project.godot 的 [input] 段:
v_switch_view={
"deadzone": 0.5,
"events": [Object(InputEventKey, "physical_keycode":86)]  # V 键
}
```

```gdscript
# scripts/managers/view_input.gd
func _unhandled_input(event: InputEvent) -> void:
    if event.is_action_pressed("v_switch_view"):
        _cycle_view()

func _cycle_view() -> void:
    var next := (ViewManager.current_view + 1) % ViewManager.ViewMode.size()
    ViewManager.switch_to(next as ViewManager.ViewMode)
```

---

## 六、视角相关的 UI 自适应

### 6.1 屏幕空间 UI(始终显示)

```gdscript
# scripts/ui/hud.gd
extends CanvasLayer

# HUD、库存、菜单 → 不需要任何视角适配
```

### 6.2 世界空间提示(选中框、血条)

```gdscript
# scripts/ui/world_prompt.gd
extends Node3D

@export var target: Node3D

func _process(_delta: float) -> void:
    if not target:
        return
    # 把世界坐标投影到屏幕坐标
    var camera := get_viewport().get_camera_3d()
    var screen_pos := camera.unproject_position(target.global_position + Vector3(0, 2, 0))
    # 把 UI 节点 position 设置为 screen_pos
    $Label.position = screen_pos
```

### 6.3 视角切换时自动隐藏 / 显示

```gdscript
# scripts/ui/aim_crosshair.gd
func _ready() -> void:
    ViewManager.view_changed.connect(_on_view_changed)

func _on_view_changed(mode: int) -> void:
    visible = (mode == ViewManager.ViewMode.PERSPECTIVE_3D)  # 仅 3D 模式显示准星
```

---

## 七、完整实战:从零搭一个最小多视角原型

```gdscript
# scenes/main.tscn
# - Main (Node3D)
#   - World (Node3D, world_builder.gd)
#   - Player (CharacterBody3D, player_3d_controller.gd)
#     - CameraPivot (Node3D)
#       - Camera3D_Perspective (Camera3D)
#       - Camera3D_Isometric (Camera3D, camera_25d_isometric.gd)
#       - Camera3D_TopDown (Camera3D, camera_2d_topdown.gd)
#   - ViewManager (Node, view_manager.gd)
#     - 引用三个相机到 cameras 字典
```

按 `F5` 运行,按 `V` 切视角。