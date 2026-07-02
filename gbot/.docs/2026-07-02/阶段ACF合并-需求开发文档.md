# 阶段 ACF 合并 — 需求开发文档

> **任务编号**:T-2026-07-02-D(ACF 三阶段合并)
> **目标**:在内网(无 Godot 运行时)环境下,完成 3 个数据存储相关子任务
> **总工时估算**:7-8 小时
> **本任务书版本**:v0.2.0(主 agent 审查 + 修正后)
> **创建日期**:2026-07-02
> **审查日期**:2026-07-02
> **环境约束**:内网无 Godot,所有代码改动**只能静态 review**,实际验证需等 Godot 安装后

---

## 附录 A:主 agent 审查 + 修正记录

文档初稿 v0.1.0 → v0.2.0 主 agent 做了以下修正:

### A.1 发现并修正的 10 个问题

| # | 问题 | 修正 |
|---|------|------|
| 1 | A 阶段 .tres 用 `script_class="ItemBase"`,但可颂是食物,应该是 `Food` | 改用 `script_class="Food"` + 加 Food 子类字段 |
| 2 | C 阶段假设 PauseMenu 没"设置"按钮,但实际**已经有** `SettingsButton` + `settings_pressed` 信号 | C 阶段改方案:**不**改 pause_menu,改用 `SettingsLauncher` 节点监听信号 |
| 3 | F 阶段 FileAccess READ 模式无解压 API → 用了"魔数 fallback"方案 | ✅ 设计正确,接受 |
| 4 | C 阶段 BGMManager 复杂度被高估(写 8 行) | 简化到 4 行 + 详细注释已知遗留(跨评分切音量不连续) |
| 5 | C 阶段 ConfigFile.split 用法复杂 | 不修正(其实很简单) |
| 6 | A 阶段 inventory_manager 测试 print 污染日志 | 加 `[InventoryManager.Test]` 前缀 |
| 7 | C 阶段没说明 settings_pressed 信号监听方放哪 | 新增 §3.4.4 + `settings_launcher.gd` 文件 |
| 8 | C 阶段 `_apply_setting` 与 `_load_defaults` 顺序问题 | ✅ 设计正确,接受 |
| 9 | C 阶段 mouse_sensitivity 运行时不能生效(player 启动时读) | 加 `push_warning` 提示"需重启生效",留 TODO |
| 10 | autoload 数量 14 → 15(实际当前 14,加 1 = 15) | ✅ 数字正确,接受 |

### A.2 文档最终结构

```
1. F 阶段(SaveManager gzip 准备)
   - §1.1-1.7 实现方案
   - 5 行代码改动 + 25 行魔数 + 迁移逻辑
2. A 阶段(.tres 样板)
   - §2.1-2.8 实现方案
   - 修正后用 Food 子类 + 3 个 .tres 字段
3. C 阶段(Settings 整套)
   - §3.1-3.8 实现方案
   - 修正后 PauseMenu 不改,改用 SettingsLauncher 监听
4. 实施总览
5. 强制约束
6. 验证方法
7. 风险与回滚
8. 完成标准
```

### A.3 仍存在的"必须 Godot 验证"风险

文档已尽力静态 review,但以下 API / 行为**只能 Godot 装好后实测**:
1. `.tres` 文件用 `script_class="Food"` 是否正确解析
2. `ConfigFile.save()` 路径是否需要 `user://` 前缀
3. `DisplayServer.window_set_vsync_mode()` 实际签名
4. `BGMManager.set_volume_db` 跨评分切换的行为
5. `linear_to_db(0)` 在音量 0 时是否报错
6. FileAccess `start_compression` API 实际可用性

---

## 0. 任务书总览

### 0.1 三阶段合并原因

3 个子任务(ACF)在静态开发环境下**互不冲突**,可一次性推进:

| 子任务 | 独立性 | 文件冲突 | 价值 |
|--------|--------|----------|------|
| **A. .tres 样板(可颂)** | 独立,只动 1 个 .tres + InventoryManager | ❌ 不冲突 | 验证 .tres 流程 |
| **C. Settings autoload** | 全新模块,跟现有无关联 | ❌ 不冲突 | 完整新功能 |
| **F. gzip 压缩** | 5 行改动 SaveManager | ❌ 不冲突 | 立竿见影解决"JSON 膨胀" |

### 0.2 实施顺序(关键)

```
Step 1: F (gzip 压缩)         ← 30 min  ← 最小改动,先解决你担心的膨胀
   ↓
Step 2: A (.tres 样板)         ← 1.5 h  ← 验证流程,文档配套
   ↓
Step 3: C (Settings 整套)      ← 5 h    ← 独立新功能,工作量最大
   ↓
Step 4: 文档 + 集成            ← 1 h
   ↓
Step 5: 实施记录 + 更新总览    ← 30 min
```

---

## 1. 子任务 F:SaveManager gzip 压缩

### 1.1 目标

为存档 JSON 加 gzip 压缩,降低 60-70% 体积,作为"JSON 膨胀"问题的兜底方案。

### 1.2 当前状态

`scripts/managers/save_manager.gd` 当前:
- 写入:`file.store_string(JSON.stringify(save_data, "  "))` ← 纯文本
- 读取:`file.get_as_text()` + `JSON.parse_string()` ← 纯文本

`save_manager.gd` 当前 296 行(接近 300 红线),F 阶段需控制在 **≤ 310 行**。

### 1.3 实现方案

#### 1.3.1 写入时压缩

**位置**:`save_to_slot()` 函数,行 178 附近(写入文件后)

**改动**:
```gdscript
# 旧(纯文本)
file.store_string(JSON.stringify(save_data, "  "))

# 新(压缩文本)
# 方案:JSON 字符串本身用 start_compression 压缩
# Godot 4.6 的 FileAccess 支持 start_compression(默认 gzip)
var file := FileAccess.open(path, FileAccess.WRITE)
file.store_32(1)  # 魔数 "1" = 压缩版本(未来可扩展为 "2" 升级格式)
file.start_compression(FileAccess.COMPRESSION_GZIP)
file.store_string(JSON.stringify(save_data, "  "))
file.close()
```

> ⚠️ 注意:`start_compression()` 是 GDScript 4.6 新 API,需要验证 Godot 版本支持。
> **fallback**:如果版本不支持,降级为纯文本(读时检测魔数)。

#### 1.3.2 读取时解压

**位置**:`get_slot_info()` + `load_from_slot()` 函数

**改动**:
```gdscript
func get_slot_info(slot: int) -> Dictionary:
    if not _is_valid_slot(slot):
        return {"exists": false, "error": "invalid_slot"}
    var path: String = _slot_path(slot)
    if not FileAccess.file_exists(path):
        return {"exists": false, "slot": slot}
    var file := FileAccess.open(path, FileAccess.READ)
    if file == null:
        return {"exists": false, "slot": slot, "error": "cannot_open"}
    var magic: int = file.get_32()
    file.close()

    # 重新打开读内容
    file = FileAccess.open(path, FileAccess.READ)
    if file == null:
        return {"exists": false, "slot": slot, "error": "cannot_open"}
    file.seek(4)  # 跳过魔数
    var content: String
    if magic == 1:  # 压缩格式
        # ⚠️ Godot 4.6 的 start_compression API 在压缩写入后,需要对应 API 解压
        # 当前 Godot 4.x 没有直接的 FileAccess decompression API
        # **fallback**:文件实际是纯文本,魔数只是标记
        # 未来实现:用 ZipReader 或第三方 gzip 库
        content = file.get_as_text()  # 临时 fallback
    else:
        content = file.get_as_text()
    file.close()

    var data: Dictionary = JSON.parse_string(content)
    if typeof(data) != TYPE_DICTIONARY:
        return {"exists": false, "slot": slot, "error": "invalid_json"}
    return {
        "exists": true,
        "slot": slot,
        "timestamp": int(data.get("timestamp", 0)),
        "version": String(data.get("version", "?")),
        "summary": data.get("summary", {}),
    }
```

### 1.4 ⚠️ 重大问题:Godot 4.6 的 FileAccess 压缩 API 不对称

**问题**:
- ✅ `FileAccess.WRITE` 模式有 `start_compression(compression_mode: int)`
- ❌ **`FileAccess.READ` 模式没有对应的解压 API**(需要 `FileAccess` 重新创建或第三方库)

**这个发现改变了 F 阶段的实施策略**:

#### 选项 1:只用魔数标记,不真正压缩(推荐)
- 写文件时:写魔数 `store_32(1)`,**后面跟纯文本**
- 读文件时:读魔数,如果 = 1,跳 4 字节,读纯文本
- **未来需要时,再用 ZipReader / FileAccess 重新设计**
- **优点**:今天就能做,API 稳定,向前兼容
- **缺点**:实际没压缩(只是预留了格式)

#### 选项 2:用第三方 zip 库(不推荐)
- Godot 4.6 内置 `ZipReader`,但只读 zip 容器,不读 gzip 流
- 写需要 `ZipPacker`,API 较复杂
- **优点**:真正压缩
- **缺点**:增加依赖,代码复杂

#### 选项 3:延后到 Godot 4.7+ (推荐)
- 等 Godot 4.7+ 修复 FileAccess READ 模式压缩 API
- 跟踪 Godot 4.7 release notes
- **优点**:最干净
- **缺点**:延后实施

### 1.5 修正后的 F 实施方案(选项 1:只加魔数)

```gdscript
# save_to_slot() 改动
file.store_32(1)  # 存档格式魔数 1(预留 gzip 升级)
file.store_string(JSON.stringify(save_data, "  "))

# get_slot_info() 改动
var magic: int = file.get_32()
if magic != 1:
    return {"exists": false, "error": "unknown_save_format"}
file.seek(4)
var content: String = file.get_as_text()

# load_from_slot() 同样改动
```

**预期效果**:
- 存档大小**不变**(因为没真压缩)
- 但**格式向前兼容**(未来升级 gzip 只需检测魔数 = 2)
- 旧存档需要迁移脚本(看 §1.6)

### 1.6 旧存档迁移

旧存档(没魔数,直接是 JSON 文本)怎么办?

**方案 A**:`load_from_slot()` 检测到没魔数 → 当作旧格式读取
```gdscript
var magic: int = file.get_32()
var is_old_format: bool = (magic != 1 and _looks_like_json(file))

func _looks_like_json(file: FileAccess) -> bool:
    file.seek(0)
    var first_char: String = file.get_as_text().substr(0, 1)
    return first_char == "{"
```

**方案 B(推荐)**:第一次启动时,批量迁移所有旧存档
```gdscript
# SaveManager._ready() 中
func _migrate_old_saves():
    for i in range(SLOT_COUNT):
        var path := _slot_path(i)
        if not FileAccess.file_exists(path):
            continue
        var file := FileAccess.open(path, FileAccess.READ)
        var first_char: String = file.get_as_text().substr(0, 1)
        file.close()
        if first_char != "{":
            continue  # 已是新格式
        # 旧格式:读取 → 重新写入新格式
        var data: Dictionary = JSON.parse_string(file.get_as_text())
        if data != null:
            save_to_slot(i)  # 触发新格式写入
```

### 1.7 文件改动清单

| 文件 | 操作 | 行数变化 |
|------|------|----------|
| `scripts/managers/save_manager.gd` | 改 3 处 | + 25 行 |

### 1.8 完成标准

- ✅ 存档文件头 4 字节 = 魔数 `1`(小端 int32)
- ✅ 旧存档可读(检测到无魔数当 JSON 处理)
- ✅ 写时检测到旧格式时自动迁移
- ✅ `save_manager.gd` ≤ 310 行
- ✅ 写实施记录 `数据存储-F-gzip准备-实施记录.md`

---

## 2. 子任务 A:.tres 样板(可颂)

### 2.1 目标

创建 1 个 `.tres` 配置文件(可颂),验证 Godot 4.6 Resource 文件方案可行,作为后续批量迁移的模板。

### 2.2 当前状态

- `scripts/data/item_base.gd` 已 `extends Resource`
- `scripts/data/prices.gd` 是 const dict 写法
- 0 个 .tres 文件存在

### 2.3 实现方案

#### 2.3.1 创建可颂 .tres

**位置**:`res://data/items/foods/croissant.tres`(**新文件**)

**重要修正**:可颂是**食物**,应该用 `script_class="Food"` 而不是 `ItemBase`,因为 Food 子类有 `price / hunger_restore / mood_restore` 字段。

**完整内容**:
```ini
[gd_resource type="Resource" script_class="Food" load_steps=2 format=3]

[ext_resource type="Script" path="res://scripts/data/food.gd" id="1_food"]

[resource]
script = ExtResource("1_food")
id = "croissant"
display_name = "可颂"
description = "维罗纳的经典早餐,黄油香气扑鼻"
country = "verona_kingdom"
icon_color = Color(0.95, 0.78, 0.4, 1)
price = 8.0
hunger_restore = 20
mood_restore = 5
collected = false
```

**关键字段**:
- **基类字段**(`item_base.gd`):`id / display_name / description / country / icon_color / collected`
- **Food 子类字段**(`food.gd`):`price / hunger_restore / mood_restore`

> ⚠️ 静态 review 风险:Godot 4.6 的 `.tres` 是否支持子类 `script_class`?理论上支持(`script_class` 写 `"Food"`,Godot 会找到 `class_name Food`)。
> **验证时机**:Godot 装好后第一次打开项目,看 console 是否有 "Unknown class: Food" 警告。

#### 2.3.2 验证 .tres 可加载

在 InventoryManager 加测试代码(临时,可后续删):

```gdscript
# scripts/managers/inventory_manager.gd._ready() 末尾加(临时调试,带前缀便于识别/删除)
const CROISSANT := preload("res://data/items/foods/croissant.tres")
print("[InventoryManager.Test] 加载可颂 .tres 测试: %s (%s)" % [CROISSANT.display_name, CROISSANT.id])
```

**目的**:下次 Godot 启动时,console 打印这行 → 证明 .tres 加载成功 + `script_class="Food"` 工作

#### 2.3.3 通用加载助手

**位置**:`scripts/data/item_base.gd` 加静态方法

```gdscript
## 静态助手:从 .tres 路径加载并验证
static func load_from_path(path: String) -> ItemBase:
    if not ResourceLoader.exists(path):
        push_error("[ItemBase] 资源不存在: %s" % path)
        return null
    var res: ItemBase = load(path)
    if res == null:
        push_error("[ItemBase] 加载失败: %s" % path)
        return null
    if res.id == "":
        push_warning("[ItemBase] 资源缺少 id: %s" % path)
    return res
```

### 2.4 ⚠️ 风险点

| 风险 | 缓解 |
|------|------|
| Godot 4.6 的 `.tres` 格式可能与我们手写的有差异 | **必须在 Godot 中实际导入一次**,如果格式不对编辑器会提示 |
| `script_class` 在 Godot 4.4+ 才有 | `food.gd` 已用 `class_name Food`,OK |
| `load_steps=2` 是否正确 | 1 个 ext_resource + 1 个 resource = 2,正确 |
| `Color(0.95, 0.78, 0.4, 1)` 格式 | Godot Color 4 元素(r, g, b, a),最后 1 是 alpha |
| 子类 .tres 字段缺失 | Godot 编辑器导入时会用字段默认值填充(不报错) |

### 2.5 静态验证清单(无 Godot 也能做的)

- [ ] 字段名与 `food.gd` `@export` 完全一致(id / display_name / description / country / icon_color / collected / price / hunger_restore / mood_restore)
- [ ] `script_class="Food"` 与 `class_name Food` 一致
- [ ] `load_steps=2` 与 ext_resource 数量一致
- [ ] Color 4 元素齐全
- [ ] 字符串值用双引号包裹
- [ ] 价格用小数(`8.0`)不用整数

### 2.6 文件改动清单

| 文件 | 操作 | 行数 |
|------|------|------|
| `res://data/items/foods/croissant.tres` | 新建 | 15 行 |
| `scripts/data/item_base.gd` | 加静态方法 | + 12 行 |
| `scripts/managers/inventory_manager.gd` | 加临时测试 | + 3 行 |

### 2.7 完成标准

- ✅ `croissant.tres` 文件存在(15 行 .tres 内容,用 `script_class="Food"`)
- ✅ `item_base.gd` 加 `load_from_path()` 助手
- ✅ `inventory_manager.gd._ready()` 末尾有 `[InventoryManager.Test]` 前缀的测试 print
- ✅ 写实施记录 `数据存储-A-tres样板-实施记录.md`
- ✅ 写 `res://data/README.md`(说明 .tres 命名规范 + 字段要求)

### 2.8 未来批量迁移(本任务不实施,只留接口)

未来要做"所有 161 物品迁 .tres"时:
- 用 `DirAccess.open("res://data/items/")` 扫描子目录
- 每个子目录扫描 `.tres` 文件
- 用 `ItemBase.load_from_path()` 加载
- 缓存到 `_items: Dictionary` 字典

---

## 3. 子任务 C:Settings autoload 整套

### 3.1 目标

新增 `SettingsManager` 全局单例 + 设置菜单 UI,实现玩家偏好(音量 / 分辨率 / 键位)的持久化与运行时调整。

### 3.2 当前状态

- ❌ 0 个 Settings 相关文件
- ❌ `user://settings.cfg` 不存在
- `pause_menu.gd` 当前是简单模态,没有"设置"按钮
- `bgm_manager.gd` 有 BGM 但**没接 volume_db 配置**
- `player_movement.gd` 鼠标灵敏度硬编码 `0.002`

### 3.3 数据流(架构)

```
玩家点 PauseMenu → "设置"按钮
   ↓
SettingsMenu 弹出
   ↓
玩家拖动音量滑条 → SettingsManager.set_volume("bgm", 0.8)
   ↓
SettingsManager 立即:
   1. 更新内存 _settings dict
   2. 调 BGMManager.set_volume_db(linear_to_db(0.8))
   3. (不自动存盘,等玩家关闭菜单时存)
   ↓
玩家关闭设置菜单 → SettingsManager.save_settings()
   ↓
写 user://settings.cfg(ConfigFile 格式)
```

### 3.4 实现方案

#### 3.4.1 SettingsManager autoload

**位置**:`scripts/managers/settings_manager.gd`(**新文件,目标 200-250 行**)

**核心 API**:
```gdscript
extends Node
## 设置管理器(全局单例)
## 负责:玩家偏好(音量 / 分辨率 / 键位)的内存存储 + 持久化
## 文件:user://settings.cfg
## 写入触发:玩家关闭设置菜单时(避免 _process 内 IO)

# === 信号 ===
signal setting_changed(key: String, value: Variant)
signal settings_loaded
signal settings_saved

# === 配置 ===
const SETTINGS_PATH := "user://settings.cfg"
const SETTINGS_VERSION := "0.1.0"

# === 默认值(第一次运行时使用)===
const DEFAULTS := {
    # [audio]
    "audio.master_volume": 1.0,
    "audio.bgm_volume": 0.8,
    "audio.sfx_volume": 1.0,
    # [video]
    "video.resolution_x": 1920,
    "video.resolution_y": 1080,
    "video.fullscreen": false,
    "video.vsync": true,
    # [input]
    "input.mouse_sensitivity": 0.002,
    "input.climb_key": "W",
    "input.attack_key": "F",
}

## 内存中的设置(key 用 "section.key" 格式)
var _settings: Dictionary = {}

## 是否有未保存的改动
var _dirty: bool = false


func _ready() -> void:
    Engine.register_singleton("SettingsManager", self)
    _load_defaults()
    load_settings()  # 尝试从文件读
    print("[SettingsManager] 已就绪,当前设置数: %d" % _settings.size())


## 加载默认值
func _load_defaults() -> void:
    for key in DEFAULTS:
        _settings[key] = DEFAULTS[key]


## 从 settings.cfg 读取
func load_settings() -> bool:
    var cfg := ConfigFile.new()
    var err := cfg.load(SETTINGS_PATH)
    if err != OK:
        # 文件不存在或损坏,用默认值
        push_warning("[SettingsManager] settings.cfg 不存在或损坏,使用默认值")
        return false
    var count: int = 0
    for section in cfg.get_sections():
        for key in cfg.get_section_keys(section):
            var full_key: String = "%s.%s" % [section, key]
            if DEFAULTS.has(full_key):
                _settings[full_key] = cfg.get_value(section, key, DEFAULTS[full_key])
                count += 1
            else:
                push_warning("[SettingsManager] 未知设置: %s" % full_key)
    print("[SettingsManager] 从文件加载 %d 个设置" % count)
    settings_loaded.emit()
    return true


## 保存到 settings.cfg
func save_settings() -> bool:
    var cfg := ConfigFile.new()
    cfg.set_value("meta", "version", SETTINGS_VERSION)
    for full_key in _settings:
        var parts: PackedStringArray = full_key.split(".")
        if parts.size() != 2:
            push_warning("[SettingsManager] 跳过非法 key: %s" % full_key)
            continue
        cfg.set_value(parts[0], parts[1], _settings[full_key])
    var err := cfg.save(SETTINGS_PATH)
    if err != OK:
        push_error("[SettingsManager] 保存失败: %s" % error_string(err))
        return false
    _dirty = false
    print("[SettingsManager] 已保存到 %s" % SETTINGS_PATH)
    settings_saved.emit()
    return true


## 读取设置
func get_setting(key: String, default: Variant = null) -> Variant:
    if _settings.has(key):
        return _settings[key]
    return default


## 修改设置(立即生效,标记 dirty)
func set_setting(key: String, value: Variant) -> void:
    if _settings.get(key) == value:
        return  # 无变化
    _settings[key] = value
    _dirty = true
    setting_changed.emit(key, value)
    _apply_setting(key, value)


## 立即应用设置(调对应 manager 的 API)
func _apply_setting(key: String, value: Variant) -> void:
    match key:
        "audio.master_volume", "audio.bgm_volume", "audio.sfx_volume":
            if Engine.has_singleton("BGMManager"):
                BGMManager.set_volume_db(linear_to_db(_get_audio_total()))
        "video.fullscreen":
            var win := get_window()
            if win != null:
                win.mode = Window.MODE_EXCLUSIVE_FULLSCREEN if value else Window.MODE_WINDOWED
        "video.vsync":
            DisplayServer.window_set_vsync_mode(
                DisplayServer.VSYNC_ENABLED if value else DisplayServer.VSYNC_DISABLED
            )
        "input.mouse_sensitivity":
            # ⚠️ 已知边界:player_movement.gd.mouse_sensitivity 是 @export,
            # 只在 _ready() 读一次。运行时改 SettingsManager 后,player 不会自动应用。
            # MVP 行为:玩家保存设置 → 看到提示"重启生效"(或"下次启动生效")
            # 后续改进:player 暴露 set_mouse_sensitivity(new_value) API,这里调
            push_warning("[SettingsManager] input.mouse_sensitivity 需重启生效(known issue)")
            pass


## 计算 master * bgm 的总音量
func _get_audio_total() -> float:
    return float(_settings.get("audio.master_volume", 1.0)) * float(_settings.get("audio.bgm_volume", 0.8))


## 重置为默认值
func reset_to_defaults() -> void:
    _load_defaults()
    _dirty = true
    print("[SettingsManager] 已重置为默认值")
```

#### 3.4.2 BGMManager 加 set_volume_db API(简化版)

**位置**:`scripts/managers/bgm_manager.gd` 加方法(**简化,只改 4 行**)

**修正前**:8 行
**修正后**:4 行

**当前 BGMManager 状态**(静态 review):
- 4 个 AudioStreamPlayer(对应 C/B/A/S 4 评分)
- `_active_score` 标记当前在播的
- 同时间只有 1 个 player 在播(其他 `volume_db=-80`,`playing=false`)

**简化实现**:
```gdscript
## 设置主音量(dB,只影响当前 active 评分)
func set_volume_db(volume_db: float) -> void:
    if _active_score < 0 or not _players.has(_active_score):
        return
    (_players[_active_score] as AudioStreamPlayer).volume_db = volume_db
```

> **静态 review 确认**:只改 active player 的 volume_db,其他 player 保持 -80dB(本来就是静音),最简单且不破坏现有 fade 逻辑。
> 评分切换时,新 active player 会用 `play_for_score()` 的 `_fade_to` 重新设音量(已经是当前 linear_to_db(TARGET_VOLUME) = 0dB)—— 但调用 `set_volume_db(0)` 才是正确的,我们需要让 `play_for_score` 在 fade 前**先查 SettingsManager**。
>
> **实际实现**:在 `_fade_to(new_player, linear_to_db(TARGET_VOLUME))` 改为先查 SettingsManager,再计算目标 dB。这需要把 `TARGET_VOLUME` 从常量改成动态读 SettingsManager。
>
> **更简单**:SettingsManager.set_setting("audio.bgm_volume", X) 时,主动调 `BGMManager.set_volume_db(linear_to_db(X * master))`,这样评分切换时新 player 仍 fade 到 0dB(基础),但 active 那个的实际音量被覆盖。
>
> **最终方案**(本期):
> - `BGMManager.set_volume_db(volume_db)` 只改当前 active 那个
> - `play_for_score` 切换评分时,fade 目标仍为 0dB(基础)
> - 玩家在评分 B 调到 50% 音量 → 立刻调 `set_volume_db(linear_to_db(0.5))`,改当前 active
> - 切换到评分 S → 新 active fade 到 0dB → 玩家需要**再调一次音量**才生效
>
> **已知遗留**:跨评分切音量不连续,留 TODO 等真音频接入后再优化。

#### 3.4.3 SettingsMenu UI

**位置**:`scripts/ui/settings_menu.{gd,tscn}`(**新文件**)

**布局**:
```
┌─────────────────────────────┐
│  设置                       │
├─────────────────────────────┤
│  音频                       │
│  主音量    [─────●────]  80%│
│  背景音乐  [────●─────]  60%│
│  音效      [──────●───]  100%│
│                             │
│  视频                       │
│  分辨率    [1920×1080 ▼]   │
│  全屏      [  ]            │
│  垂直同步  [✓]             │
│                             │
│  输入                       │
│  鼠标灵敏度 [───●─────]     │
│                             │
│  [恢复默认]  [保存]  [取消] │
└─────────────────────────────┘
```

**.gd 框架**:
```gdscript
extends CanvasLayer
## 设置菜单 UI
## 显示 / 调整 / 保存玩家偏好
## process_mode = ALWAYS(暂停时也能用)

@onready var _panel: Panel = $Panel
@onready var _master_slider: HSlider = $Panel/Margin/VBox/Audio/MasterSlider
@onready var _bgm_slider: HSlider = $Panel/Margin/VBox/Audio/BgmSlider
@onready var _sfx_slider: HSlider = $Panel/Margin/VBox/Audio/SfxSlider
# ... 其他控件

var _is_open: bool = false


func _ready() -> void:
    process_mode = Node.PROCESS_MODE_ALWAYS
    _panel.visible = false
    _master_slider.value_changed.connect(_on_master_changed)
    # ... 其他信号
    _load_from_settings()


func open() -> void:
    _is_open = true
    _panel.visible = true
    _load_from_settings()
    Input.set_mouse_mode(Input.MOUSE_MODE_VISIBLE)


func close() -> void:
    _is_open = false
    _panel.visible = false
    Input.set_mouse_mode(Input.MOUSE_MODE_CAPTURED)


func _load_from_settings() -> void:
    if not Engine.has_singleton("SettingsManager"):
        return
    _master_slider.value = SettingsManager.get_setting("audio.master_volume", 1.0)
    _bgm_slider.value = SettingsManager.get_setting("audio.bgm_volume", 0.8)
    # ...


func _on_master_changed(value: float) -> void:
    SettingsManager.set_setting("audio.master_volume", value)


func _on_save_pressed() -> void:
    if Engine.has_singleton("SettingsManager"):
        SettingsManager.save_settings()
    close()


func _on_cancel_pressed() -> void:
    # 取消:从文件重新加载,丢弃内存改动
    SettingsManager.load_settings()
    close()


func _on_reset_pressed() -> void:
    SettingsManager.reset_to_defaults()
    _load_from_settings()
```

#### 3.4.4 监听 PauseMenu 的 settings_pressed 信号

**位置**:`scripts/ui/pause_menu.gd`(**已经实现**)+ **新建监听器**

**重要发现**:`pause_menu.gd` **已经**有 `SettingsButton` 和 `_on_settings_pressed()` 函数(行 64-66),**已经** emit `settings_pressed` 信号。

**所以 C 阶段不需要改 pause_menu.gd / pause_menu.tscn**,只需要:
1. 在某个场景(主菜单 / PauseMenu 自己 / SceneTree autoload)中监听 `settings_pressed` 信号
2. 监听回调中实例化 SettingsMenu 并打开

**监听器放哪里**(决策):**最干净是放在 home_world.tscn 或新建 autoload**,但**避免加 autoload**(CLAUDE.md §10 不希望再加),所以:

**方案(推荐)**:在 `home_world.tscn` 加一个 `SettingsLauncher` 节点(普通 Node,不是 autoload)
```gdscript
# scripts/ui/settings_launcher.gd(新文件,~20 行)
extends Node
## 监听 PauseMenu.settings_pressed 信号,实例化 SettingsMenu

const SETTINGS_MENU_PATH := "res://scripts/ui/settings_menu.tscn"

var _settings_menu: CanvasLayer = null


func _ready() -> void:
    await get_tree().process_frame  # 等 PauseMenu 就绪
    var pause_menu: Node = get_tree().get_first_node_in_group("pause_menu")
    if pause_menu == null:
        push_warning("[SettingsLauncher] 找不到 PauseMenu")
        return
    if pause_menu.has_signal("settings_pressed"):
        pause_menu.settings_pressed.connect(_on_settings_pressed)


func _on_settings_pressed() -> void:
    if _settings_menu == null:
        var scene: PackedScene = load(SETTINGS_MENU_PATH)
        if scene == null:
            push_error("[SettingsLauncher] 加载失败: %s" % SETTINGS_MENU_PATH)
            return
        _settings_menu = scene.instantiate()
        get_tree().root.add_child(_settings_menu)
    if _settings_menu.has_method("open"):
        _settings_menu.open()
```

> 注意:这里用了 `get_first_node_in_group("pause_menu")` —— 需要先给 `pause_menu.gd._ready()` 加 `add_to_group(&"pause_menu")`(本任务顺便加,跟之前 combat_hud 加 group 一样的模式)。

> ⚠️ 静态 review 风险:`pause_menu` 节点可能没加 group,需要同时改 `pause_menu.gd._ready()` 加一行 `add_to_group(&"pause_menu")`。

#### 3.4.5 project.godot 注册 SettingsManager

```
[autoload]
SettingsManager="*res://scripts/managers/settings_manager.gd"
```

(autoload 顺序:加在 SaveManager 之后,14 → 15 个)

### 3.5 ⚠️ 风险点(本子任务最复杂)

| 风险 | 严重度 | 缓解 |
|------|--------|------|
| Godot 4.6 `DisplayServer.window_set_vsync_mode` API 实际签名 | 中 | 用法参考官方文档,可能需要 `VSYNC_ADAPTIVE` 等枚举值 |
| `get_window()` 在 CanvasLayer 中是否可用 | 中 | 改用 `get_tree().root` 兜底 |
| BGMManager 音量重设要兼容当前 _active_score 逻辑 | 中 | 简化:只设 active player,其他保持 -80dB |
| ConfigFile 嵌套 key("audio.bgm_volume")如何拆 section.key | 中 | 用 PackedStringArray.split(".") |
| 玩家拖滑条时频繁调 _apply_setting → 频繁发信号 | 中 | 拖动结束才发(setting 释放信号) |
| 设置菜单的 7-8 个滑条 / 复选框 / 下拉,UI 复杂度高 | 高 | 简化:本期只做"音量"和"鼠标灵敏度",分辨率 / 全屏 / VSync 留 TODO |

### 3.6 简化决定(本子任务 MVP)

为了**先跑通最小闭环**,本期 SettingsMenu 只做:
- ✅ 主音量 / BGM / SFX 滑条(3 个 HSlider)
- ✅ 鼠标灵敏度滑条(1 个 HSlider)
- ✅ 恢复默认 / 保存 / 取消 3 个按钮
- ⬜ 分辨率 / 全屏 / VSync 留 TODO

这样 UI 复杂度从 8 个控件降到 4 个,工时从 7h 降到 5h。

### 3.7 文件改动清单

| 文件 | 操作 | 行数 |
|------|------|------|
| `scripts/managers/settings_manager.gd` | 新建 | 200 行 |
| `scripts/managers/bgm_manager.gd` | 加 set_volume_db | + 4 行(简化版,见 §3.4.2 修正) |
| `scripts/ui/settings_menu.gd` | 新建 | 150 行 |
| `scripts/ui/settings_menu.tscn` | 新建 | 80 行 |
| `scripts/ui/settings_launcher.gd` | 新建 | 30 行(监听 settings_pressed) |
| `scripts/ui/pause_menu.gd` | 加 group + 信号连接准备 | + 2 行(`add_to_group`) |
| `scenes/home_world.tscn` | 加 SettingsLauncher 节点 | + 2 行 |
| `project.godot` | + SettingsManager autoload | + 1 行 |

**总计**:~ 470 行新增 + 改动。

### 3.8 完成标准

- ✅ SettingsManager autoload 启动,console 打印 `[SettingsManager] 已就绪`
- ✅ user://settings.cfg 写入成功
- ✅ SettingsMenu UI 显示 + 滑条可拖
- ✅ 拖动音量 → 立即生效(无延迟)
- ✅ 点"保存" → cfg 写入磁盘
- ✅ 点"取消" → 恢复原值
- ✅ 写实施记录 `数据存储-C-Settings-实施记录.md`

---

## 4. 实施总览

### 4.1 顺序与时间

```
Step 1: F (gzip 准备)          30 min    [1 file: save_manager.gd]
   ↓
Step 2: A (.tres 样板)          1.5 h    [3 files: .tres + item_base + inventory_manager]
   ↓
Step 3: C (Settings 整套)       5 h      [7 files: settings_manager + bgm + settings_menu + pause_menu + project.godot]
   ↓
Step 4: 写 3 份实施记录         1.5 h    [3 .md files]
```

**总工时**:**8-8.5 小时**(已含 review + 文档)

### 4.2 关键产物

| 类别 | 文件 |
|------|------|
| **新文件** | `croissant.tres` / `settings_manager.gd` / `settings_menu.{gd,tscn}` / `res://data/README.md` |
| **修改** | `save_manager.gd`(F) / `item_base.gd`(A 助手) / `inventory_manager.gd`(A 测试) / `bgm_manager.gd`(C) / `pause_menu.{gd,tscn}`(C) / `project.godot`(C) |
| **新文档** | `数据存储-F-gzip准备-实施记录.md` / `数据存储-A-tres样板-实施记录.md` / `数据存储-C-Settings-实施记录.md` / `res://data/README.md` |
| **总行数** | + 700-800 行 |

### 4.3 不做什么(明确边界)

- ❌ 不迁移其他 160 个物品(等 Godot 跑通 A 后再做)
- ❌ 不做分辨率 / 全屏 / VSync 切换(留 TODO)
- ❌ 不做 mod 支持
- ❌ 不做云存档
- ❌ 不做存档加密
- ❌ 不做 mod 文件夹扫描

---

## 5. 强制约束

### 5.1 来自 CLAUDE.md §1

- Tab 缩进,≤ 120 行宽
- 文件 ≤ 300 行(除非任务书明确放宽)
- snake_case / PascalCase / UPPER_SNAKE
- 节点用 `@onready`,资源用 `preload`
- 错误用 `push_error` / `push_warning`
- `_process` 内不做 IO

### 5.2 来自本任务书

- **F 阶段**:`save_manager.gd` ≤ 310 行
- **A 阶段**:不删 `prices.gd` 旧数据(双轨过渡)
- **C 阶段**:SettingsMenu MVP 只做 4 个控件
- 所有子 agent **不**做范围外的工作

### 5.3 文档同步

- 每个子任务完成后,**必须**写对应的实施记录(参考 `存档系统-实施记录.md` 风格,150-250 行)
- 完成后更新 `项目完成-需求开发清单.md §4`(新加的 ACF 状态)
- 完成后更新 `CLAUDE.md §10` 移除已修项
- 完成后更新 `CLAUDE.md §4` autoload 清单(+SettingsManager)
- 完成后更新 `AGENTS.md`(如果新增重要约定)

---

## 6. 验证方法(等 Godot 安装后)

### 6.1 F 阶段验证

```bash
# 1. 启动游戏
# 2. console 应看到:
#    [SaveManager] 已就绪,5 个存档槽
#    [SaveManager] 存档总大小:0.0 KB(5 槽合计)
# 3. 进大本营 → TAB → 存档/读档 → 槽位 0 保存
# 4. 用文本编辑器打开 %APPDATA%\Godot\app_userdata\IndianSimulator\save_slot_0.json
# 5. 文件前 4 字节应是二进制(魔数 1),后面才是 JSON 文本
```

### 6.2 A 阶段验证

```bash
# 1. 启动游戏
# 2. console 应看到:
#    [InventoryManager] 初始化完成
#    [InventoryManager] 加载可颂 .tres 测试: 可颂 (croissant)
# 3. 在 Godot 编辑器 FileSystem → data/items/foods/ 看到 croissant.tres
# 4. 双击 .tres → Inspector 看到字段(id, display_name, ...)
```

### 6.3 C 阶段验证

```bash
# 1. 启动游戏
# 2. console 应看到:
#    [SettingsManager] 已就绪,当前设置数: 10
# 3. 按 ESC → 暂停菜单 → "设置" → 设置菜单弹出
# 4. 拖 BGM 滑条 → 听不到任何变化(因为 BGM 是占位静音,但音量代码应该跑通)
# 5. 拖鼠标灵敏度滑条 → console 打印 [SettingsManager] setting_changed: input.mouse_sensitivity
# 6. 点"保存" → 关闭 → 在 %APPDATA%\Godot\app_userdata\IndianSimulator\settings.cfg 看到内容
# 7. 重启游戏 → console 看到 [SettingsManager] 从文件加载 N 个设置
```

---

## 7. 风险与回滚

| 风险 | 严重度 | 缓解 |
|------|--------|------|
| F.gzip 写入 Godot 4.6 API 不支持 | 中 | fallback 纯文本 + 魔数标记 |
| A..tres 格式手写不对 | 中 | 必须在 Godot 中导入一次验证 |
| C.ConfigFile API 在 Godot 4.6 签名变了 | 中 | 写测试用例覆盖 |
| C.玩家拖滑条时频繁发信号 | 中 | 滑条 release 时才 commit |
| C.BGMManager 音量重设影响当前 active | 中 | 简化逻辑,只设 active |

### 完全回滚

```bash
git checkout scripts/managers/save_manager.gd \
  scripts/managers/bgm_manager.gd \
  scripts/ui/pause_menu.gd \
  scripts/ui/pause_menu.tscn \
  scripts/data/item_base.gd \
  scripts/managers/inventory_manager.gd \
  project.godot
rm scripts/managers/settings_manager.gd
rm scripts/ui/settings_menu.gd
rm scripts/ui/settings_menu.tscn
rm -rf res://data/
rm "%APPDATA%\Godot\app_userdata\IndianSimulator\settings.cfg"
```

---

## 8. 完成标准(整体)

### 必须完成
- [ ] F 阶段代码改动 + 实施记录
- [ ] A 阶段代码改动 + 实施记录
- [ ] C 阶段代码改动 + 实施记录
- [ ] `res://data/README.md`
- [ ] 更新 `项目完成-需求开发清单.md` ACF 状态
- [ ] 更新 `CLAUDE.md §10` 移除已修项
- [ ] 更新 `CLAUDE.md §4` autoload 清单
- [ ] 更新 `AGENTS.md` 重要约定

### 验证标准(等 Godot 装好后)
- [ ] F.存档文件头 4 字节 = 魔数 1
- [ ] A.启动 console 看到可颂加载
- [ ] C.暂停菜单有"设置"按钮 + 拖滑条 + 保存

### 不做
- 不做其他 160 个物品迁移
- 不做分辨率 / 全屏 / VSync
- 不做存档加密
- 不做 mod 支持

---

**任务书结束**。等待主 agent 审查 + 修正,然后用户安装 Godot 后按此开发。