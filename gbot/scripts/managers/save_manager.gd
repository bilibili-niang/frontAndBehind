extends Node
## 存档管理器(全局单例)
## 负责:5 存档槽 / JSON 序列化 / 调用各 manager 的 get_save_data / load_save_data
## 不自动存 —— 必须在 UI 显式触发(避免 IO 进 _process)
## 保存路径:user://save_slot_0.json ~ save_slot_4.json
##
## 用法:
##   SaveManager.save_to_slot(0)
##   SaveManager.load_from_slot(0)
##   var info = SaveManager.get_slot_info(2)

# === 信号 ===
signal save_completed(slot: int, save_data: Dictionary)
signal load_completed(slot: int, save_data: Dictionary)
signal save_failed(slot: int, reason: String)
signal load_failed(slot: int, reason: String)

# === 配置 ===
const SLOT_COUNT: int = 5
const SLOT_PREFIX: String = "user://save_slot_"
const SLOT_EXT: String = ".json"
const SAVE_VERSION: String = "0.2.1"
## 存档格式魔数(写入文件头 4 字节)
## 1 = 当前版本(JSON 文本魔数标记)
## 未来 2+ = gzip 压缩 / 自定义二进制
const SAVE_FORMAT_MAGIC: int = 1

## 当前活动的存档槽(-1 表示无)
var current_slot: int = -1

## 存档大小阈值(超过则 push_warning,提示排查)
## 估算:全收集存档约 ~20 KB,50 KB = 警告,500 KB = 严重
const SIZE_WARN_THRESHOLD: int = 50_000      # 50 KB
const SIZE_CRITICAL_THRESHOLD: int = 500_000 # 500 KB


func _ready() -> void:
	Engine.register_singleton("SaveManager", self)
	print("[SaveManager] 已就绪,%d 个存档槽" % SLOT_COUNT)
	# 启动时:迁移旧格式存档(无魔数 → 新格式)
	_migrate_old_saves()
	# 启动时检查所有槽位大小(早发现意外膨胀)
	_check_all_slot_sizes()


## 启动时检查所有存档大小,超过阈值则警告
func _check_all_slot_sizes() -> void:
	var total_size: int = 0
	var largest_slot: int = -1
	var largest_size: int = 0
	for i in range(SLOT_COUNT):
		var path: String = _slot_path(i)
		if not FileAccess.file_exists(path):
			continue
		var file := FileAccess.open(path, FileAccess.READ)
		if file == null:
			continue
		var size: int = file.get_length()
		file.close()
		total_size += size
		if size > largest_size:
			largest_size = size
			largest_slot = i
	if total_size == 0:
		return  # 没有存档,跳过
	var total_kb: float = total_size / 1024.0
	print("[SaveManager] 存档总大小:%.1f KB(5 槽合计)" % total_kb)
	if largest_size > SIZE_CRITICAL_THRESHOLD:
		push_error("[SaveManager] ⚠️ 槽位 %d 存档 %d KB 超过临界值,可能数据膨胀,考虑分块存储" % [
			largest_slot, largest_size / 1024
		])
	elif largest_size > SIZE_WARN_THRESHOLD:
		push_warning("[SaveManager] 槽位 %d 存档 %d KB 超过警告值" % [
			largest_slot, largest_size / 1024
		])


## 获取当前槽位存档文件大小(字节,0 = 不存在)
func get_slot_size(slot: int) -> int:
	if not _is_valid_slot(slot):
		return 0
	var path: String = _slot_path(slot)
	if not FileAccess.file_exists(path):
		return 0
	var file := FileAccess.open(path, FileAccess.READ)
	if file == null:
		return 0
	var size: int = file.get_length()
	file.close()
	return size


## 获取 5 槽总大小(字节)
func get_total_save_size() -> int:
	var total: int = 0
	for i in range(SLOT_COUNT):
		total += get_slot_size(i)
	return total


# === 槽位元数据 ===

## 获取槽位元数据(读文件头)
## 返回 {exists: bool, timestamp: int, version: String, summary: Dictionary}
func get_slot_info(slot: int) -> Dictionary:
	if not _is_valid_slot(slot):
		return {"exists": false, "error": "invalid_slot"}
	var path: String = _slot_path(slot)
	if not FileAccess.file_exists(path):
		return {"exists": false, "slot": slot}
	var file := FileAccess.open(path, FileAccess.READ)
	if file == null:
		return {"exists": false, "slot": slot, "error": "cannot_open"}
	var data: Dictionary = _read_save_file(file)
	file.close()
	if data.is_empty() or not data.has("version"):
		return {"exists": false, "slot": slot, "error": "invalid_json"}
	return {
		"exists": true,
		"slot": slot,
		"timestamp": int(data.get("timestamp", 0)),
		"version": String(data.get("version", "?")),
		"summary": data.get("summary", {}),
	}


## 读取存档文件(处理新格式 + 旧格式兼容)
## 返回 Dictionary,失败返回空字典
func _read_save_file(file: FileAccess) -> Dictionary:
	if file == null:
		return {}
	var length: int = file.get_length()
	if length < 4:
		return {}  # 太短,无效
	var magic: int = file.get_32()
	var content: String
	if magic == SAVE_FORMAT_MAGIC:
		# 新格式:[4 字节魔数] + [JSON 文本]
		content = file.get_as_text()
	else:
		# 旧格式:无魔数,直接 JSON
		# 重新打开(seek 0)
		var path: String = file.get_path()
		file.close()
		var old_file := FileAccess.open(path, FileAccess.READ)
		if old_file == null:
			return {}
		content = old_file.get_as_text()
		old_file.close()
		# 标记需要迁移
		print("[SaveManager] 检测到旧格式存档,稍后自动迁移")
	var data: Variant = JSON.parse_string(content)
	if typeof(data) != TYPE_DICTIONARY:
		return {}
	return data


## 检查并迁移所有旧格式存档(启动时调用)
func _migrate_old_saves() -> void:
	for i in range(SLOT_COUNT):
		var path: String = _slot_path(i)
		if not FileAccess.file_exists(path):
			continue
		var file := FileAccess.open(path, FileAccess.READ)
		if file == null:
			continue
		if file.get_length() < 4:
			file.close()
			continue
		var magic: int = file.get_32()
		file.close()
		if magic == SAVE_FORMAT_MAGIC:
			continue  # 已是新格式
		# 旧格式 → 重新读取 + 写新格式
		print("[SaveManager] 迁移旧格式存档: 槽位 %d" % i)
		if load_from_slot(i):
			save_to_slot(i)  # 触发新格式写入
		else:
			push_warning("[SaveManager] 旧存档迁移失败: 槽位 %d" % i)


## 获取所有槽位信息(用于 UI 列表)
func get_all_slots_info() -> Array:
	var result: Array = []
	for i in range(SLOT_COUNT):
		result.append(get_slot_info(i))
	return result


# === 保存 ===

## 保存到指定槽位
func save_to_slot(slot: int) -> bool:
	if not _is_valid_slot(slot):
		save_failed.emit(slot, "invalid_slot")
		return false

	# 收集各 manager 数据
	var save_data: Dictionary = {
		"version": SAVE_VERSION,
		"timestamp": int(Time.get_unix_time_from_system()),
		"summary": {},
		"managers": {},
	}

	# Currency
	if Engine.has_singleton("CurrencyManager"):
		save_data["managers"]["currency"] = CurrencyManager.get_save_data()

	# Character
	if Engine.has_singleton("CharacterManager"):
		save_data["managers"]["character"] = CharacterManager.get_save_data()

	# Inventory
	if Engine.has_singleton("InventoryManager"):
		save_data["managers"]["inventory"] = InventoryManager.get_save_data()

	# Quest
	if Engine.has_singleton("QuestManager"):
		save_data["managers"]["quest"] = QuestManager.get_save_data()

	# HomeBase
	if Engine.has_singleton("HomeBaseManager"):
		save_data["managers"]["home_base"] = HomeBaseManager.get_save_data()

	# 摘要(UI 显示用)
	save_data["summary"] = _build_summary(save_data["managers"])

	# 写入文件
	var path: String = _slot_path(slot)
	var file := FileAccess.open(path, FileAccess.WRITE)
	if file == null:
		var err: String = "cannot_open_write: %s" % error_string(FileAccess.get_open_error())
		save_failed.emit(slot, err)
		push_error("[SaveManager] %s" % err)
		return false
	# 写入存档格式魔数 1(预留 gzip 升级 = 2)
	# 文件结构:[4 字节魔数] + [JSON 文本]
	# 旧格式(无魔数) = 直接 JSON 文本,首次启动时自动迁移
	file.store_32(SAVE_FORMAT_MAGIC)
	file.store_string(JSON.stringify(save_data, "  "))
	file.close()

	current_slot = slot
	# 检查存档大小(防止意外膨胀)
	var size: int = get_slot_size(slot)
	print("[SaveManager] 已保存到槽位 %d,大小 %.1f KB" % [slot, size / 1024.0])
	if size > SIZE_CRITICAL_THRESHOLD:
		push_error("[SaveManager] ⚠️ 槽位 %d 存档 %d KB 超过临界值,排查数据膨胀" % [
			slot, size / 1024
		])
	elif size > SIZE_WARN_THRESHOLD:
		push_warning("[SaveManager] 槽位 %d 存档 %d KB 超过警告值" % [
			slot, size / 1024
		])
	save_completed.emit(slot, save_data)
	return true


# === 读取 ===

## 从指定槽位读取
func load_from_slot(slot: int) -> bool:
	if not _is_valid_slot(slot):
		load_failed.emit(slot, "invalid_slot")
		return false
	var info: Dictionary = get_slot_info(slot)
	if not info.get("exists", false):
		load_failed.emit(slot, "slot_empty")
		return false

	var path: String = _slot_path(slot)
	var file := FileAccess.open(path, FileAccess.READ)
	if file == null:
		load_failed.emit(slot, "cannot_open")
		return false
	var data: Dictionary = _read_save_file(file)
	file.close()
	if data.is_empty():
		load_failed.emit(slot, "invalid_json")
		return false

	var version: String = String(data.get("version", "?"))
	if version != SAVE_VERSION:
		push_warning("[SaveManager] 版本不匹配: %s vs %s,继续加载但可能有兼容问题" % [version, SAVE_VERSION])

	# 分发到各 manager
	var managers: Dictionary = data.get("managers", {})

	if Engine.has_singleton("CurrencyManager") and managers.has("currency"):
		CurrencyManager.load_save_data(managers["currency"])

	if Engine.has_singleton("CharacterManager") and managers.has("character"):
		CharacterManager.load_save_data(managers["character"])

	if Engine.has_singleton("InventoryManager") and managers.has("inventory"):
		InventoryManager.load_save_data(managers["inventory"])

	if Engine.has_singleton("QuestManager") and managers.has("quest"):
		QuestManager.load_save_data(managers["quest"])

	if Engine.has_singleton("HomeBaseManager") and managers.has("home_base"):
		HomeBaseManager.load_save_data(managers["home_base"])

	current_slot = slot
	print("[SaveManager] 已从槽位 %d 读取,版本 %s" % [slot, version])
	load_completed.emit(slot, data)
	return true


# === 删除 ===

## 删除指定槽位
func delete_slot(slot: int) -> bool:
	if not _is_valid_slot(slot):
		return false
	var path: String = _slot_path(slot)
	if not FileAccess.file_exists(path):
		return false
	var err := DirAccess.remove_absolute(path)
	if err != OK:
		push_error("[SaveManager] 删除槽位 %d 失败: %s" % [slot, error_string(err)])
		return false
	if current_slot == slot:
		current_slot = -1
	print("[SaveManager] 已删除槽位 %d" % slot)
	return true


# === 工具 ===

func _is_valid_slot(slot: int) -> bool:
	return slot >= 0 and slot < SLOT_COUNT


func _slot_path(slot: int) -> String:
	return "%s%d%s" % [SLOT_PREFIX, slot, SLOT_EXT]


## 构建存档摘要(UI 列表用)
func _build_summary(managers: Dictionary) -> Dictionary:
	var summary: Dictionary = {}
	var cm: Dictionary = managers.get("currency", {})
	summary["currency_yuan"] = float(cm.get("balance_cents", 0)) / 100.0
	var ch: Dictionary = managers.get("character", {})
	summary["current_character"] = String(ch.get("current_id", ""))
	var lv: int = 1
	if ch.has("characters"):
		var chars: Dictionary = ch["characters"]
		var cid: String = String(ch.get("current_id", ""))
		if cid != "" and chars.has(cid):
			lv = int(chars[cid].get("level", 1))
	summary["current_level"] = lv
	var inv: Dictionary = managers.get("inventory", {})
	summary["collected_count"] = int(inv.get("total_collected", 0))
	var q: Dictionary = managers.get("quest", {})
	summary["completed_quests"] = int(q.get("completed_count", 0))
	var hb: Dictionary = managers.get("home_base", {})
	summary["home_base_level"] = int(hb.get("level", 1))
	return summary