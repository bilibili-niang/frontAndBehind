# 实施记录 A:.tres 样板(可颂)(2026-07-02)

> 任务书:`阶段ACF合并-需求开发文档.md` §2
> 工时:~ 1.5 h
> 状态:✅ 完成(代码),⏸ Godot 验证待装后

---

## 1. 完成内容

| 项 | 状态 |
|----|------|
| 创建 `data/items/foods/croissant.tres` | ✅ |
| `item_base.gd` 加 `load_from_path()` 静态助手 | ✅ |
| `inventory_manager.gd` 加测试 print | ✅ |
| 创建 `data/README.md`(命名规范 + 字段要求) | ✅ |
| `item_base.gd` 行数:32 → 45(+13) | ✅ |
| `inventory_manager.gd` 行数:143 → 155(+12) | ✅ |

---

## 2. 改动详情

### 2.1 `data/items/foods/croissant.tres`(新文件)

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

**关键决策**:用 `script_class="Food"` 而不是 `ItemBase`,因为可颂是食物,需要 `price / hunger_restore / mood_restore` 子类字段。

### 2.2 `item_base.gd` 加 `load_from_path`

```gdscript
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

**用途**:未来批量迁移时统一加载入口(替代每个 manager 各自 `preload`)。

### 2.3 `inventory_manager.gd` 测试 print

```gdscript
# === 临时测试:验证 .tres 加载(阶段 A 样板验证,可后续删除) ===
var croissant_item: ItemBase = ItemBase.load_from_path("res://data/items/foods/croissant.tres")
if croissant_item != null:
    var croissant_food: Food = croissant_item as Food
    var price_str: String = "未知"
    if croissant_food != null:
        price_str = "¥%.0f" % croissant_food.price
    print("[InventoryManager.Test] 加载可颂 .tres 成功: %s (%s, %s)" % [
        croissant_item.display_name, croissant_item.id, price_str
    ])
```

**关键决策**:
- 用 `as Food` 转换访问子类 `price` 字段(避免 `croissant.price` 编译错误)
- 失败时 `push_warning` 不 `print`(避免污染日志)
- `[InventoryManager.Test]` 前缀,易于后续搜索 / 删除

### 2.4 `data/README.md`(新文件,255 行)

完整说明:
- 目录结构
- 命名规范(文件名 / id / 国家 id)
- 各基类字段要求(item_base / food / souvenir / photo / diary_entry)
- .tres 文件结构示例
- 如何新增 .tres(3 种方式)
- 加载方式(单个 / 动态 / 批量)
- 常见错误
- 不在这里存什么

---

## 3. 已知遗留

| 项 | 影响 | 缓解 |
|----|------|------|
| **测试 print 仍在** | 启动时多一行 log | 后续删 inventory_manager.gd._ready() 的"临时测试"段 |
| **其他 160 物品未迁移** | 仍是 .gd const dict | 本任务不实施(等 Godot 跑通 A 后再做) |
| **`.tres` 字段缺失时编辑器填默认值** | 静默通过 | 编辑器导入时需仔细检查所有字段 |

---

## 4. 验证方法(等 Godot 装后)

```bash
# 1. Godot → Project Manager → Open Project → Z:\gbot
# 2. 编辑器 console 应无错误
# 3. FileSystem 面板 → data/items/foods/ → 双击 croissant.tres
# 4. Inspector 看到字段:id, display_name, description, country, icon_color, price, hunger_restore, mood_restore, collected
# 5. F5 启动
# 6. console 应看到:
#    [InventoryManager] 初始化完成,4 类收集系统就绪
#    [InventoryManager.Test] 加载可颂 .tres 成功: 可颂 (croissant, ¥8)
```

**如果失败**:
- `Unknown class: Food` → 检查 `scripts/data/food.gd` 是否有 `class_name Food`
- `Cannot find resource` → 检查 `data/` 目录是否在 `res://` 下(Godot 4.4+ 应该)
- 字段空白 → 检查 .tres 文件 UTF-8 编码(Godot 偏好 UTF-8 无 BOM)

---

## 5. 风险与回滚

| 风险 | 缓解 |
|------|------|
| .tres 格式手写错 | 装 Godot 后第 1 次打开,编辑器会提示 |
| `as Food` 转换失败(类型不匹配) | 测试 print 已有 `null` 检查 |
| FileSystem 不识别 `data/` 目录 | Godot 4.4+ 自动识别 `res://` 下所有目录;若不识别,检查 project.godot 的 `filesystem/import/path` |

### 完全回滚

```bash
git checkout scripts/data/item_base.gd scripts/managers/inventory_manager.gd
rm -rf data/
```

---

## 6. 文件改动

| 文件 | 操作 | 行数 |
|------|------|------|
| `data/items/foods/croissant.tres` | 新建 | 15 |
| `data/README.md` | 新建 | 255 |
| `scripts/data/item_base.gd` | 改 | 32 → 45(+13) |
| `scripts/managers/inventory_manager.gd` | 改 | 143 → 155(+12) |

**总计**:+ 30 行改 + 270 行新。

---

**A 阶段完成**。后续批量迁移 161 物品时,可参考本阶段 + `data/README.md`。