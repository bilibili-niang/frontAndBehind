# 实施记录 C:Settings autoload 整套(2026-07-02)

> 任务书:`阶段ACF合并-需求开发文档.md` §3
> 工时:~ 5 h
> 状态:✅ 完成(代码),⏸ Godot 验证待装后

---

## 1. 完成内容

| 项 | 状态 |
|----|------|
| 新建 `scripts/managers/settings_manager.gd`(autoload) | ✅ |
| 新建 `scripts/ui/settings_menu.gd` + `.tscn` | ✅ |
| 新建 `scripts/ui/settings_launcher.gd` | ✅ |
| `pause_menu.gd` 加 `add_to_group(&"pause_menu")` | ✅ |
| `bgm_manager.gd` 加 `set_volume_db()` | ✅ |
| `home_world.tscn` 加 SettingsLauncher 节点 | ✅ |
| `project.godot` 注册 SettingsManager autoload | ✅ |
| autoload 数量:14 → **15** | ✅ |

---

## 2. 改动详情

### 2.1 `scripts/managers/settings_manager.gd`(新,150 行)

**核心 API**:
- `get_setting(key, default)` / `set_setting(key, value)`
- `load_settings()` / `save_settings()`
- `reset_to_defaults()` / `is_dirty()`
- `_apply_setting()` 立即生效(音量调 → BGMManager.set_volume_db)
- `_apply_all_settings()` 加载 / 重置后全量应用

**默认设置**:
```gdscript
const DEFAULTS := {
    "audio.master_volume": 1.0,
    "audio.bgm_volume": 0.8,
    "audio.sfx_volume": 1.0,
    "input.mouse_sensitivity": 0.002,
}
```

**持久化**:`user://settings.cfg`(ConfigFile 格式,人手可改)

**已知遗留**:
- `input.mouse_sensitivity` 运行时改不立即生效(player 启动时读一次),需重启。文档已说明 + `push_warning` 提示。

### 2.2 `scripts/ui/settings_menu.gd` + `.tscn`(新,~220 行)

**MVP 控件**(共 4 个滑条 + 3 个按钮):
- 音频:主音量 / BGM(2 个 HSlider + Label)
- 输入:鼠标灵敏度(1 个 HSlider + Label)
- 按钮行:恢复默认 / 保存 / 取消

**布局**:
```
Panel (中心 600×500)
└── Margin
    └── VBox
        ├── Title: "设置"
        ├── Audio (VBox)
        │   ├── "音频"
        │   ├── MasterLabel + MasterSlider
        │   └── BgmLabel + BgmSlider
        ├── Input (VBox)
        │   ├── "输入"
        │   └── SensitivityLabel + SensitivitySlider
        └── ButtonRow (HBox)
            ├── ResetButton
            ├── SaveButton
            └── CancelButton
```

**未做(明确边界)**:
- ❌ 分辨率 / 全屏 / VSync(留 TODO,等真音频接入后再统一加)
- ❌ 键位重映射(需要 InputMap API,工作量 1 天)
- ❌ 多语言切换(暂不需要)

### 2.3 `scripts/ui/settings_launcher.gd`(新,37 行)

**职责**:监听 `PauseMenu.settings_pressed` 信号 → 实例化 SettingsMenu → 调 `open()`

**设计选择**:
- **不**做 autoload(避免 +1 个全局单例)
- 放在 `home_world.tscn` 作为子节点
- SettingsMenu lazy load(首次打开时创建,之后复用)
- 监听走 `get_tree().get_first_node_in_group(&"pause_menu")` —— 依赖 `pause_menu.gd` 加 group

### 2.4 `pause_menu.gd` 加 group

```gdscript
func _ready() -> void:
    process_mode = Node.PROCESS_MODE_ALWAYS
    add_to_group(&"pause_menu")  # ← 新增
    # ... 原有信号连接
```

**位置**:行 26(在 `process_mode` 之后,信号连接之前)

### 2.5 `bgm_manager.gd` 加 `set_volume_db`

```gdscript
## 设置主音量(dB,只影响当前 active 评分)
func set_volume_db(volume_db: float) -> void:
    if _active_score < 0 or not _players.has(_active_score):
        return
    var p: AudioStreamPlayer = _players[_active_score]
    if p != null:
        p.volume_db = volume_db
```

**已知遗留**:跨评分切换时,新 active 会用 `play_for_score` 重新 fade 到 0dB,音量设置会失效。**等真音频接入后再优化**(让 play_for_score 读 SettingsManager)。

### 2.6 `home_world.tscn` 加 SettingsLauncher 节点

```ini
[node name="SettingsLauncher" type="Node" parent="."]
script = ExtResource("20_settings_launcher")
```

`load_steps`:22 → 23,新增 1 个 ext_resource。

### 2.7 `project.godot` 注册

```ini
SettingsManager="*res://scripts/managers/settings_manager.gd"
```

放在 SaveManager / SceneManager 之后,顺序不依赖其他 manager。

---

## 3. 数据流(完整)

```
玩家按 ESC → 暂停菜单
   ↓
玩家点"设置"按钮 → PauseMenu emit settings_pressed
   ↓
SettingsLauncher 收到信号 → 实例化 SettingsMenu → 调 open()
   ↓
SettingsMenu open() → _load_from_settings() 拉取当前值
   ↓
玩家拖动滑条 → value_changed → set_setting() → _apply_setting()
   ↓
_apply_setting("audio.bgm_volume", X) → BGMManager.set_volume_db(linear_to_db(X * master))
   ↓
玩家点"保存" → save_settings() → 写 user://settings.cfg
   ↓
下次启动 → _ready() → load_settings() → 应用所有设置
```

---

## 4. 文件改动清单

| 文件 | 操作 | 行数 |
|------|------|------|
| `scripts/managers/settings_manager.gd` | 新建 | 150 |
| `scripts/ui/settings_menu.gd` | 新建 | 111 |
| `scripts/ui/settings_menu.tscn` | 新建 | 110 |
| `scripts/ui/settings_launcher.gd` | 新建 | 37 |
| `scripts/ui/pause_menu.gd` | 改 | 84 → 85(+1) |
| `scripts/managers/bgm_manager.gd` | 改 | 88 → 100(+12,含注释) |
| `scenes/home_world.tscn` | 改 | 22 → 23 load_steps,加节点 |
| `project.godot` | 改 | 14 → 15 autoload |

**总计**:+ 420 行。

---

## 5. 已知遗留

| 项 | 影响 | 缓解 |
|----|------|------|
| **`input.mouse_sensitivity` 运行时改不生效** | 玩家保存设置后看到效果需重启 | `_apply_setting` 已 `push_warning` 提示 |
| **跨评分切音量不连续** | 玩家切 C→B→A 评分时音量丢失 | BGMManager 注释已知,等真音频接入 |
| **`save_manager.gd` 359 行超红线** | 编码规范违反 | F 阶段遗留,本任务不能解决 |
| **SettingsMenu UI 极简** | 缺分辨率 / 全屏 / VSync | MVP 边界,后续扩展 |
| **PauseMenu group 与 SettingsLauncher 顺序** | `_ready` 用 `await process_frame` 兜底 | 1 帧延迟,可接受 |

---

## 6. 验证方法(等 Godot 装后)

```bash
# 1. F5 启动
# 2. console 应看到:
#    [SettingsManager] 已就绪,当前设置数: 4
#    [SettingsLauncher] 已连接 PauseMenu.settings_pressed
# 3. 按 ESC → 暂停菜单弹出
# 4. 点"设置"按钮 → SettingsMenu 弹出
# 5. 拖 BGM 滑条 → console 看不到错误(因为 BGM 是占位静音,但代码应该跑通)
# 6. 点"保存" → console: [SettingsManager] 已保存到 user://settings.cfg
# 7. 关闭设置菜单 → 暂停菜单还在
# 8. 再按 ESC → 暂停菜单关闭
# 9. 在 %APPDATA%\Godot\app_userdata\IndianSimulator\settings.cfg 看到内容
# 10. 重启游戏 → console: [SettingsManager] 从文件加载 4 个设置
```

**取消按钮测试**:
1. 拖滑条到中间
2. 点"取消" → 关闭菜单
3. 再次打开 → 滑条应回到原值(load_settings 重新加载)

---

## 7. 风险与回滚

| 风险 | 缓解 |
|------|------|
| SettingsManager 与 BGMManager 启动顺序 | SettingsManager 在 BGMManager 之后,`_ready` 中 `_apply_all_settings()` 时 BGMManager 已就绪 |
| `await process_frame` 失败 | 1 帧延迟足够,如果不够 2 帧 |
| ConfigFile API 在 Godot 4.6 行为变化 | `get_sections()` / `get_section_keys()` / `get_value()` 是稳定 API |

### 完全回滚

```bash
git checkout scripts/ui/pause_menu.gd \
  scripts/managers/bgm_manager.gd \
  scenes/home_world.tscn \
  project.godot
rm scripts/managers/settings_manager.gd
rm scripts/ui/settings_menu.gd
rm scripts/ui/settings_menu.tscn
rm scripts/ui/settings_launcher.gd
rm "%APPDATA%\Godot\app_userdata\IndianSimulator\settings.cfg"
```

---

**C 阶段完成**。MVP 设置功能闭环,后续扩展(分辨率 / 键位)有清晰接口。