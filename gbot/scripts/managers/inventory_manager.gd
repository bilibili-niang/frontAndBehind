extends Node
## 收集管理器(InventoryManager / 单例)
## 负责 4 类物品的收集状态跟踪、进度查询
## 数据结构:collected_items: Dictionary[String, bool]
## 注意:Godot Dictionary 用 String key 模拟 String 字典

## 4 个分类常量(与 ItemDatabases 保持一致)
const CATEGORY_SOUVENIR := "souvenir"
const CATEGORY_PHOTO := "photo"
const CATEGORY_FOOD := "food"
const CATEGORY_DIARY := "diary"

const CATEGORIES: Array[String] = [
	CATEGORY_SOUVENIR,
	CATEGORY_PHOTO,
	CATEGORY_FOOD,
	CATEGORY_DIARY,
]

## 物品已收集字典:item_id -> true
## 未收集的不出现在 dict 中(节省空间)
var collected_items: Dictionary = {}

## 物品收集信号
## 参数:item_id, category
signal item_collected(item_id: String, category: String)

## 某分类完成信号(全部收集完毕)
## 参数:category
signal category_completed(category: String)

## 引用物品数据库(避免硬编码)
var _db: Node = null


func _ready() -> void:
	# 注册为全局单例
	Engine.register_singleton("InventoryManager", self)
	# 加载数据库
	_db = preload("res://scripts/data/item_databases.gd").new()
	# 调试日志
	print("[InventoryManager] 初始化完成,4 类收集系统就绪")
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
	else:
		push_warning("[InventoryManager.Test] 加载可颂 .tres 失败")
	# === 临时测试结束 ===


## 添加一个物品到收集册
## 已存在则跳过(去重),不存在则标记并发送信号
func add_item(item_id: String) -> void:
	if item_id.is_empty():
		push_error("[InventoryManager] add_item: item_id 为空")
		return
	# 已收集则跳过
	if has_item(item_id):
		return
	# 查询分类
	var category: String = _db.get_category_by_id(item_id)
	if category.is_empty():
		push_warning("[InventoryManager] 未识别的物品 id: %s" % item_id)
		return
	# 标记已收集
	collected_items[item_id] = true
	print("[InventoryManager] 收集: %s (%s)" % [item_id, category])
	item_collected.emit(item_id, category)
	# 检查分类是否全部完成
	_check_category_complete(category)


## 检查是否已收集
func has_item(item_id: String) -> bool:
	return collected_items.get(item_id, false) == true


## 获取某分类已收集数量
func get_collected_count(category: String) -> int:
	if _db == null:
		return 0
	var count: int = 0
	for item in _db.get_items_by_type(category):
		if has_item(item.get("id", "")):
			count += 1
	return count


## 获取某分类总物品数
func get_total_count(category: String) -> int:
	if _db == null:
		return 0
	return _db.count_by_type(category)


## 获取收集进度(0.0-1.0)
func get_progress(category: String) -> float:
	var total: int = get_total_count(category)
	if total <= 0:
		return 0.0
	return float(get_collected_count(category)) / float(total)


## 内部:检查分类完成度
func _check_category_complete(category: String) -> void:
	if get_progress(category) >= 1.0:
		category_completed.emit(category)
		print("[InventoryManager] 分类 %s 已全部收集!" % category)


## 调试:重置所有收集状态
func reset_all() -> void:
	collected_items.clear()
	print("[InventoryManager] 收集状态已重置")


# === 存档 / 读档 ===

## 返回当前状态的序列化数据(由 SaveManager 调用)
## collected_items 是 Dictionary<category:String, Array[String]>
func get_save_data() -> Dictionary:
	var total: int = 0
	for cat in collected_items.keys():
		total += (collected_items[cat] as Array).size()
	return {
		"collected_items": collected_items.duplicate(true),
		"total_collected": total,
	}


## 从序列化数据恢复状态(由 SaveManager 调用)
func load_save_data(data: Dictionary) -> void:
	collected_items.clear()
	var raw: Dictionary = data.get("collected_items", {})
	for cat in raw.keys():
		collected_items[cat] = (raw[cat] as Array).duplicate()
	# 触发一次刷新(让 UI 重新计算进度)
	for cat in collected_items.keys():
		_check_category_complete(cat)
	print("[InventoryManager] 读档完成,共 %d 件" % get_all_collected_ids().size())


## 调试:获取所有已收集物品 id
func get_all_collected_ids() -> Array[String]:
	var result: Array[String] = []
	for key in collected_items.keys():
		result.append(String(key))
	return result
