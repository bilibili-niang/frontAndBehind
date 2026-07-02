# AGENTS.md

工作区:`Z:\gbot` —— Godot 4.6 单人独立 3D 游戏项目(`IndianSimulator`,中文名"印度人模拟器")。
开发者从 Web 前端转型,无游戏开发经验,GDScript 风格对 TS 友好。

> 更详细的开发流程 / 玩法定义见 **`CLAUDE.md`**(项目级指南)和 **`.claude/skills/`**(工程化 / 文档驱动 / 多视角架构 / GDD 模板)。
> 本文件只记未来 ZCode agent 一上手就必须知道的事,目标是 1 分钟内读完。

## 1. 必读顺序

进入本仓库先按顺序读这 4 处,再开始改代码:

1. **`CLAUDE.md`** —— 缩进 / 文件长度 / 错误处理 / 性能红线 / 禁止行为的完整规范。
2. **`.docs/<最近日期>/`** —— 当前进行中的设计文档(目录按 `YYYY-MM-DD/` 或 `MM-DD/` 组织)。
3. **`.docs/1.md`** —— 项目协作流程:**接口先行** + **联调上报**(对方阻塞超过 1 天必须上报,前端转去做不受阻的工作)。
4. **`.claude/skills/`** —— 工程化规范细节(尤其 `godot-engineering/` 与 `doc-driven-development/`)。

改代码前看 `.docs/`,改代码后**必须**在 `.docs/<当日>/<主题>.md` 追加变更说明。

## 2. 技术栈(单一,不要扩展)

- 引擎: **Godot 4.6**(project.godot `config_version=5`)
- 脚本: **GDScript**(类 Python,Tab 缩进,**严禁混用空格**)
- 物理: Godot 内置(暂未启用 Jolt)
- 3D: **仅用内置 Mesh** + `StandardMaterial3D`,**无外部资产**(策划阶段)
- UI: Godot 内置 Control + Theme,**不引入 React/Vue 之类**
- 包管理: **无**(直接 Godot Asset Library;无 `package.json` / `Cargo.toml` / `requirements.txt`)
- 版本控制: Git,主分支 `main`;**禁止自动 git commit**(全局规则)

## 3. 运行 / 检查命令(全部走 Godot CLI)

```bash
# 启动编辑器(主要开发方式)
godot --editor
# 或双击 project.godot

# 命令行运行 / 冒烟
godot --path .                            # 跑主场景 res://scenes/home_world.tscn
godot --headless --path .                 # 无窗口(适合 CI / 自动化)
godot --quit-after 5 --path .             # 5 秒退出(冒烟测试)

# 静态检查单个脚本(改完脚本必跑)
godot --check-only --script scripts/<相对路径>.gd

# 导出桌面端:编辑器内 Project → Export...(无现成预设,先加 Preset)
```

项目**无 npm / build / lint 工具链** —— 不要去找 `package.json` 或尝试装 ESLint 之类。

## 4. 目录结构(强制)

```
Z:\gbot\
├── project.godot                       # 引擎配置:主场景 = scenes/home_world.tscn
├── icon.svg / icon.svg.import
├── scenes/
│   ├── home_world.tscn                 # 当前主场景(故乡野外,run/main_scene 指向这里)
│   ├── home_base.tscn                  # 故居(家)内部,通过 SceneManager 进入
│   ├── world/                          # 未来其他地图
│   ├── ui/                             # UI 子场景(.tscn 都在这)
│   └── main.tscn                       # 早期示例场景,基本废弃,不要加东西
├── scripts/
│   ├── player/                         # 玩家逻辑(player_movement.gd + home_base_player.gd)
│   ├── world/                          # 地形 / 水体 / 装饰 / 敌人 / NPC
│   ├── managers/                       # 全局单例(见 §6 Autoload)
│   ├── ui/                             # UI 控件脚本(注意 scenes/ui/ 存的是 .tscn)
│   └── data/                           # 静态数据:角色 / 物品 / 价格表 / 对话 / 任务 / NPC
└── .docs/                              # 设计文档,按 YYYY-MM-DD/ 子目录组织
```

**没有 `utils/` 目录**(虽然 CLAUDE.md 文档里写过,实际未建立)—— 工具函数直接放对应模块。
**注意 `scripts/ui/` 与 `scenes/ui/`**——前者是每个 UI 的逻辑脚本,后者是 `.tscn` 子场景,文件**名一一对应**(如 `scripts/ui/shop_menu.gd` 挂在 `scenes/ui/shop_menu.tscn` 或被它引用)。

## 5. 编码硬规范(摘自 CLAUDE.md,关键摘要)

| 项 | 规则 |
|----|------|
| 缩进 | **Tab**(GDScript 必须) |
| 行宽 | ≤ 120 字符 |
| 文件长度 | ≤ 300 行(超出必须拆分) |
| 函数长度 | ≤ 50 行(超出必须拆分) |
| 类名 | PascalCase(`EnemyBase`) |
| 函数 / 变量 | snake_case(`get_height_at`) |
| 常量 | UPPER_SNAKE(`MAX_STAMINA`) |
| 私有函数 | 下划线前缀(`_setup_noise`) |
| 布尔 | is_ / can_ / has_ 开头(`is_climbing`) |

**错误处理强制**:节点用 `get_node_or_null()` + null 检查;Dictionary 用 `.get(key, default)`;`load()` 后必 null 检查;关键操作 `assert(条件, 错误信息)`;错误日志用 **`push_error()` 不要用 `print()`**。

**性能红线**:单帧 < 16ms(60 FPS) / 顶点 < 100K / DrawCall < 200 / 物理对象 < 100 / 内存 < 500 MB。

**禁止行为**:
- ❌ `_process` / `_physics_process` 内做 IO / 重计算 / 字符串拼接
- ❌ 用 `load()` 加载静态资源(用 `preload`)
- ❌ 用 `get_node()` 引用节点(用 `@onready`)
- ❌ 静默吞错
- ❌ 自动 git commit

## 6. Autoload 单例(在 project.godot `[autoload]` 段注册)

全部通过 `Engine.has_singleton(...)` 防御性访问,避免脚本脱离主场景时报错:

| 单例 | 文件 | 职责 |
|------|------|------|
| `PauseManager` | `scripts/managers/pause_manager.gd` | ESC 触发暂停(原神风格) |
| `CurrencyManager` | `scripts/managers/currency_manager.gd` | 货币(¥) |
| `InventoryManager` | `scripts/managers/inventory_manager.gd` | 背包 |
| `CombatManager` | `scripts/managers/combat_manager.gd` | 双模式战斗(C/B/A/S 评分) |
| `CombatRewardsListener` | `scripts/managers/combat_rewards_listener.gd` | 战斗结束 → 背包 / 货币 / 任务结算 |
| `BGMManager` | `scripts/managers/bgm_manager.gd` | 背景音乐 |
| `CharacterManager` | `scripts/managers/character_manager.gd` | 3 角色数据 / 解锁 / 切换 / 升级 / 装备 |
| `NpcDatabase` | `scripts/data/npc_database.gd` | NPC 数据表(数据类也注册为 autoload) |
| `DialogueDatabase` | `scripts/data/dialogue_database.gd` | 多地区对话数据聚合 |
| `DialogueSystem` | `scripts/managers/dialogue_system.gd` | 对话流程控制 |
| `HomeBaseManager` | `scripts/managers/home_base_manager.gd` | 故居(家)家具 / 摆放 / 进入 |
| `QuestManager` | `scripts/managers/quest_manager.gd` | 任务(主线 / 支线 / 挑战)推进 |
| `SaveManager` | `scripts/managers/save_manager.gd` | 存档 / 读档 |
| `SceneManager` | `scripts/managers/scene_manager.gd` | 跨场景切换(用 `change_scene` 跳转) |

写法范例(`player_movement.gd:38`):
```gdscript
if Engine.has_singleton("CombatManager"):
    CombatManager.combat_ended.connect(_on_combat_ended)
```

新增全局管理器 / 数据库:**先在 `project.godot [autoload]` 段加一行**,再创建脚本。注意 `NpcDatabase` / `DialogueDatabase` 是数据类 autoload(注意 `scripts/data/` 里 `*` 前缀)。

## 7. 输入映射(在 project.godot `[input]` 段)

**不要**在代码里硬编码 keycode。新增按键 → 编辑 `project.godot [input]` 段。

| 动作 | 默认键 | 用途 |
|------|--------|------|
| `move_forward` / `backward` / `left` / `right` | WASD + 方向键 | 移动 |
| `jump` | Space | 跳跃 |
| `interact` | E | 交互(未绑定处理) |
| `climb_up` / `climb_down` | W / S | 攀爬(共用 WASD 是简化,后续考虑改键) |
| `attack` | F / 鼠标右键 | 攻击(进入战斗) |
| `ui_cancel` | ESC | 触发 `PauseManager.toggle_pause()` |

## 8. 已知坑点(Godot + 本项目特有)

### 8.1 `*.gd.uid` 文件不能删
Godot 4.4+ 为每个脚本生成独立 UID,场景 `.tscn` 里的 ExtResource 靠 UID 解析。删除会导致 `ExtResource("...")` 失效,场景打不开。

### 8.2 别碰 `.idea/` 和 `.godot/`
- `.idea/` —— 本机 JetBrains IDE 配置(Godot 插件),`.gitignore` 已忽略
- `.godot/` —— Godot 编辑器自动生成的导入缓存,**不要手动改,不要提交**

### 8.3 `CharacterBody3D` 用 `move_and_slide()` 之后才应用位移
`is_on_floor()` / `is_on_wall()` 等查询必须在 `move_and_slide()` 调用**之后**才有意义。
范例:`scripts/player/player_movement.gd:139`(`_handle_normal_movement` 设速度) → `:82`(`move_and_slide()`)。

### 8.4 节点引用用 `@onready`,不要 `get_node()`
```gdscript
@onready var camera_pivot: Node3D = $CameraPivot
@onready var camera: Camera3D = $CameraPivot/Camera3D
```

### 8.5 物理查询要拿 `PhysicsDirectSpaceState3D`
例:`player_movement.gd:163`(攀爬检测向前射线)。
```gdscript
var space: PhysicsDirectSpaceState3D = get_world_3d().direct_space_state
var query: PhysicsRayQueryParameters3D = PhysicsRayQueryParameters3D.create(...)
query.exclude = [self]  # 排除自己
```

### 8.6 敌人用 `class_name EnemyBase` 抽象 + 子类 override `_setup_stats()`
- 基类:`scripts/world/enemy_base.gd`(IDLE / CHASE / ATTACK / DEAD 状态机)
- 子类:`enemy_bandit.gd` / `enemy_mummy.gd` / `enemy_street_thug.gd`
- 子类在 `_ready()` 里调用 `_setup_stats()` 覆写 max_hp / attack_power 等
- 玩家通过 `get_tree().get_nodes_in_group("enemies")` + `get_first_node_in_group("player")` 互相发现

### 8.7 数据类放 `scripts/data/`,不要塞进 Manager
- 角色基类 + 3 个具体角色(`character_*.gd`)
- 物品基类 + 类型(food / souvenir / photo / diary_entry)
- 物品数据库(`item_databases.gd`)+ 价格表(`prices.gd`)

### 8.8 静默依赖 autoload 会坑测试 / 离线场景
所有访问单例的地方都用 `Engine.has_singleton("X")` 守门(见 §6)。

### 8.9 场景地图(主场景 + 多个辅场景)
`project.godot:15` 主场景 = `res://scenes/home_world.tscn`(故乡野外)。
- `scenes/home_world.tscn` —— 主场景(故乡野外),`run/main_scene` 指向这里
- `scenes/home_base.tscn` —— 故居(家)内部,通过 `SceneManager.change_scene()` 进出
- `scenes/world/` —— 未来其他地图(以场景为单位组织)
- `scenes/main.tscn` —— **早期示例场景,基本废弃**,不要往里加东西
- `scenes/ui/` —— UI 子场景(`.tscn` 都在这),脚本在 `scripts/ui/`

### 8.10 NPC / 对话 / 任务三件套
- NPC 基类:`scripts/world/npc_base.gd`(子类如 `npc_verron.gd`),通过 `NpcDatabase` 索引
- 对话数据:`scripts/data/dialogue_data_*.gd`(home / kingdoms / northern / verona)+ 聚合 `dialogue_database.gd`
- 任务数据:`scripts/data/quest_main_data.gd` / `quest_side_data.gd` / `quest_challenge_data.gd` + 聚合 `quest_database.gd`
- 运行时由 `DialogueSystem` / `QuestManager` 推动,**先看数据再写逻辑**

### 8.11 存档改 `SaveManager`,不要直接 `FileAccess`
所有持久化(玩家位置 / 货币 / 背包 / 任务进度 / 家具)都走 `SaveManager`,不要绕开它写自己的 `FileAccess`。`save_load_menu.tscn` 是入口 UI。

## 9. 当前项目状态(2026-07-02)

- ✅ 已就绪:故乡地形 + 水体 + 装饰 + 玩家移动 + 自由攀爬 + 战斗集成 + 暂停 / 货币 / 背包 / 角色选择 / 商店 / 战斗 HUD / 角色状态 HUD
- ✅ 已就绪:故居场景(`home_base.tscn`)+ 家具摆放(`furniture_placer`) + 展示柜系列(display_cabinet_*) + 存档 / 读档
- ✅ 已就绪:NPC(verron)+ 多地区对话数据 + 任务主线 / 支线 / 挑战 + 任务 HUD / 日志 / 完成弹窗
- 📝 设计进行中:3 角色系统(菜虚鲲 / 马老师 / 东北刀哥),评分战斗,自动 / 手动双模式
- 🚧 未实现:跳跃外的攻击动画、敌人细分类型 AI、剧情 / 日记触发、跨地区关卡切换(`scenes/world/` 还没填内容)

## 10. 改代码 checklist(自己 / 评审别人都用这个)

- [ ] Tab 缩进,≤ 120 行宽
- [ ] 文件 ≤ 300 行,函数 ≤ 50 行
- [ ] 类名 PascalCase / 变量 snake_case / 私有 `_xxx` / 布尔 `is_xxx`
- [ ] 节点用 `@onready`,资源用 `preload`
- [ ] 单例访问用 `Engine.has_singleton()` 守门
- [ ] 输入用 `Input.is_action_*("xxx")`,**不硬编码 keycode**
- [ ] 错误用 `push_error()`,不要 `print()`
- [ ] 跑过 `godot --check-only --script <path>` 无错
- [ ] 在 `.docs/<当日>/<主题>.md` 追加变更说明
- [ ] **不要** git commit(留给开发者手动)