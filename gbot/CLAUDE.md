# CLAUDE.md

> **状态**:🟢 已对齐项目实际状态(2026-07-02 v0.2)
> 后续如新增系统/调整架构,请同步更新本文档的对应章节。

本文件提供 Claude Code 在此仓库工作时必须知道的项目级信息。
完整规范见 `.claude/skills/`(工程化 / 文档驱动 / 多视角架构 / GDD 模板)。

## 0. 一句话项目

**IndianSimulator**(中文名"印度人模拟器")—— Godot 4.6 单人独立 3D 环球旅行模拟器。

- **正式玩法名**:低压力环球旅行模拟器(v0.3.2)
- **目标平台**:桌面应用(Windows/macOS/Linux)
- **开发者**:零游戏开发经验,从 Web 前端(TS/Vue/React)转型
- **周期**:几个月,不急
- **当前阶段**:阶段 1 + 2 完成(故乡地形 + 玩家 + 自由攀爬 + 战斗 + 角色 + 任务 + 对话 + 大本营 + 货币 + 收集)
- **代码完成度**:~60% / 游戏完成度 ~30% / 美术 ~5% / 文档 ~95%

## 1. 工程化强制规则(⚠️ 必须遵守)

> 所有 AI 写代码必须遵守这些规则,违反视为错误。
> 详细规范见 `.claude/skills/godot-engineering/`。

### 1.1 代码规范

- **缩进**:Tab(GDScript 必须)
- **行宽**:≤ 120 字符
- **文件长度**:≤ 300 行(超了拆;**当前唯一超线文件是 `scripts/data/dialogue_database.gd` 651 行,见 §10 已知红线**)
- **函数长度**:≤ 50 行(超了拆)
- **类名**:PascalCase(`EnemyBase`)
- **函数 / 变量**:snake_case(`get_height_at`)
- **常量**:UPPER_SNAKE(`MAX_STAMINA`)
- **私有函数**:_underscore(`_setup_noise`)
- **布尔**:is_/can_/has_ 开头(`is_climbing`)

### 1.2 目录结构(强制)

```
scripts/
├── player/         # 玩家:3D 移动(305 行) + 大本营内只走看
├── world/          # 世界:地形/水体/装饰/敌人基类/敌人子类/NPC基类/NPC子类/大本营入口
├── managers/       # 全局单例(12 个,见 §4)
├── ui/             # UI 控件(注意 scenes/ui/ 存的是 .tscn 集合)
├── utils/          # 工具 —— 暂未建立,需要时新建
└── data/           # 静态数据:角色 / 物品 / 价格 / 任务 / 对话 / NPC / 家具
```

> 重要:`scripts/world/world_builder.gd` 在阶段 0 早期存在,**已被拆分为 terrain_generator + water_generator + decoration_spawner + home_base_entry**,不要再引用。

### 1.3 错误处理(强制)

- 节点获取:`get_node_or_null()` + null 检查
- 数组访问:边界检查
- Dictionary:用 `.get(key, default)`
- 资源加载:`load()` 后 null 检查
- 关键操作:`assert(条件, 错误信息)`
- 错误日志:`push_error()` / `push_warning()`,不用 `print()`(热路径允许 `print` 调试)

### 1.4 性能红线

- 单帧 < 16ms(60 FPS)
- 顶点 < 100K
- DrawCall < 200
- 物理对象 < 100
- 内存 < 500 MB

### 1.5 禁止行为

- ❌ `_process` 内做 IO
- ❌ `_process` 内做重计算
- ❌ 字符串拼接进热路径
- ❌ 用 `load()` 加载静态资源(用 `preload`)
- ❌ 用 `get_node()` 引用节点(用 `@onready`)
- ❌ 静默吞错
- ❌ 自动 git commit(全局规则)
- ❌ 硬编码 `find_child("XxxHud")`(用 `get_tree().get_first_node_in_group("xxx")` 或在 ready 时缓存引用)
- ❌ 战斗 / 玩家脚本**不**断连 `died` / `combat_ended` 等信号(Tween 延后释放 + 防御性 `is_instance_valid` 兜底即可,见 `enemy_base.gd:101`)

### 1.6 文档同步(强制)

- **改代码前**:必须看 `.docs/2026-07-02/`
- **改代码后**:必须更新 `.docs/2026-07-02/<主题>.md` 或新建 `<新主题>-实施记录.md`
- **新建模块**:必须有顶部 docstring + 模块 README
- **完整流程**:见 `.claude/skills/doc-driven-development/`

## 2. 项目级 Skills

| Skill | 用途 |
|-------|------|
| `game-design-doc` | 玩法定义方法论 + GDD 模板 |
| `godot-multi-view-architecture` | 3D 数据 + 多视角渲染架构 |
| `godot-engineering` | Godot 工程化规范(命名 / 结构 / 性能 / 资源) |
| `doc-driven-development` | 文档驱动开发流程 |

## 3. 技术栈与约束

- **引擎**: Godot `4.6`(config_version=5)
- **脚本语言**: GDScript(类 Python,Web 前端友好)
- **物理**: Godot 内置(暂未启用 Jolt)
- **美术风格**: LowPoly 几何,**当前仍为内置 Mesh + BoxMesh 占位**(阶段 5 未开始)
- **包管理**: 无(直接 Asset Library)
- **版本控制**: Git(分支 `main`)

## 4. Autoload 单例清单(12 个)

> 所有访问必须用 `Engine.has_singleton("X")` 守门(见 `player_movement.gd:38`)。

| # | Autoload | 文件 | 职责 |
|---|----------|------|------|
| 1 | `PauseManager` | `scripts/managers/pause_manager.gd` | ESC 暂停(原神风格) |
| 2 | `CurrencyManager` | `scripts/managers/currency_manager.gd` | 货币(¥,分单位) |
| 3 | `InventoryManager` | `scripts/managers/inventory_manager.gd` | 背包 / 收集 |
| 4 | `CombatManager` | `scripts/managers/combat_manager.gd` | 双模式战斗 + C/B/A/S 评分 |
| 5 | `BGMManager` | `scripts/managers/bgm_manager.gd` | 背景音乐(当前占位静音) |
| 6 | `CharacterManager` | `scripts/managers/character_manager.gd` | 3 角色数据 / 解锁 / 升级 / 装备 |
| 7 | `CombatRewardsListener` | `scripts/managers/combat_rewards_listener.gd` | 战斗结束自动入账 currency + xp |
| 8 | `NpcDatabase` | `scripts/data/npc_database.gd` | 14 NPC 数据查询 |
| 9 | `DialogueDatabase` | `scripts/data/dialogue_database.gd` | 65 行对话查询 |
| 10 | `DialogueSystem` | `scripts/managers/dialogue_system.gd` | 对话显示 + 玩家锁 |
| 11 | `HomeBaseManager` | `scripts/managers/home_base_manager.gd` | 大本营 / 家具 / 装修 |
| 12 | `QuestManager` | `scripts/managers/quest_manager.gd` | 19 个任务追踪 + 完成奖励 |
| 13 | `SaveManager` | `scripts/managers/save_manager.gd` | 5 槽位 JSON 存档 / 读档 + 魔数 v0.2.1,见 `存档系统-实施记录.md` + `数据存储-F-gzip准备-实施记录.md` |
| 14 | `SceneManager` | `scripts/managers/scene_manager.gd` | 场景切换(goto_home_base / goto_home_world) |
| 15 | `SettingsManager` | `scripts/managers/settings_manager.gd` | 玩家偏好(音量 / 鼠标灵敏度),user://settings.cfg,见 `数据存储-C-Settings-实施记录.md` |

## 5. 目录结构(全量)

```
Z:\gbot\
├── project.godot                       # 引擎配置:主场景 = scenes/home_world.tscn
├── icon.svg / icon.svg.import
├── scenes/
│   ├── home_world.tscn                 # 当前主场景(故乡 / 中庭世界)
│   ├── home_base.tscn                  # 大本营场景
│   ├── main.tscn                       # ⚠️ 阶段 0 早期示例,已废弃,不要往里加东西
│   ├── ui/                             # 6 个 UI 子场景(暂停 / 货币 / 商店 / 战斗HUD / 角色选择 / 角色状态)
│   └── world/                          # (空,目前 home_world 在 scenes/ 根)
├── scripts/
│   ├── player/
│   │   ├── player_movement.gd          # 305 行:FPS 移动 + 自由攀爬 + 战斗 + 受伤
│   │   ├── player_movement.gd.uid      # Godot 4.4+ UID 关联文件,**勿删**
│   │   └── home_base_player.gd         # 大本营内只走 + 看(简化版)
│   ├── world/
│   │   ├── terrain_generator.gd        # 200×200m Perlin 地形
│   │   ├── water_generator.gd          # 水面(Plane + 蓝色)
│   │   ├── decoration_spawner.gd       # 150 个装饰
│   │   ├── enemy_base.gd               # class_name EnemyBase,4 状态机
│   │   ├── enemy_bandit.gd / mummy.gd / street_thug.gd
│   │   ├── npc_base.gd                 # NPC 基类
│   │   └── npc_verron.gd               # 已有 1 个具体 NPC
│   ├── managers/                       # 12 个 autoload(见 §4)
│   ├── ui/                             # 24 个文件:11 个 .gd + 13 个 .tscn
│   │   ├── 4 个 display_cabinet_*.{gd,tscn}  # 4 类展柜 UI
│   │   ├── dialogue_box.{gd,tscn}
│   │   ├── quest_*.{gd,tscn}           # quest_hud / quest_log / quest_complete_popup
│   │   └── ...
│   └── data/
│       ├── character_base.gd + 3 个角色子类
│       ├── item_base.gd + 4 子类(food / photo / souvenir / diary_entry)
│       ├── item_databases.gd           # 59 个示例物品(目标 161)
│       ├── prices.gd                   # 90 条人民币价格
│       ├── quest.gd + quest_database.gd + quest_main/side/challenge_data.gd  # 19 个任务
│       ├── dialogue_tree.gd + dialogue_database.gd  # ⚠️ 651 行超红线
│       ├── npc.gd + npc_database.gd    # 14 NPC
│       ├── furniture.gd + decoration.gd + furniture_database.gd  # 16 件家具
│       └── character_*.gd              # 3 个具体角色
└── .docs/
    ├── 1.md                            # ⚠️ 已删除(原项目协作流程规范)
    └── 2026-07-02/                     # 当前所有文档(12 份)
        ├── 玩法定义.md                 # GDD v0.3.2
        ├── 项目完成-需求开发清单.md    # v0.2.0(模块 + 工时)
        ├── 战斗断点修复记录.md         # 5 个修复点 + 13 个未修问题
        ├── 故乡地形-待确认问题.md      # ⚠️ 问卷已默认采用推荐值落地,待回填
        └── 战斗系统/角色系统/收集/货币/任务/对话/大本营/任务系统-实施记录.md
```

## 6. 主场景架构(scenes/home_world.tscn)

```
HomeWorld (Node3D)
├── DirectionalLight3D                  # 方向光,启用阴影
├── WorldEnvironment                    # 环境(默认天空/clear color)
├── PauseMenu / CurrencyHud / ShopMenu / InventoryHud / InventoryDetail
│   / CombatHud / CharacterSelectMenu / CharacterStatusHud  # 全部 UI 子场景
├── Terrain (Node3D, terrain_generator.gd)
├── Water (Node3D, water_generator.gd)
├── Decorations (Node3D, decoration_spawner.gd)
├── Player (CharacterBody3D, player_movement.gd)
│   ├── CameraPivot (Node3D)
│   │   └── Camera3D
│   ├── CollisionShape3D                 # 胶囊(r=0.3, h=1.8)
│   └── (未来: BodyMesh / HeadMesh 占位未启用)
└── StreetThug (CharacterBody3D, enemy_street_thug.gd)  # 当前唯一的占位敌人
    └── CollisionShape3D                 # 胶囊(r=0.45, h=1.8)
```

## 7. 脚本关键职责

### 7.1 `scripts/player/player_movement.gd`(305 行)

`CharacterBody3D` 派生,FPS 视角 + 自由攀爬 + 战斗集成 + 受伤响应。

**可调参数(`@export`)**:
- 移动:`speed=5.0` / `jump_force=8.0` / `mouse_sensitivity=0.002` / `gravity=20.0`
- 攀爬:`climb_speed=2.0` / `max_stamina=100` / `stamina_drain=5` / `stamina_recover=10` / `climb_ray_distance=1.5` / `climb_min_slope_dot=0.5`
- 战斗:`combat_search_radius=2.5` / `player_max_hp=100`

**关键行为**:
- `_ready()` 捕获鼠标 / 满血 / 加入 `player` group / 连 `CombatManager.combat_ended`
- `_input()`:鼠标视角(攀爬时不旋转角色) / ESC 调 `PauseManager.toggle_pause()` / F 键或鼠标右键 `_try_start_combat()`
- `_physics_process()`:体力恢复(地面 + 非攀爬 + 非战斗) / 战斗走 `_handle_combat_tick` / 攀爬走 `_handle_climbing` / 否则走 `_handle_normal_movement`
- `_handle_climbing()`:体力耗尽下墙 / 跳下 / 跳开 / 朝向墙面
- `_handle_combat_tick()`:每 0.8s 自动 `register_skill_use` + `enemy.take_damage`
- `take_damage()`:攀爬强制下墙 / 扣血 / 同步 CombatHUD / 通知评分 / HP=0 复活

### 7.2 `scripts/world/enemy_base.gd`(179 行)

`class_name EnemyBase`,`CharacterBody3D` 派生。4 状态机:`IDLE / CHASE / ATTACK / DEAD`。

**子类 override `_setup_stats()`** 在 `_ready` 前赋值:`max_hp / current_hp / attack_power / defense / xp_reward / currency_reward`。

**信号**:`died(enemy)` / `attacked_player(enemy, damage)`。

**战斗 API**:`take_damage(amount)`(已减防御) / `is_alive()` / `_die()`(1.5s 后 `queue_free`)。

**当前子类**:`enemy_bandit.gd`(朝雾) / `enemy_mummy.gd`(阿特卡里) / `enemy_street_thug.gd`(维罗纳)。

### 7.3 `scripts/managers/character_manager.gd`(autoload)

3 角色注册 / 解锁 / 切换 / 升级(1-100)/ 装备(weapon/accessory/fashion 3 槽)。

**常量**:`ID_CAIXUKUN`(默认解锁) / `ID_MALAOSHI`(接化发任务) / `ID_DONGBEIDAOGE`(开瓢传说任务)。

**信号**:`character_switched(new_id)` / `character_unlocked(id)` / `level_up(id, new_level)` / `equipment_changed(id, slot, item_id)`。

## 8. 输入映射(project.godot `[input]` 段)

> **不要**在代码里硬编码 keycode。新增按键 → 编辑 `project.godot`。
> 主场景是 `home_world.tscn`,角色状态 HUD / 暂停菜单等都通过独立按键 toggle。

| 动作 | 默认键 | 用途 | 触发脚本 |
|------|--------|------|---------|
| `move_forward/backward/left/right` | WASD + 方向键 | 移动 | `player_movement.gd` |
| `jump` | Space | 跳跃(着地时) | `player_movement.gd` |
| `interact` | E | 交互(NPC / 大本营入口) | `npc_base.gd` / `home_base_entry.gd` |
| `climb_up` / `climb_down` | W / S | 攀爬(共用 WASD) | `player_movement.gd` |
| `attack` | F / 鼠标右键 | 进入战斗 | `player_movement.gd:59` |
| `ui_cancel` | ESC | 触发 `PauseManager.toggle_pause()` | `player_movement.gd:51` |
| 鼠标左键 | — | 重新捕获鼠标(画布点击) | `player_movement.gd:55` |
| 角色选择菜单 | C | toggle `character_select_menu` | `character_select_menu.gd` |
| 任务追踪 | J | toggle `quest_hud` | `quest_hud.gd` |
| 任务日志 | L | toggle `quest_log` | `quest_log.gd` |
| 收集展柜 | I | toggle `inventory_hud` | `inventory_hud.gd` |
| 商店 | P | toggle `shop_menu` + 暂停 | `shop_menu.gd` |

## 9. 已知坑点(2026-07-02 汇总)

### 9.1 `*.gd.uid` 文件不能删
Godot 4.4+ 为每个脚本生成独立 UID,场景 `.tscn` 里的 ExtResource 靠 UID 解析。删除会导致 `ExtResource("...")` 失效。

### 9.2 别碰 `.idea/` `.godot/` `*.gd.uid`
- `.idea/` —— 本机 JetBrains IDE 配置,`.gitignore` 已忽略
- `.godot/` —— Godot 编辑器自动生成的导入缓存
- `*.gd.uid` —— Godot 4.4+ UID 关联文件

### 9.3 `CharacterBody3D` 用 `move_and_slide()` 之后才应用位移
`is_on_floor()` / `is_on_wall()` 等查询必须在 `move_and_slide()` 调用**之后**才有意义。
参考:`scripts/player/player_movement.gd:139` 设速度 → `:82` 调 `move_and_slide()`。

### 9.4 节点引用用 `@onready`
```gdscript
@onready var camera_pivot: Node3D = $CameraPivot
```

### 9.5 物理查询要拿 `PhysicsDirectSpaceState3D`
```gdscript
var space: PhysicsDirectSpaceState3D = get_world_3d().direct_space_state
var query: PhysicsRayQueryParameters3D = PhysicsRayQueryParameters3D.create(...)
query.exclude = [self]
```
参考:`player_movement.gd:163`(攀爬检测射线)。

### 9.6 敌人用 `class_name EnemyBase` 抽象 + 子类 override `_setup_stats()`
玩家通过 `get_tree().get_nodes_in_group("enemies")` 和 `get_first_node_in_group("player")` 互相发现。
子类的 `name` 必须能反查(死亡时打印 `[name]`)。

### 9.7 数据类放 `scripts/data/`,不要塞进 Manager
- 角色 / 物品 / 价格 / 任务 / 对话 / NPC / 家具 全部有专门 .gd
- Manager 持有 API,不持有原始数据

### 9.8 静默依赖 autoload 会坑测试 / 离线场景
所有访问单例的地方都用 `Engine.has_singleton("X")` 守门(见 `player_movement.gd:38`)。

### 9.9 战斗信号断连陷阱
敌人 `_die()` 走 `tween.tween_callback(queue_free)`,**1.5s 才真销毁**。期间 `died` 信号仍可触发,玩家脚本 `_on_enemy_died` 用 `is_instance_valid(enemy)` 兜底(`CombatManager.end_combat` 内部有 `if not is_in_combat: return` 防御)。
> 修复参见 §10 优先级问题 #9。

### 9.10 商店暂停冲突
`shop_menu.gd` open/close 调 `PauseManager.pause/resume`。**已知问题**:商店打开时切到 `character_select_menu` 会出现双 `pause()` 嵌套,`resume` 时只解一次(见 §10 #13)。

### 9.11 主场景路径
`project.godot:15` 主场景 = `res://scenes/home_world.tscn`。`main.tscn` 是早期示例,基本废弃,不要往里加东西。

### 9.12 `find_child("CombatHud")` 硬编码
`player_movement.gd` 中通过 `find_child("CombatHud", true, false)` + `has_method("update_player_hp")` 兜底。**待重构**为 group 引用(见 §10 #11)。

## 10. 已知优先级问题(高优先修)

> 📝 2026-07-02 第四次修复:**战斗系统优化** 完成 #4 + #11 + #12。详见 `战斗断点修复记录.md §第三次修复`。
> 📝 2026-07-02 第二次修复:**代码架构修复** 完成 #1(dialogue)+ #9(信号断连)+ #16(find_child)。详见 `代码架构修复记录.md`。
> 📝 2026-07-02 第一次修复:**战斗断点修复** 完成 5 个早期断点。详见 `战斗断点修复记录.md`。

来源:`项目完成-需求开发清单.md` §4 + `战斗断点修复记录.md`。

### 🔴 高优先级
| # | 问题 | 状态 |
|---|------|------|
| 1 | `dialogue_database.gd` 超 300 行红线 | ✅ 已拆分为 4 子文件 |
| 2 | NPC 视觉用 BoxMesh 占位(14 个) | ⬜ 阶段 5 美术资产(Meshy AI) |
| 3 | 战斗 BGM 是占位静音(24 首) | ⬜ 阶段 6 音频 |
| 4 | 战斗镜头未锁 3D | ✅ player_movement._input 加 `and not is_in_combat` |

### 🟡 中优先级
| # | 问题 | 状态 |
|---|------|------|
| 5 | 任务数据 19/56(37 待补) | ⬜ 阶段 3 实施 |
| 6 | 收集物品 59/161(102 待补) | ⬜ 同上 |
| 7 | 挂机模式未实现(固定 MANUAL) | ✅ 角色 archetype → 战斗模式映射 + HUD 文案 |
| 8 | HUD 视觉朴素(无粒子 / 震屏) | ⬜ 阶段 4 收尾 |
| 9 | `_on_enemy_died` 没断连 | ✅ `is_instance_valid` + `_disconnect_enemy_signal` |
| 10 | 存档未实装 | ✅ SaveManager + 5 槽位 |
| 11 | 战斗模式切换 UI 缺 | ✅ CombatManager.switch_mode + HUD 按钮 |
| 12 | 失败战斗无安慰奖励 | ✅ 50% XP 安慰奖励(无货币) |
| 13 | `find_child("CombatHud")` 硬编码 | ✅ CombatHUD 加 group + 缓存 |
| 14 | 商店暂停与 CharacterSelectMenu 冲突 | ⬜ 用引用计数 / 嵌套深度代替 boolean |

### 🟢 低优先级
| # | 问题 | 状态 |
|---|------|------|
| 15 | 多 NPC 同范围时无显式优先级 | ⬜ |
| 16 | 多敌人围攻只选最近 1 个 | ⬜ |
| 17 | 数据未用 .tres 序列化 | ⬜ |
| 18 | `attacked_player` 信号双发 | ⬜ |
| 19 | `player_hp` 是 int,无暴击 / 闪避 | ⬜ |
| 20 | `load_steps=15` 偏低 | ⬜ |

## 11. 文档与代码一致性(自动校验提示)

| 检查项 | 当前状态 |
|--------|---------|
| `project.godot` 主场景 = `home_world.tscn` | ✅ |
| autoload 数量 = 15(+SceneManager, +SettingsManager) | ✅ |
| `scripts/world/world_builder.gd` 不存在 | ✅ |
| `scenes/main.tscn` 不被引用 | ✅ |
| `AGENTS.md` 已创建在 `Z:\gbot\AGENTS.md` | ✅ |
| `CLAUDE.md` 已对齐实际状态(本文件) | ✅ |

## 12. 关键参考文档(进入仓库必读)

1. `AGENTS.md` —— 1 分钟速查表
2. `.docs/2026-07-02/玩法定义.md` —— GDD v0.3.2(7 国 / 3 角色 / 战斗 / 货币 / 收集)
3. `.docs/2026-07-02/项目完成-需求开发清单.md` —— 模块状态 + 工时
4. `.docs/2026-07-02/战斗断点修复记录.md` —— 战斗链路时序 + 13 个未修问题
5. `.docs/2026-07-02/故乡地形-待确认问题.md` —— 已默认采用推荐值,待回填
6. `.claude/skills/` —— 4 个 skill(尤其 `godot-engineering` + `doc-driven-development`)
