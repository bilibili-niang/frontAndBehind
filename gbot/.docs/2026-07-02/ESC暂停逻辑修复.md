# ESC 暂停逻辑 Bug 修复

> **文档版本**:v0.1.0
> **创建日期**:2026-07-02
> **状态**:🟡 实施中
> **类型**:Bug 修复 + 新功能

---

## 1. Bug 描述

### 现象

按 ESC 键,只显示鼠标,游戏继续运行(玩家可移动 / 攀爬 / 触发战斗)。

### 原代码

```gdscript
# scripts/player/player_movement.gd
if event.is_action_pressed("ui_cancel"):
    Input.set_mouse_mode(Input.MOUSE_MODE_VISIBLE)
```

### 原因

ESC 逻辑只设置了鼠标模式,没有调用 `get_tree().paused`,也没有暂停菜单。

---

## 2. 设计方案

### 2.1 参考的游戏

| 游戏 | 暂停触发 | 菜单 | 退出 |
|------|----------|------|------|
| **原神**(大哥指定) | ESC | 中央模态 | ESC / 点击空白 / 点击继续 |
| **塞尔达:旷野之息** | + | 全屏 tab | B |
| **艾尔登法环** | ESC | 左侧纵向 | ESC / 点击继续 |
| **黑神话:悟空** | ESC | 顶部横向 | ESC / 点击继续 |
| **鬼泣 5** | ESC | 左下小窗 | ESC / 点击继续 |

### 2.2 我的方案(中央模态菜单)

- **位置**:屏幕中央
- **大小**:约 400×500 像素
- **背景**:70% 黑色半透明(点击空白 = 继续)
- **按钮**:4 个(继续 / 设置占位 / 退出主菜单占位 / 退出游戏)

### 2.3 交互逻辑

| 触发 | 行为 |
|------|------|
| 按 ESC(游戏中) | 暂停 + 显示菜单 + 显示鼠标 |
| 按 ESC(已暂停) | 继续游戏 + 隐藏菜单 + 捕获鼠标 |
| 点击"继续游戏" | 继续游戏 |
| 点击背景遮罩 | 继续游戏 |
| 点击"设置" | 弹出子菜单(本次占位) |
| 点击"退出到主菜单" | print("TODO: 退出到主菜单") |
| 点击"退出游戏" | `get_tree().quit()` |

---

## 3. 技术实现

### 3.1 时停

```gdscript
# 全局时停
get_tree().paused = true

# 反向
get_tree().paused = false
```

### 3.2 暂停时菜单仍能响应

```gdscript
# 节点设置
process_mode = Node.PROCESS_MODE_ALWAYS
```

### 3.3 鼠标状态切换

```gdscript
# 暂停时
Input.set_mouse_mode(Input.MOUSE_MODE_VISIBLE)

# 继续时
Input.set_mouse_mode(Input.MOUSE_MODE_CAPTURED)
```

### 3.4 背景遮罩捕获点击

```gdscript
# ColorRect 全屏,mouse_filter = MOUSE_FILTER_STOP
# 点击信号:on_background_gui_input → 继续游戏
```

---

## 4. 修改清单

| # | 文件 | 操作 |
|---|------|------|
| 1 | `scripts/managers/pause_manager.gd` | **新增** — 暂停管理器(单例) |
| 2 | `scripts/ui/pause_menu.gd` | **新增** — 暂停菜单 UI |
| 3 | `scenes/ui/pause_menu.tscn` | **新增** — 暂停菜单场景 |
| 4 | `scripts/player/player_movement.gd` | **修改** — ESC 改调 `PauseManager.toggle()` |
| 5 | `project.godot` | **修改** — 注册 PauseManager autoload |
| 6 | `scenes/home_world.tscn` | **修改** — 挂载 PauseMenu CanvasLayer |

---

## 5. 数据结构

### 5.1 PauseManager 接口

```gdscript
# scripts/managers/pause_manager.gd
class_name PauseManager
extends Node

signal pause_state_changed(is_paused: bool)

var is_paused: bool = false

func toggle_pause() -> void:
    if is_paused:
        resume()
    else:
        pause()

func pause() -> void:
    if is_paused:
        return
    is_paused = true
    get_tree().paused = true
    Input.set_mouse_mode(Input.MOUSE_MODE_VISIBLE)
    pause_state_changed.emit(true)

func resume() -> void:
    if not is_paused:
        return
    is_paused = false
    get_tree().paused = false
    Input.set_mouse_mode(Input.MOUSE_MODE_CAPTURED)
    pause_state_changed.emit(false)
```

---

## 6. 测试要点

- [ ] F5 启动 → 进入 home_world
- [ ] 按 ESC → 出现暂停菜单 + 时停
- [ ] 暂停时玩家不能移动
- [ ] 点击"继续游戏" → 继续
- [ ] 点击背景空白处 → 继续
- [ ] 再按 ESC → 切换回暂停
- [ ] 点击"退出游戏" → 关闭游戏

---

## 7. 变更日志

| 版本 | 日期 | 变更 |
|------|------|------|
| v0.1.0 | 2026-07-02 | 初版:bug 记录 + 设计方案 |