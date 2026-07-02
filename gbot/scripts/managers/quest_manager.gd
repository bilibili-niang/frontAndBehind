extends Node
## 任务管理器(全局单例)
## 负责:任务接取 / 进度更新 / 完成判定 / 奖励发放
## 注册为 autoload:QuestManager
## 玩法定义参考:v0.3.2 §3.2 §七 §十一
##
## 关键 API:
##   start_quest(id) / complete_quest(id) / update_objective(id, type, target, count)
##   register_progress(type, target_id) — 通用注册(用于非任务触发,如商店购买)
##   is_active(id) / is_completed(id) / get_active_quests() / get_completed_quests()
##
## 信号:
##   quest_started(id)
##   quest_completed(id, rewards)
##   objective_updated(quest_id, objective_index, progress, target_count)
##
## 持久化:本版本仅内存,后续可加存档

# === 信号 ===
## 任务接取时触发
signal quest_started(quest_id: String)
## 任务完成时触发(rewards 是 Dictionary)
signal quest_completed(quest_id: String, rewards: Dictionary)
## 单个目标更新时触发(进度 0->count)
signal objective_updated(quest_id: String, objective_index: int, progress: int, target_count: int)

# === 状态 ===
## 任务进度字典:quest_id -> {obj_index -> current_count}
## 示例:{"verona_painter": {0: 1, 1: 0, 2: 0}}
var quest_progress: Dictionary = {}
## 已激活任务 id 集合
var _active_quests: Dictionary = {}  # quest_id -> true
## 已完成任务 id 集合
var _completed_quests: Dictionary = {}  # quest_id -> true
## 任务数据库引用
var _db: Node = null


## 公开访问数据库的 getter(供 UI 读取)
func get_database() -> Node:
	return _db


func _ready() -> void:
	# 加载任务数据库
	_db = preload("res://scripts/data/quest_database.gd").new()
	# 注册全局单例
	Engine.register_singleton("QuestManager", self)
	print("[QuestManager] 已就绪,任务数据库加载完成")


# === API:接取 / 完成 ===

## 接取一个任务
## 失败原因(返回 false):
##   1) id 不存在
##   2) 已激活
##   3) 已完成
##   4) 前置未满足
func start_quest(quest_id: String) -> bool:
	if quest_id.is_empty():
		push_error("[QuestManager] start_quest: id 为空")
		return false
	var q: Quest = _db.get_quest(quest_id)
	if q == null:
		push_error("[QuestManager] start_quest: 任务 %s 不存在" % quest_id)
		return false
	if _active_quests.has(quest_id):
		push_warning("[QuestManager] start_quest: 任务 %s 已激活,忽略" % quest_id)
		return false
	if _completed_quests.has(quest_id):
		push_warning("[QuestManager] start_quest: 任务 %s 已完成,忽略" % quest_id)
		return false
	# 检查前置
	for prereq in q.prerequisites:
		if not _completed_quests.has(prereq):
			push_warning("[QuestManager] start_quest: 任务 %s 前置 %s 未完成" % [quest_id, prereq])
			return false
	# 激活:初始化进度(每个目标 0)
	var obj_progress: Dictionary = {}
	for i in range(q.objectives.size()):
		obj_progress[i] = 0
	quest_progress[quest_id] = obj_progress
	_active_quests[quest_id] = true
	quest_started.emit(quest_id)
	print("[QuestManager] 接取任务: %s - %s" % [quest_id, q.title])
	return true


## 直接完成任务(用于 debug / 测试 / 跳过目标检查)
## 一般情况由 update_objective 在全部目标达成时自动调用
func complete_quest(quest_id: String) -> void:
	if quest_id.is_empty():
		push_error("[QuestManager] complete_quest: id 为空")
		return
	if not _active_quests.has(quest_id):
		push_warning("[QuestManager] complete_quest: 任务 %s 未激活,忽略" % quest_id)
		return
	if _completed_quests.has(quest_id):
		push_warning("[QuestManager] complete_quest: 任务 %s 已完成,忽略" % quest_id)
		return

	var q: Quest = _db.get_quest(quest_id)
	if q == null:
		push_error("[QuestManager] complete_quest: 任务 %s 数据丢失" % quest_id)
		return

	# 标记完成
	_active_quests.erase(quest_id)
	_completed_quests[quest_id] = true

	# 发放奖励
	_grant_rewards(q)

	quest_completed.emit(quest_id, q.rewards)
	print("[QuestManager] 完成任务: %s - %s" % [quest_id, q.title])


## 更新单个目标进度
## count:本次增量(默认 +1)
## 所有目标都达成时自动 complete_quest
func update_objective(quest_id: String, objective_type: String, target_id: String, count: int = 1) -> void:
	if quest_id.is_empty() or target_id.is_empty():
		return
	if not _active_quests.has(quest_id):
		# 未激活任务不处理(避免噪声)
		return
	var q: Quest = _db.get_quest(quest_id)
	if q == null:
		return

	var obj_progress: Dictionary = quest_progress.get(quest_id, {})
	for i in range(q.objectives.size()):
		var obj: Dictionary = q.objectives[i]
		if obj.get("type", "") == objective_type and obj.get("target_id", "") == target_id:
			var cur: int = int(obj_progress.get(i, 0))
			var target: int = int(obj.get("count", 1))
			var new_val: int = min(target, cur + count)
			obj_progress[i] = new_val
			objective_updated.emit(quest_id, i, new_val, target)
			# 全部目标达成 → 完成
			_check_and_complete(quest_id, q, obj_progress)
			return


# === API:通用注册 ===

## 通用进度注册入口
## 系统其他地方触发:拾取物品 / 完成对话 / 击败敌人 / 到达地点
## 会遍历所有激活任务,匹配 objective_type + target_id
func register_progress(objective_type: String, target_id: String, count: int = 1) -> void:
	if objective_type.is_empty() or target_id.is_empty():
		return
	for quest_id in _active_quests.keys():
		var q: Quest = _db.get_quest(String(quest_id))
		if q == null:
			continue
		# 检查该任务是否有匹配目标
		var has_match := false
		for obj in q.objectives:
			if obj.get("type", "") == objective_type and obj.get("target_id", "") == target_id:
				has_match = true
				break
		if has_match:
			update_objective(String(quest_id), objective_type, target_id, count)


# === API:查询 ===

func is_active(quest_id: String) -> bool:
	return _active_quests.has(quest_id)


func is_completed(quest_id: String) -> bool:
	return _completed_quests.has(quest_id)


## 获取所有激活任务(按接取顺序)
func get_active_quests() -> Array:
	var result: Array = []
	for quest_id in _active_quests.keys():
		var q: Quest = _db.get_quest(String(quest_id))
		if q != null:
			result.append(q)
	return result


## 获取所有已完成任务 id 列表
func get_completed_quests() -> Array[String]:
	var result: Array[String] = []
	for id in _completed_quests.keys():
		result.append(String(id))
	return result


## 获取任务当前进度
## 返回 Dictionary:{obj_index -> current_count},无则返回空 Dict
func get_quest_progress(quest_id: String) -> Dictionary:
	return quest_progress.get(quest_id, {})


# === 内部 ===

## 检查所有目标是否都达成
func _check_and_complete(quest_id: String, q: Quest, obj_progress: Dictionary) -> void:
	for i in range(q.objectives.size()):
		var target: int = int(q.objectives[i].get("count", 1))
		if int(obj_progress.get(i, 0)) < target:
			return  # 有目标未达成
	complete_quest(quest_id)


## 发放任务奖励
func _grant_rewards(q: Quest) -> void:
	var rewards: Dictionary = q.rewards
	# 货币(分)
	var currency: int = int(rewards.get("currency", 0))
	if currency > 0 and Engine.has_singleton("CurrencyManager"):
		CurrencyManager.add(currency)
	# 经验(给当前出战角色)
	var xp: int = int(rewards.get("xp", 0))
	if xp > 0 and Engine.has_singleton("CharacterManager"):
		var char_id: String = CharacterManager.get_current_id()
		if not char_id.is_empty():
			CharacterManager.gain_xp(char_id, xp)
	# 物品
	var items: Array = rewards.get("items", [])
	if items.size() > 0 and Engine.has_singleton("InventoryManager"):
		for it in items:
			InventoryManager.add_item(String(it))


## 调试:重置所有任务状态
func reset_all() -> void:
	quest_progress.clear()
	_active_quests.clear()
	_completed_quests.clear()
	print("[QuestManager] 全部任务状态已重置")


# === 存档 / 读档 ===

## 返回当前状态的序列化数据(由 SaveManager 调用)
func get_save_data() -> Dictionary:
	return {
		"quest_progress": quest_progress.duplicate(true),
		"active_quests": _active_quests.duplicate(true),
		"completed_quests": _completed_quests.duplicate(true),
		"completed_count": _completed_quests.size(),
	}


## 从序列化数据恢复状态(由 SaveManager 调用)
func load_save_data(data: Dictionary) -> void:
	quest_progress.clear()
	_active_quests.clear()
	_completed_quests.clear()
	var prog: Dictionary = data.get("quest_progress", {})
	for qid in prog.keys():
		quest_progress[qid] = (prog[qid] as Dictionary).duplicate(true)
	var active: Dictionary = data.get("active_quests", {})
	for qid in active.keys():
		_active_quests[qid] = true
	var completed: Dictionary = data.get("completed_quests", {})
	for qid in completed.keys():
		_completed_quests[qid] = true
	print("[QuestManager] 读档完成,完成 %d 个任务" % _completed_quests.size())
