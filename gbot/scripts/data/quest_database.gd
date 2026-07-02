extends Node
## 任务数据库(主入口)
## 数据按类型拆为 3 个文件:quest_main_data / quest_side_data / quest_challenge_data
## 任务规模:7 主线 + 8 支线 + 4 挑战 = 19 个(目标 56)
## 玩法定义参考:v0.3.2 §3.2 §七 §十一
##
## API:
##   get_quest(id) -> Quest
##   get_quests_by_country(country) -> Array
##   get_main_quests() / get_side_quests() / get_challenge_quests() -> Array
##   get_all_quest_ids() -> Array[String]

# === 引用分类型数据 ===
const _MainData := preload("res://scripts/data/quest_main_data.gd")
const _SideData := preload("res://scripts/data/quest_side_data.gd")
const _ChallengeData := preload("res://scripts/data/quest_challenge_data.gd")

# === 缓存(避免每次都 new Quest)===
var _quest_cache: Dictionary = {}


func _ready() -> void:
	_index_all()


# === 内部 ===

func _index_all() -> void:
	for key in _MainData.MAIN_QUESTS.keys():
		_quest_cache[String(key)] = Quest.from_dict(_MainData.MAIN_QUESTS[key])
	for key in _SideData.SIDE_QUESTS.keys():
		_quest_cache[String(key)] = Quest.from_dict(_SideData.SIDE_QUESTS[key])
	for key in _ChallengeData.CHALLENGE_QUESTS.keys():
		_quest_cache[String(key)] = Quest.from_dict(_ChallengeData.CHALLENGE_QUESTS[key])


# === API:查询 ===

## 按 ID 获取任务
func get_quest(quest_id: String) -> Quest:
	return _quest_cache.get(quest_id, null)


## 按国家获取任务列表
func get_quests_by_country(country: String) -> Array:
	var result: Array = []
	for q in _quest_cache.values():
		if q != null and q.country == country:
			result.append(q)
	return result


## 获取所有主线任务
func get_main_quests() -> Array:
	var result: Array = []
	for key in _MainData.MAIN_QUESTS.keys():
		var q: Quest = _quest_cache.get(String(key), null)
		if q != null:
			result.append(q)
	return result


## 获取所有支线任务
func get_side_quests() -> Array:
	var result: Array = []
	for key in _SideData.SIDE_QUESTS.keys():
		var q: Quest = _quest_cache.get(String(key), null)
		if q != null:
			result.append(q)
	return result


## 获取所有挑战任务
func get_challenge_quests() -> Array:
	var result: Array = []
	for key in _ChallengeData.CHALLENGE_QUESTS.keys():
		var q: Quest = _quest_cache.get(String(key), null)
		if q != null:
			result.append(q)
	return result


## 获取所有任务 ID
func get_all_quest_ids() -> Array[String]:
	var result: Array[String] = []
	for key in _quest_cache.keys():
		result.append(String(key))
	return result
