---
name: godot-multi-view-architecture
description: Godot 项目的"3D 数据 + 多视角渲染"架构开发指南。当游戏底层物理、玩家、生成全是 3D,但渲染层需要支持 3D 透视 / 2.5D 等距 / 2D 俯视三种视角切换时,使用本 skill。它定义了 ViewManager 单例、输入适配器、拾取适配器、UI 锚定策略等核心抽象。
license: MIT
metadata:
  author: gbot-dev
  version: "0.1.0"
  project: IndianSimulator
compatibility: Godot 4.x(GDScript)
---

# Godot 多视角架构(3D 数据 + 可切换渲染)

## Tasks Checklist

- [ ] 确认设计:**数据层固定 3D**,渲染层切换
- [ ] 设计 ViewManager 单例的接口与信号
- [ ] 准备三个相机预设(3D / 2.5D / 2D)
- [ ] 抽象输入适配器(玩家移动、视角控制)
- [ ] 抽象拾取适配器(鼠标点击 → 世界坐标)
- [ ] 设计 UI 锚定策略(屏幕空间 vs 世界空间)
- [ ] 实现视角切换动画(0.3-0.5s 插值)
- [ ] 处理好 2D 视角下的高度信息丢失问题
- [ ] 持久化:只存 3D 世界数据,不存视角模式

---

## 一、核心理念

> **"一个世界,多种看法。"**

| 层 | 实现 | 是否切换 |
|----|------|----------|
| **数据层** | CharacterBody3D、物理空间、生物 AI、存档 | ❌ 固定 3D |
| **逻辑层** | 玩家输入、拾取、合成、建造 | ✅ 通过适配器分支 |
| **渲染层** | Camera3D、MeshInstance3D、CanvasItem | ✅ 切换投影方式 |

### 为什么这样做

1. **代码复用最大化** —— 物理、AI、生成逻辑只写一次
2. **玩法差异化** —— 同一世界,不同视角有不同操作手感
3. **存档兼容** —— 永远存 3D 数据,切换视角不影响存档
4. **Godot 强项** —— Godot 的 3D 物理 + Camera3D 正交投影天然支持这套架构

### 不能这样做的场景

- 需要 2D 物理碰撞(Box2D)→ 本 skill 不适用,用纯 2D 引擎
- 需要 2D 专属的瓦片地图系统(TileMap,非 TileMapLayer)→ 视情况
- 主机 / 移动端性能极敏感 → 优先砍掉视角数量

---

## 二、架构总览

```
┌──────────────────────────────────────────────────────────┐
│                    ViewManager(单例)                       │
│  - current_view: ViewMode                                 │
│  - switch_to(mode, with_transition)                       │
│  - signal view_changed(new_view)                          │
└──────────────────────────────────────────────────────────┘
        │              │              │
        ▼              ▼              ▼
┌──────────────┐ ┌──────────────┐ ┌──────────────┐
│ Camera3D_3D  │ │ Camera3D_25D │ │ Camera3D_2D  │
│(Perspective) │ │(Orthogonal)  │ │(Orthogonal)  │
└──────────────┘ └──────────────┘ └──────────────┘
        │              │              │
        └──────────────┴──────────────┘
                       ▼
        ┌──────────────────────────────┐
        │  InputAdapter(玩家输入适配)  │
        │  Picker(拾取适配)            │
        └──────────────────────────────┘
                       ▼
        ┌──────────────────────────────┐
        │  3D 世界(数据层,不变)        │
        │  - CharacterBody3D 玩家     │
        │  - StaticBody3D 地形 / 方块  │
        │  - NavigationRegion3D 寻路  │
        └──────────────────────────────┘
```

---

## 三、核心抽象(必读)

### 3.1 ViewManager 单例

**职责**:全局唯一的视角状态机。

```gdscript
# scripts/managers/view_manager.gd
extends Node
signal view_changed(new_view: int)

enum ViewMode { PERSPECTIVE_3D, ISOMETRIC_25D, TOP_DOWN_2D }

@export var cameras: Dictionary  # { ViewMode: Camera3D }
@export var transition_duration: float = 0.4

var current_view: ViewMode = ViewMode.PERSPECTIVE_3D
var _tween: Tween

func _ready() -> void:
    # 注册为全局单例
    Engine.register_singleton("ViewManager", self)
    _activate_camera(current_view)

func switch_to(mode: ViewMode, with_transition: bool = true) -> void:
    if mode == current_view:
        return
    current_view = mode
    if with_transition:
        _play_transition()
    else:
        _activate_camera(mode)
    view_changed.emit(mode)

func _activate_camera(mode: ViewMode) -> void:
    for m in cameras:
        var cam: Camera3D = cameras[m]
        cam.current = (m == mode)

func _play_transition() -> void:
    # 用 CanvasModulate 淡入淡出 + 相机插值,避免硬切
    if _tween:
        _tween.kill()
    _tween = create_tween()
    _tween.tween_callback(_activate_camera.bind(current_view))
    # 可在此加 0.4s 的 FOV / position 插值
```

**使用**:
```gdscript
ViewManager.switch_to(ViewManager.ViewMode.ISOMETRIC_25D)
```

### 3.2 InputAdapter(玩家输入适配)

**职责**:根据当前视角返回不同的移动向量。

```gdscript
# scripts/player/input_adapter.gd
class_name PlayerInputAdapter
extends Node

static func get_movement_direction(camera_basis: Basis) -> Vector3:
    var input := Input.get_vector("move_left", "move_right", "move_forward", "move_backward")
    match ViewManager.current_view:
        ViewManager.ViewMode.PERSPECTIVE_3D:
            # 跟随相机朝向
            return (camera_basis * Vector3(input.x, 0, input.y)).normalized()
        ViewManager.ViewMode.ISOMETRIC_25D, ViewManager.ViewMode.TOP_DOWN_2D:
            # 固定世界轴,不跟相机旋转
            return Vector3(input.x, 0, input.y).normalized()
    return Vector3.ZERO
```

### 3.3 Picker(拾取适配)

**职责**:把屏幕坐标 → 世界物体。**三种视角的拾取射线方向完全不同**。

```gdscript
# scripts/managers/picker.gd
class_name WorldPicker

static func pick_at_screen_pos(screen_pos: Vector2) -> Dictionary:
    match ViewManager.current_view:
        ViewManager.ViewMode.PERSPECTIVE_3D:
            return _ray_pick_3d(screen_pos)
        ViewManager.ViewMode.ISOMETRIC_25D:
            return _ray_pick_isometric(screen_pos)
        ViewManager.ViewMode.TOP_DOWN_2D:
            return _ray_pick_topdown(screen_pos)
    return {}

# 详见 references/view-modes.md
```

### 3.4 UI 锚定策略

| UI 类型 | 锚定方式 | 例子 |
|---------|----------|------|
| **HUD**(血条、小地图、库存) | 屏幕空间(Control 节点直接放 CanvasLayer) | 屏幕四角固定 UI |
| **世界物体提示**(选中框、血条、NPC 名字) | 世界空间 → 屏幕投影 | `camera.unproject_position(world_pos)` |
| **场景 UI**(对话、菜单) | 屏幕空间 | 全屏覆盖 |

**禁止**把 UI 节点挂在玩家或相机下,会跟随视角移动。

---

## 四、三种视角速览

完整参数与代码见 `references/view-modes.md`。

| 视角 | Camera3D 投影 | 旋转 | 玩家输入 | 拾取射线 |
|------|---------------|------|----------|----------|
| **3D 透视** | `PROJECTION_PERSPECTIVE` | 默认 | WASD + 鼠标 | 从相机发射 3D 射线 |
| **2.5D 等距** | `PROJECTION_ORTHOGONAL` | (-55°, -45°, 0) | WASD 固定世界轴 / 鼠标点地 | 倾斜射线 |
| **2D 俯视** | `PROJECTION_ORTHOGONAL` | (-90°, 0, 0) | WASD 固定 XZ | 从相机垂直向下射线 |

---

## 五、关键技术问题清单

| # | 问题 | 应对方案 |
|---|------|----------|
| 1 | 2D 视角下 Z 轴高度丢失 | 玩家始终 Y=0;其他物体显示高度条 / 阴影大小提示 |
| 2 | 2.5D 角度选哪种 | 经典 45° 斜俯视(Diablo) 或 正面 2.5D(Don't Starve 玩家朝向固定) |
| 3 | 2D / 2.5D 视角下光照 | 关闭方向光阴影,改用 2D 烘焙贴图或后处理 |
| 4 | 2.5D 视觉风格平庸 | 加像素化后处理(fragment shader 量化颜色)+ 法线贴图强化 |
| 5 | UI 锚点混乱 | UI 永远屏幕空间;世界提示用 `unproject_position` |
| 6 | 切换硬切突兀 | 0.3-0.5s CanvasModulate 淡入淡出 + 相机 FOV / position 插值 |
| 7 | 存档序列化 | 永远存 3D 数据,视角模式不存档(每个玩家独立偏好) |
| 8 | 生物 AI 寻路 | NavigationRegion3D 不变,三种视角共用同一套 |
| 9 | 2.5D 旋转自由 vs 锁定 | 锁定 4 方向(简化) 或 自由旋转(进阶) 二选一 |
| 10 | 切换时鼠标状态 | 3D 模式捕获鼠标,2D / 2.5D 模式释放鼠标 |

---

## 六、反模式(绝对禁止)

| ❌ 反模式 | 为什么错 |
|----------|----------|
| 把 UI 挂在 Camera3D 或 Player 下 | UI 会跟着相机 / 玩家移动,无法固定屏幕 |
| 视角切换时同步切换物理空间 | 物理应是 3D 一套,切换视图只是渲染切换 |
| 把视角模式写进存档 | 视角是玩家偏好,不是世界状态 |
| 用 TileMap 做 2.5D 地形 | TileMap 是 2D 物理空间,违反"3D 数据统一"原则 |
| 在 3D 透视模式下用 2D 射线拾取 | 拾取逻辑必须随视角切换 |
| 给每种视角写一份独立的玩家脚本 | 应该是 InputAdapter 一份 + 视角分支 |
| 切换视角时销毁 / 重建节点 | 应该只切换 Camera.current 属性 |

---

## 七、开发路线图

| 阶段 | 目标 |
|------|------|
| **1** | ViewManager + 三种相机预设 + 硬切换 |
| **2** | InputAdapter + Picker + 玩家在不同视角下都能移动 |
| **3** | 视角切换动画(0.4s 插值 + 淡入淡出) |
| **4** | 鼠标状态自动切换(3D 捕获 / 2D 释放) |
| **5** | UI 锚定:屏幕空间 + 世界提示 |
| **6** | 2.5D 后处理(像素化、调色板限制) |
| **7** | 2D 高度信息提示(柱状条 / 阴影) |

---

## 八、参考资源

| 资源 | 说明 |
|------|------|
| `references/view-modes.md` | 三种视角的详细实现、参数、完整代码 |
| `references/common-pitfalls.md` | 踩坑清单与排错指南 |
| Godot 官方: Cameras | https://docs.godotengine.org/en/stable/tutorials/3d/using_transforms.html |
| Project Zomboid | 3D iso ↔ 2D top-down 切换的真实案例 |
| Don't Starve | 2.5D 风格化的标杆 |

---

## 九、相关 Skill / 项目记忆

- 项目根目录:`Z:\gbot`
- 项目说明:`Z:\gbot\CLAUDE.md`
- 项目设计文档:`Z:\gbot\.docs\YYYY-MM-DD/`
- **玩法定义方法论:`game-design-doc` skill**(`.claude/skills/game-design-doc/`)
  - 在进入本 skill 开发前,应先完成玩法定义文档 v1.0.0
  - 本 skill 解决"怎么实现多视角",game-design-doc 解决"玩法定义流程"
- 引擎:Godot 4.6(GDScript)