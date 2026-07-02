extends Node
## 大本营管理器(全局单例)
## 负责:大本营等级 / 已购家具 / 已放置家具 / 装饰布置
## 注册为 autoload:HomeBaseManager
## 参考:玩法定义 v0.3.2 §3.5 大本营升级

# === 信号 ===
## 等级变化时触发(new_level)
signal level_changed(new_level: int)
## 家具购买成功时触发
signal furniture_bought(furniture_id: String)
## 家具被放置到场景时触发
signal furniture_placed(furniture_id: String, position: Vector3)
## 装饰布置时触发
signal decoration_set(decoration_id: String, position: Vector3)

# === 等级常量 ===
const MIN_LEVEL: int = 1
const MAX_LEVEL: int = 5

# === 状态 ===
## 当前大本营等级(1-5)
var _level: int = 1
## 已购但未放置的家具 id 列表
var _owned_furniture: Array[String] = []
## 已放置的家具:{id, position(Vector3)}
var _placed_furniture: Array[Dictionary] = []
## 已设置的装饰:{id, position(Vector3)}
var _placed_decorations: Array[Dictionary] = []

# 引用数据库(单例内只 new 一次)
const FurnitureDatabaseScript := preload("res://scripts/data/furniture_database.gd")
static var _db_instance: RefCounted = null

# 引用价格库(单例内只 new 一次)
const PriceDatabaseScript := preload("res://scripts/data/prices.gd")
static var _prices_instance: RefCounted = null


func _ready() -> void:
	# 注册全局单例
	Engine.register_singleton("HomeBaseManager", self)
	print("[HomeBaseManager] 初始化完成,初始等级: Lv.%d" % _level)


# === 静态实例访问 ===
static func get_db() -> RefCounted:
	if _db_instance == null:
		_db_instance = FurnitureDatabaseScript.new()
	return _db_instance


static func get_prices() -> RefCounted:
	if _prices_instance == null:
		_prices_instance = PriceDatabaseScript.new()
	return _prices_instance


# === 等级 API ===

## 获取当前等级
func get_level() -> int:
	return _level


## 检查等级是否允许(范围)
func _is_valid_level(level: int) -> bool:
	return level >= MIN_LEVEL and level <= MAX_LEVEL


## 升级到下一级
## 消耗 currency(由 prices.HOME_UPGRADE_COST 查),成功返回 true
## 失败(余额不足 / 已顶级)返回 false,不修改状态
func upgrade_level() -> bool:
	var next_level: int = _level + 1
	if not _is_valid_level(next_level):
		push_warning("[HomeBaseManager] 已是顶级 Lv.%d,无法升级" % _level)
		return false
	var cost_cents: int = get_prices().get_home_upgrade_cost(next_level)
	if cost_cents <= 0:
		push_error("[HomeBaseManager] 升级价格无效: 目标 Lv.%d" % next_level)
		return false
	if not Engine.has_singleton("CurrencyManager"):
		push_error("[HomeBaseManager] CurrencyManager 未注册")
		return false
	if not CurrencyManager.has_enough(cost_cents):
		print("[HomeBaseManager] 升级 Lv.%d 失败: 余额不足,需要 %d 分" % [next_level, cost_cents])
		return false
	if not CurrencyManager.spend(cost_cents):
		return false
	_level = next_level
	level_changed.emit(_level)
	print("[HomeBaseManager] 升级成功! Lv.%d (-%d 分)" % [_level, cost_cents])
	return true


# === 家具 API ===

## 购买家具
## 扣货币 + 加入已购列表 + 触发信号
## 失败(余额不足 / id 无效 / 已购)返回 false
func buy_furniture(furniture_id: String) -> bool:
	if furniture_id.is_empty():
		push_error("[HomeBaseManager] buy_furniture: id 为空")
		return false
	if _owned_furniture.has(furniture_id):
		print("[HomeBaseManager] 家具 %s 已购买" % furniture_id)
		return false
	var f: Variant = get_db().get_furniture(furniture_id)
	if f == null:
		push_error("[HomeBaseManager] 家具 %s 不存在" % furniture_id)
		return false
	var price_cents: int = f.price_cents
	if price_cents <= 0:
		push_warning("[HomeBaseManager] 家具 %s 价格为 0,跳过扣款" % furniture_id)
	else:
		if not Engine.has_singleton("CurrencyManager"):
			push_error("[HomeBaseManager] CurrencyManager 未注册")
			return false
		if not CurrencyManager.has_enough(price_cents):
			print("[HomeBaseManager] 余额不足,无法购买 %s (需要 %d 分)" % [furniture_id, price_cents])
			return false
		if not CurrencyManager.spend(price_cents):
			return false
	_owned_furniture.append(furniture_id)
	furniture_bought.emit(furniture_id)
	print("[HomeBaseManager] 购买家具: %s (-%d 分)" % [furniture_id, price_cents])
	return true


## 获取已购家具列表(id 数组)
func get_owned_furniture() -> Array[String]:
	var result: Array[String] = []
	for id in _owned_furniture:
		result.append(id)
	return result


## 检查家具是否已购
func has_furniture(furniture_id: String) -> bool:
	return _owned_furniture.has(furniture_id)


## 放置家具到场景
## 将已购家具放置到指定位置,记录到 _placed_furniture
## furniture_id 必须已购才允许放置
func place_furniture(furniture_id: String, position: Vector3) -> bool:
	if not has_furniture(furniture_id):
		push_warning("[HomeBaseManager] 家具 %s 未购,无法放置" % furniture_id)
		return false
	# 检查是否已放置,如果是则更新位置
	for entry in _placed_furniture:
		if entry.get("id", "") == furniture_id:
			entry["position"] = position
			furniture_placed.emit(furniture_id, position)
			print("[HomeBaseManager] 移动家具: %s -> %s" % [furniture_id, position])
			return true
	var entry: Dictionary = {"id": furniture_id, "position": position}
	_placed_furniture.append(entry)
	furniture_placed.emit(furniture_id, position)
	print("[HomeBaseManager] 放置家具: %s @ %s" % [furniture_id, position])
	return true


## 获取已放置家具列表(id + position)
func get_placed_furniture() -> Array[Dictionary]:
	return _placed_furniture


# === 装饰 API ===

## 放置装饰到场景
func set_decoration(decoration_id: String, position: Vector3) -> void:
	var entry: Dictionary = {"id": decoration_id, "position": position}
	_placed_decorations.append(entry)
	decoration_set.emit(decoration_id, position)
	print("[HomeBaseManager] 设置装饰: %s @ %s" % [decoration_id, position])


## 获取已放置装饰列表
func get_placed_decorations() -> Array[Dictionary]:
	return _placed_decorations


# === 调试 ===

## 重置所有状态(调试用)
func reset_all() -> void:
	_level = 1
	_owned_furniture.clear()
	_placed_furniture.clear()
	_placed_decorations.clear()
	print("[HomeBaseManager] 状态已重置")


# === 存档 / 读档 ===

## 返回当前状态的序列化数据(由 SaveManager 调用)
func get_save_data() -> Dictionary:
	return {
		"level": _level,
		"owned_furniture": _owned_furniture.duplicate(),
		"placed_furniture": _placed_furniture.duplicate(true),
		"placed_decorations": _placed_decorations.duplicate(true),
	}


## 从序列化数据恢复状态(由 SaveManager 调用)
func load_save_data(data: Dictionary) -> void:
	var new_level: int = int(data.get("level", 1))
	if not _is_valid_level(new_level):
		new_level = 1
	_level = new_level
	_owned_furniture.clear()
	for fid in (data.get("owned_furniture", []) as Array):
		_owned_furniture.append(String(fid))
	_placed_furniture.clear()
	for entry in (data.get("placed_furniture", []) as Array):
		_placed_furniture.append((entry as Dictionary).duplicate(true))
	_placed_decorations.clear()
	for entry in (data.get("placed_decorations", []) as Array):
		_placed_decorations.append((entry as Dictionary).duplicate(true))
	level_changed.emit(_level)
	print("[HomeBaseManager] 读档完成,Lv.%d,家具 %d 件" % [_level, _owned_furniture.size()])
