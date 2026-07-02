extends ItemBase
## 日记条目(Diary Entry)
## 触发型记录,任务完成 / 景点发现 / NPC 对话时触发
## 已确认长度:2-4 句

class_name DiaryEntry

## 日记正文(2-4 句)
@export var content: String = ""
## 触发类型:"location" / "npc" / "quest"
@export var trigger_type: String = "location"


func get_category() -> String:
	return "diary"
