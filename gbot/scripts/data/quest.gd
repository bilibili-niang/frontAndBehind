extends Resource
class_name Quest
## 任务数据资源(单条任务)
## 任务类型:main 主线 / side 支线 / challenge 挑战
## 目标类型(暂定 4 种):collect 收集 / talk 对话 / defeat 击败 / visit 造访
## 奖励字段(可空):currency(分)/ xp(经验)/ items(物品 id 数组)
## prerequisites:前置任务 id 列表(全部完成才可接)

# === 任务类型枚举 ===
enum QuestType { MAIN, SIDE, CHALLENGE }
# === 目标类型常量 ===
const OBJ_COLLECT := "collect"
const OBJ_TALK := "talk"
const OBJ_DEFEAT := "defeat"
const OBJ_VISIT := "visit"

# === 字段 ===
@export var id: String = ""
@export var title: String = ""
@export var description: String = ""
@export var country: String = ""
@export var quest_type: int = QuestType.MAIN
## 目标列表:[{type, target_id, count}]
@export var objectives: Array[Dictionary] = []
## 奖励:{currency: int(分), xp: int, items: Array[String]}
@export var rewards: Dictionary = {}
## 前置任务 id 列表
@export var prerequisites: Array[String] = []


## 获取任务类型字符串(main / side / challenge)
func get_type_str() -> String:
	match quest_type:
		QuestType.MAIN:
			return "main"
		QuestType.SIDE:
			return "side"
		QuestType.CHALLENGE:
			return "challenge"
		_:
			return "unknown"


## 从 Dictionary 构造(供 quest_database 使用)
static func from_dict(data: Dictionary) -> Quest:
	var q := Quest.new()
	q.id = String(data.get("id", ""))
	q.title = String(data.get("title", ""))
	q.description = String(data.get("description", ""))
	q.country = String(data.get("country", ""))
	q.quest_type = _parse_type(String(data.get("type", "main")))
	# objectives
	for obj in data.get("objectives", []):
		q.objectives.append({
			"type": String(obj.get("type", "")),
			"target_id": String(obj.get("target_id", "")),
			"count": int(obj.get("count", 1)),
		})
	# rewards
	var raw_rewards: Dictionary = data.get("rewards", {})
	q.rewards["currency"] = int(raw_rewards.get("currency", 0))
	q.rewards["xp"] = int(raw_rewards.get("xp", 0))
	var items_raw = raw_rewards.get("items", [])
	var items: Array[String] = []
	for it in items_raw:
		items.append(String(it))
	q.rewards["items"] = items
	# prerequisites
	for prereq in data.get("prerequisites", []):
		q.prerequisites.append(String(prereq))
	return q


static func _parse_type(t: String) -> int:
	match t:
		"main":
			return QuestType.MAIN
		"side":
			return QuestType.SIDE
		"challenge":
			return QuestType.CHALLENGE
		_:
			return QuestType.MAIN
