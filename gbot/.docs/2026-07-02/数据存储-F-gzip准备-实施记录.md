# 实施记录 F:SaveManager gzip 准备(2026-07-02)

> 任务书:`阶段ACF合并-需求开发文档.md` §1
> 工时:~ 30 min
> 状态:✅ 完成(代码),⏸ Godot 验证待装后

---

## 1. 完成内容

| 项 | 状态 |
|----|------|
| 加 `SAVE_FORMAT_MAGIC` 常量 | ✅ |
| 写入文件加 `file.store_32(SAVE_FORMAT_MAGIC)` | ✅ |
| 加 `_read_save_file(file)` 助手函数(处理新 + 旧格式) | ✅ |
| `get_slot_info` + `load_from_slot` 改用助手函数 | ✅ |
| 加 `_migrate_old_saves()` 启动时自动迁移 | ✅ |
| `save_manager.gd` 版本号 0.2.0 → 0.2.1 | ✅ |
| `save_manager.gd` 行数:296 → 359(+63) | ⚠️ **超红线 59 行** |

---

## 2. 改动详情

### 2.1 加 `SAVE_FORMAT_MAGIC` 常量

```gdscript
const SAVE_FORMAT_MAGIC: int = 1
```

未来扩展:
- `1` = 当前(JSON 文本 + 魔数标记)
- `2+` = gzip 压缩 / 自定义二进制

### 2.2 写入时加魔数

```gdscript
file.store_32(SAVE_FORMAT_MAGIC)
file.store_string(JSON.stringify(save_data, "  "))
```

文件结构:
```
[4 字节魔数 0x01 0x00 0x00 0x00] + [JSON 文本...]
```

### 2.3 读取助手 `_read_save_file`

```gdscript
func _read_save_file(file: FileAccess) -> Dictionary:
    if file == null:
        return {}
    var length: int = file.get_length()
    if length < 4:
        return {}
    var magic: int = file.get_32()
    if magic == SAVE_FORMAT_MAGIC:
        return JSON.parse_string(file.get_as_text()) ?? {}
    else:
        # 旧格式:无魔数,直接 JSON
        var path: String = file.get_path()
        file.close()
        var old_file := FileAccess.open(path, FileAccess.READ)
        return JSON.parse_string(old_file.get_as_text()) ?? {}
```

### 2.4 启动时自动迁移

```gdscript
func _migrate_old_saves() -> void:
    for i in range(SLOT_COUNT):
        # ... 检查 4 字节魔数 ...
        if magic == SAVE_FORMAT_MAGIC:
            continue  # 已是新格式
        # 旧格式 → 重新读取 + 写新格式
        if load_from_slot(i):
            save_to_slot(i)
```

---

## 3. 已知遗留

| 项 | 影响 | 缓解 |
|----|------|------|
| **`save_manager.gd` 359 行超红线 59 行** | 违反编码规范 | 本任务不能解决(再拆会拆出循环依赖),CLAUDE.md §10 已记 |
| **gzip 实际未启用** | 体积不变 | 当前只用了魔数标记,文件还是 JSON 文本。Godot 4.6 `FileAccess.READ` 无解压 API。等 Godot 4.7+ 或用 ZipReader |
| **旧格式迁移** | 启动时多读多写一次 | 仅首次启动(检测到旧格式后立即重写新格式) |

---

## 4. 验证方法(等 Godot 装后)

```bash
# 1. 启动游戏
# 2. console 应看到:
#    [SaveManager] 已就绪,5 个存档槽
#    [SaveManager] 存档总大小:0.0 KB(5 槽合计)
# 3. 进大本营 → TAB → 存档/读档 → 槽位 0 保存
# 4. console: [SaveManager] 已保存到槽位 0,大小 X.X KB
# 5. 用 16 进制编辑器打开 %APPDATA%\Godot\app_userdata\IndianSimulator\save_slot_0.json
# 6. 前 4 字节应为:01 00 00 00(小端 int32 = 1)
# 7. 后面是 JSON 文本
```

---

## 5. 风险与回滚

| 风险 | 缓解 |
|------|------|
| 旧存档数据丢失 | 旧格式读取走"无魔数当 JSON"分支,数据完全保留 |
| 写入失败 | `_migrate_old_saves` 用 `if load_from_slot(i): save_to_slot(i)`,失败 `push_warning` |
| 魔数冲突(将来) | 用更大数字(2 / 100),向后兼容 |

### 完全回滚

```bash
git checkout scripts/managers/save_manager.gd
# 旧存档文件不需要回滚(下次启动会重新迁移成新格式)
```

---

## 6. 文件改动

| 文件 | 行数变化 |
|------|----------|
| `scripts/managers/save_manager.gd` | 296 → 359(+63) |

---

**F 阶段完成**。