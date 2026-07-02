# 常见踩坑清单与排错指南

> 本文档配套 SKILL.md,列出"3D 数据 + 多视角渲染"架构开发中最常见的 12 个坑,以及排错方法。

---

## 坑 1:UI 跟着相机转

**症状**:菜单 / HUD 在 3D 模式下正常,切到 2.5D 后 UI 跟着旋转。

**原因**:UI 节点被挂在了 Camera3D 或 Player 下。

**修复**:
```
✅ 正确:UI 挂在 CanvasLayer(自动屏幕空间)
❌ 错误:UI 挂在 Player / Camera3D / World 下
```

**检测代码**:
```gdscript
# 在场景树里检查 UI 节点路径
for ui in get_tree().get_nodes_in_group("ui"):
    if ui.get_parent() is Camera3D or ui.get_parent() is CharacterBody3D:
        push_warning("UI %s 不应挂在 %s 下" % [ui.name, ui.get_parent().name])
```

---

## 坑 2:2D 视角下"看不到"高度

**症状**:切换到 2D 俯视后,所有玩家 / 物体看起来都贴在地面,分不清哪个高哪个矮。

**原因**:正交俯视相机的 Y 轴被压缩到 1 个像素。

**修复**:三选一
1. **阴影大小** —— 物体在地面画一个圆,半径与高度成正比
2. **高度条** —— 头顶一根竖线 + 数字
3. **光柱 / 高亮** —— 关键目标发射光柱

```gdscript
# 推荐:阴影大小方案最简单
func _process(_delta: float) -> void:
    if ViewManager.current_view != ViewManager.ViewMode.TOP_DOWN_2D:
        return
    var height := global_position.y
    $Shadow.scale = Vector3.ONE * (1.0 + height * 0.2)
    $Shadow.modulate.a = clamp(1.0 - height * 0.1, 0.3, 1.0)
```

---

## 坑 3:拾取"看起来对"但点不中

**症状**:鼠标点击地面有反应,但点物体经常打偏。

**原因**:拾取射线方向写死了(只用相机前向),或者在 2.5D / 2D 模式下用了错误的射线起点。

**修复**:
```gdscript
# ❌ 错误:统一用相机前向
var ray_dir := -camera.global_transform.basis.z

# ✅ 正确:从屏幕坐标反推射线
var ray_origin := camera.project_ray_origin(screen_pos)
var ray_dir := camera.project_ray_normal(screen_pos)
```

**调试技巧**:在射线终点画一个 Marker3D,看实际位置对不对。
```gdscript
func _ray_pick_3d(screen_pos: Vector2) -> Dictionary:
    var camera := get_viewport().get_camera_3d()
    var from := camera.project_ray_origin(screen_pos)
    var to := from + camera.project_ray_normal(screen_pos) * 1000.0
    # 调试:画射线
    if Engine.is_editor_hint() or OS.has_feature("debug"):
        DebugDraw.draw_line(from, to, Color.RED)
    ...
```

---

## 坑 4:切换视角后玩家移动方向反了

**症状**:3D 模式 WASD 正确,切到 2.5D 后按 W 玩家往后退。

**原因**:InputAdapter 没切换移动向量计算方式。

**修复**:
```gdscript
# ❌ 错误:不管什么视角都用相机朝向
return (camera.basis * Vector3(input.x, 0, input.y)).normalized()

# ✅ 正确:2.5D / 2D 用世界轴
match ViewManager.current_view:
    ViewManager.ViewMode.PERSPECTIVE_3D:
        return (camera_basis * Vector3(input.x, 0, input.y)).normalized()
    _:
        return Vector3(input.x, 0, input.y).normalized()  # 世界轴
```

---

## 坑 5:切换瞬间画面硬切

**症状**:按 V 切换视角瞬间黑屏或穿帮。

**原因**:直接 `camera.current = true`,没有过渡动画。

**修复**:用 CanvasModulate 淡入淡出 + 相机插值(详见 view-modes.md 第四章)。

```gdscript
func switch_to(mode: ViewMode, with_transition: bool = true) -> void:
    if with_transition:
        _play_transition(mode)
    else:
        _activate_camera(mode)
```

---

## 坑 6:鼠标捕获状态混乱

**症状**:切到 2D 后鼠标应该可见,但还被锁定;或者切回 3D 后鼠标没自动捕获。

**修复**:
```gdscript
# 在 ViewManager.view_changed 信号中处理
func _ready() -> void:
    ViewManager.view_changed.connect(_on_view_changed)

func _on_view_changed(mode: int) -> void:
    match mode:
        ViewManager.ViewMode.PERSPECTIVE_3D:
            Input.set_mouse_mode(Input.MOUSE_MODE_CAPTURED)
        _:
            Input.set_mouse_mode(Input.MOUSE_MODE_VISIBLE)
```

---

## 坑 7:2.5D 视觉风格"像 3D 又不像 2D"

**症状**:2.5D 视角看着既不真实也不像素,视觉上很尴尬。

**原因**:透视和正交混合,缺少风格化。

**修复**:加像素化后处理 shader + 限制调色板。

```glsl
// pixelate.gdshader
shader_type canvas_item;
uniform float pixel_size : hint_range(1.0, 32.0) = 4.0;
uniform sampler2D SCREEN_TEXTURE : hint_screen_texture;

void fragment() {
    vec2 pix_uv = floor(UV * (1.0 / pixel_size)) * pixel_size;
    COLOR = texture(SCREEN_TEXTURE, pix_uv);
}
```

或者用 Godot 的 `Environment` 设置 → 后处理 → 添加 Outline / Cel-shading。

---

## 坑 8:存档序列化把视角模式存进去了

**症状**:玩家 A 用 2D 视角保存,玩家 B 加载后也是 2D 视角。

**原因**:把 `ViewManager.current_view` 写进了世界存档。

**修复**:
```gdscript
# ❌ 错误
var save_data := {
    "world": world_state,
    "view_mode": ViewManager.current_view,  # 不应该存
}

# ✅ 正确:视角模式存到 PlayerPrefs(用户配置),不存世界数据
var world_save := world_state  # 只有世界数据
var user_prefs := { "view_mode": ViewManager.current_view }  # 单独存
```

---

## 坑 9:2D 模式下生物 AI 跳崖

**症状**:敌人 AI 在 2D 俯视下做出"跳跃"动作,玩家看到它飞起来又落下,体验诡异。

**原因**:2D 模式下玩家和生物都应该锁定 Y 轴,但 AI 脚本没做适配。

**修复**:
```gdscript
# AI 脚本
func _physics_process(delta: float) -> void:
    # 2D 模式下不处理垂直
    if ViewManager.current_view == ViewManager.ViewMode.TOP_DOWN_2D:
        velocity.y = 0
        move_and_slide()
        return
    # 原 3D AI 逻辑
    ...
```

---

## 坑 10:切换视角后 NavigationRegion3D 寻路失效

**症状**:AI 在 3D 模式能正常寻路,切到 2.5D 后 AI 卡住不动。

**原因**:NavigationRegion3D 的 baking 在编辑器里完成,理论上视角切换不应该影响。但有时相机的 `near` / `far` 切错了,导致 AI 不在视锥内被剔除。

**修复**:
```gdscript
# 确保相机的 far 足够大
camera.far = 1000.0  # 不要在 2D 模式设为 100
```

---

## 坑 11:三个相机同时存在导致画面撕裂

**症状**:画面有时候能看到两个相机叠加。

**原因**:多个 Camera3D 同时 `current = true`。

**修复**:
```gdscript
# 切换时只激活一个
func _activate_camera(mode: ViewMode) -> void:
    for m in cameras:
        var cam: Camera3D = cameras[m]
        cam.current = (m == mode)  # 只一个为 true
```

**检测**:场景里 `get_tree().get_nodes_in_group("camera")` 数量应该 ≤1。

---

## 坑 12:SubViewport 用于 HUD 时性能暴跌

**症状**:用 SubViewport 做小地图 / 第二视角后,帧率从 60 掉到 20。

**原因**:SubViewport 默认每帧重新渲染整个世界。

**修复**:
```gdscript
# 降频更新
$SubViewport.render_target_update_mode = SubViewport.UPDATE_DISABLED  # 默认不更新
$SubViewport.render_target_update_mode = SubViewport.UPDATE_ONCE  # 只在需要时刷新一次
# 或 UPDATE_WHEN_VISIBLE(只在可见时)
```

---

## 排错速查表

| 症状 | 优先检查 |
|------|----------|
| 切视角后画面黑屏 | ViewManager 的 cameras 字典是否绑对节点 |
| 鼠标点不到物体 | Picker 的射线方向是否随视角切换 |
| UI 跟着相机转 | UI 节点是否挂在 Player / Camera3D 下 |
| 2D 看不出高度 | 是否实现了阴影 / 高度条方案 |
| 玩家移动方向反了 | InputAdapter 的视角分支是否正确 |
| 切换瞬间穿帮 | 是否用了 transition 动画 |
| 鼠标状态错乱 | view_changed 信号是否处理 Input.set_mouse_mode |
| AI 切视角卡住 | 2D 模式是否禁用 AI 的垂直逻辑 |
| 存档污染 | 是否把 view_mode 写进了世界存档 |
| 性能突然暴跌 | 是否滥用 SubViewport |

---

## 调试工具推荐

| 工具 | 用途 |
|------|------|
| `DebugDraw` 插件 | 画射线 / 包围盒,可视化调试 |
| `OS.has_feature("debug")` | 仅 debug 模式打印日志 |
| `Remote` 场景树 | 运行时查看节点树状态 |
| `Camera3D.current` 检查 | 确保只有一个相机激活 |
| `NavigationServer3D` | 寻路调试可视化 |

---

## 经验法则

> **遇到视角相关 bug,90% 的情况是这三类问题之一:**
> 1. UI 没挂在 CanvasLayer
> 2. 拾取射线方向没随视角切换
> 3. 多个 Camera3D 同时 current
>
> 先查这三项,能省 80% 调试时间。