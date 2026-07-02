extends RefCounted
## 对话树数据结构
## 单行对话 + 选项 + 跳转关系
## 使用 Dictionary 表达(便于序列化 + JSON 导出)
## 一个 DialogueTree 由 lines[] 组成,每行有 id/speaker/text/choices/next/condition

class_name DialogueTree

## 单行对话数据(结构化)
## {
##   "id": "verron_intro",
##   "speaker_id": &"verron",
##   "text": "啊,远道而来的旅行者!",
##   "choices": [   # 可选,选项列表
##     {"text": "好的,谢谢", "next": "verron_buy"},
##     {"text": "不必了", "next": "verron_q"}
##   ],
##   "next": "verron_q",  # 没有 choices 时使用,直接跳到下一句
##   "condition": "has_quest_painter",  # 可选,跳转条件(QuestManager 查询)
##   "on_enter": "trigger_quest_painter",  # 可选,进入此句时触发事件
## }
var lines: Array = []

## 起始句 ID(进入对话时跳到这)
var start_id: String = ""

## 关联 NPC ID
var npc_id: StringName = &""

## 索引: id -> line dict(_ready / load 时构建)
var _index: Dictionary = {}


## 构造函数(lines + start_id + npc_id)
func _init(p_lines: Array = [], p_start_id: String = "", p_npc_id: StringName = &"") -> void:
	lines = p_lines
	start_id = p_start_id
	npc_id = p_npc_id
	_build_index()


## 构建 ID 索引(供 O(1) 查询)
func _build_index() -> void:
	_index.clear()
	for line in lines:
		var lid: String = line.get("id", "")
		if lid == "":
			push_warning("[DialogueTree] 对话行缺少 id,跳过")
			continue
		if _index.has(lid):
			push_warning("[DialogueTree] 重复对话行 id: %s" % lid)
			continue
		_index[lid] = line


## 通过 ID 获取单行数据(找不到返回空字典)
func get_line(id: String) -> Dictionary:
	return _index.get(id, {})


## 检查对话树是否有效(有起始句 + 至少 1 行)
func is_valid() -> bool:
	if lines.is_empty():
		return false
	if start_id == "":
		return false
	return _index.has(start_id)


## 获取起始句
func get_start_line() -> Dictionary:
	return get_line(start_id)