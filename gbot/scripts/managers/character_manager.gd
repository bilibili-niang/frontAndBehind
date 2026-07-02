extends Node
## 角色管理器(全局单例)
## 负责:3 角色数据管理 + 解锁 / 切换 / 升级 / 装备
## 注册为 autoload:CharacterManager
## 参考:玩法定义 v0.3.2 §1.5 §七

# === 信号 ===
## 角色切换时触发(new_id 是切到的新角色 ID)
signal character_switched(new_id: String)
## 角色解锁时触发
signal character_unlocked(id: String)
## 角色升级时触发
signal level_up(character_id: String, new_level: int)
## 装备变更时触发
signal equipment_changed(character_id: String, slot: String, item_id: String)

# === 装备槽常量 ===
const SLOT_WEAPON: String = "weapon"
const SLOT_ACCESSORY: String = "accessory"
const SLOT_FASHION: String = "fashion"

# === 角色 ID 常量 ===
const ID_CAIXUKUN: String = "caixukun"
const ID_MALAOSHI: String = "malaoshi"
const ID_DONGBEIDAOGE: String = "dongbeidaoge"

# === 状态 ===
## 所有角色数据(按 id 索引)
var _characters: Dictionary = {}
## 当前出战角色 ID
var _current_id: String = ""


func _ready() -> void:
	# 初始化 3 个角色
	_register_character(CharacterCaixukun.new())
	_register_character(CharacterMalaoshi.new())
	_register_character(CharacterDongbeidaoge.new())

	# 默认出战:菜虚鲲(默认解锁 + 挂机)
	_current_id = ID_CAIXUKUN

	# 注册全局单例
	Engine.register_singleton("CharacterManager", self)
	print("[CharacterManager] 已就绪,3 角色已注册,当前出战: %s" % _current_id)


# === 内部 ===

## 注册一个角色到管理器
func _register_character(character: CharacterBase) -> void:
	if character == null:
		push_error("[CharacterManager] 角色数据为 null")
		return
	if not character.validate():
		push_error("[CharacterManager] 角色数据校验失败: %s" % character.id)
		return
	_characters[character.id] = character
	print("[CharacterManager] 注册角色: %s (%s)" % [character.id, character.display_name])


# === API:角色查询 ===

## 获取当前出战角色
func get_current() -> CharacterBase:
	if _current_id.is_empty():
		return null
	return _characters.get(_current_id, null)


## 获取当前出战角色 ID(用于 UI 判断高亮)
func get_current_id() -> String:
	return _current_id


## 按 ID 获取角色数据
func get_character(character_id: String) -> CharacterBase:
	return _characters.get(character_id, null)


## 获取已解锁角色 ID 列表
func get_unlocked() -> Array[String]:
	var result: Array[String] = []
	for id in _characters.keys():
		var c: CharacterBase = _characters[id]
		if c != null and c.is_unlocked:
			result.append(id)
	return result


## 获取所有角色 ID(解锁 + 未解锁)
func get_all() -> Array[String]:
	var result: Array[String] = []
	for id in _characters.keys():
		result.append(id)
	return result


# === API:角色操作 ===

## 解锁角色
func unlock(character_id: String) -> void:
	var c: CharacterBase = _characters.get(character_id, null)
	if c == null:
		push_error("[CharacterManager] unlock: 角色 %s 不存在" % character_id)
		return
	if c.is_unlocked:
		print("[CharacterManager] 角色 %s 已解锁,忽略" % character_id)
		return
	c.is_unlocked = true
	character_unlocked.emit(character_id)
	print("[CharacterManager] 解锁角色: %s" % character_id)


## 切换出战角色
## 返回 true 成功,false 失败(未解锁或不存在)
func switch_to(character_id: String) -> bool:
	var c: CharacterBase = _characters.get(character_id, null)
	if c == null:
		push_error("[CharacterManager] switch_to: 角色 %s 不存在" % character_id)
		return false
	if not c.is_unlocked:
		push_warning("[CharacterManager] switch_to: 角色 %s 未解锁" % character_id)
		return false
	if character_id == _current_id:
		# 已经是当前角色,无操作
		return true
	_current_id = character_id
	character_switched.emit(character_id)
	print("[CharacterManager] 切换角色: %s" % character_id)
	return true


## 给角色增加经验,自动处理升级(可跨级)
func gain_xp(character_id: String, amount: int) -> void:
	if amount <= 0:
		push_warning("[CharacterManager] gain_xp: 经验必须为正,忽略 %d" % amount)
		return
	var c: CharacterBase = _characters.get(character_id, null)
	if c == null:
		push_error("[CharacterManager] gain_xp: 角色 %s 不存在" % character_id)
		return
	if not c.is_unlocked:
		push_warning("[CharacterManager] gain_xp: 角色 %s 未解锁" % character_id)
		return

	c.experience += amount
	# 检查升级(可能一次升多级)
	while c.level < CharacterBase.MAX_LEVEL:
		var required: int = c.get_xp_required_for_next_level()
		if c.experience < required:
			break
		c.experience -= required
		c.level += 1
		level_up.emit(c.id, c.level)
		print("[CharacterManager] %s 升级到 Lv.%d" % [c.display_name, c.level])

	# 满级后多余经验清零,避免溢出
	if c.level >= CharacterBase.MAX_LEVEL:
		c.experience = 0


## 装备物品到指定槽位
func equip(character_id: String, slot: String, item_id: String) -> void:
	var c: CharacterBase = _characters.get(character_id, null)
	if c == null:
		push_error("[CharacterManager] equip: 角色 %s 不存在" % character_id)
		return
	if slot not in [SLOT_WEAPON, SLOT_ACCESSORY, SLOT_FASHION]:
		push_error("[CharacterManager] equip: 非法槽位 %s" % slot)
		return

	match slot:
		SLOT_WEAPON:
			c.weapon_id = item_id
		SLOT_ACCESSORY:
			c.accessory_id = item_id
		SLOT_FASHION:
			c.fashion_id = item_id

	equipment_changed.emit(character_id, slot, item_id)
	print("[CharacterManager] %s 装备 %s -> %s" % [c.display_name, slot, item_id])


## 卸下指定槽位装备
func unequip(character_id: String, slot: String) -> void:
	equip(character_id, slot, "")


# === 工具方法 ===

## 战斗风格 ID -> 中文标签
static func archetype_to_label(archetype: String) -> String:
	match archetype:
		"auto":
			return "挂机"
		"semi":
			return "半自动"
		"manual":
			return "手动"
		_:
			return "未知"


## 角色 ID -> 中文名(静态,只用于 UI 显示)
static func id_to_label(character_id: String) -> String:
	match character_id:
		ID_CAIXUKUN:
			return "菜虚鲲"
		ID_MALAOSHI:
			return "马老师"
		ID_DONGBEIDAOGE:
			return "东北刀哥"
		_:
			return character_id


# === 存档 / 读档 ===

## 返回当前状态的序列化数据(由 SaveManager 调用)
func get_save_data() -> Dictionary:
	var chars: Dictionary = {}
	for id in _characters.keys():
		var c: CharacterBase = _characters[id]
		chars[String(id)] = {
			"level": c.level,
			"experience": c.experience,
			"is_unlocked": c.is_unlocked,
			"weapon_id": c.weapon_id,
			"accessory_id": c.accessory_id,
			"fashion_id": c.fashion_id,
		}
	return {
		"current_id": _current_id,
		"characters": chars,
	}


## 从序列化数据恢复状态(由 SaveManager 调用)
func load_save_data(data: Dictionary) -> void:
	var raw_chars: Dictionary = data.get("characters", {})
	for id in raw_chars.keys():
		if not _characters.has(id):
			push_warning("[CharacterManager] 读档:未知角色 %s,跳过" % id)
			continue
		var c: CharacterBase = _characters[id]
		var cd: Dictionary = raw_chars[id]
		c.level = int(cd.get("level", 1))
		c.experience = int(cd.get("experience", 0))
		c.is_unlocked = bool(cd.get("is_unlocked", c.is_unlocked))
		c.weapon_id = String(cd.get("weapon_id", ""))
		c.accessory_id = String(cd.get("accessory_id", ""))
		c.fashion_id = String(cd.get("fashion_id", ""))
	var new_current: String = String(data.get("current_id", ""))
	if new_current != "" and _characters.has(new_current):
		_current_id = new_current
		character_switched.emit(StringName(new_current))
	print("[CharacterManager] 读档完成,当前角色: %s" % _current_id)
