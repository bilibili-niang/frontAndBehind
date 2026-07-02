extends Node
## 全局对话系统(单例)
## 负责:开始对话 / 推进 / 选项 / 结束 / 事件分发
## 状态: current_dialogue_id / current_line_id / is_active
## UI 通过监听 dialogue_line / dialogue_ended 信号来更新
## 任务触发: on_enter 字段文档化(目前仅 print,后续接 QuestManager)

signal dialogue_started(npc_id: StringName)
signal dialogue_ended(npc_id: StringName)
signal dialogue_line(line_data: Dictionary)
signal dialogue_choice_made(choice_index: int, next_line_id: String)

## 当前对话树
var _current_tree = null
## 当前对话 NPC ID
var _current_npc_id: StringName = &""
## 当前行 ID
var _current_line_id: String = ""
## 是否激活
var is_active: bool = false
## 当前对话树原始 ID(用于 end 时回调)
var _current_dialog_id: StringName = &""

## 数据依赖
const DialogueDatabase = preload("res://scripts/data/dialogue_database.gd")
const NpcDatabase = preload("res://scripts/data/npc_database.gd")


func _ready() -> void:
	# 注册为全局单例(便于其他脚本查询,无需 preload)
	Engine.register_singleton("DialogueSystem", self)


## 检查是否处于对话中
func is_dialogue_active() -> bool:
	return is_active


## 获取当前对话的 NPC ID(未激活返回空)
func get_current_npc_id() -> StringName:
	return _current_npc_id


## 获取当前行数据
func get_current_line() -> Dictionary:
	if _current_tree == null:
		return {}
	return _current_tree.get_line(_current_line_id)


## 开始一段对话(用 NPC ID 自动取默认 dialog)
func start_dialogue(npc_id: StringName) -> void:
	if is_active:
		push_warning("[DialogueSystem] 已在对话中,忽略新启动: %s" % npc_id)
		return

	# 取 NPC 的 dialog_id
	if not Engine.has_singleton("NpcDatabase"):
		push_error("[DialogueSystem] NpcDatabase 未注册,无法开始对话")
		return
	var db_node: Node = Engine.get_singleton("NpcDatabase")
	if db_node == null or not db_node.has_method("get_npc"):
		push_error("[DialogueSystem] NpcDatabase 不可用")
		return
	var npc: Dictionary = db_node.get_npc(npc_id)
	if npc.is_empty():
		push_warning("[DialogueSystem] NPC 不存在: %s" % npc_id)
		return
	var dialog_id: StringName = npc.get("dialog_id", &"")
	if dialog_id == &"":
		push_warning("[DialogueSystem] NPC 无对话: %s" % npc_id)
		return
	start_dialogue_by_id(dialog_id, npc_id)


## 通过对话 ID 显式启动(可用于分支对话)
func start_dialogue_by_id(dialog_id: StringName, npc_id: StringName = &"") -> void:
	if is_active:
		push_warning("[DialogueSystem] 已在对话中,忽略新启动")
		return
	if not Engine.has_singleton("DialogueDatabase"):
		push_error("[DialogueSystem] DialogueDatabase 未注册")
		return
	var dlg_node: Node = Engine.get_singleton("DialogueDatabase")
	if dlg_node == null or not dlg_node.has_method("get_dialogue"):
		push_error("[DialogueSystem] DialogueDatabase 不可用")
		return
	var tree = dlg_node.get_dialogue(dialog_id)
	if tree == null or not tree.is_valid():
		push_warning("[DialogueSystem] 对话无效: %s" % dialog_id)
		return

	_current_tree = tree
	_current_dialog_id = dialog_id
	_current_npc_id = npc_id if npc_id != &"" else tree.npc_id
	_current_line_id = tree.start_id
	is_active = true

	# 解锁鼠标(对话时需要点选项)
	Input.set_mouse_mode(Input.MOUSE_MODE_VISIBLE)

	dialogue_started.emit(_current_npc_id)
	_show_current_line()
	print("[DialogueSystem] 对话开始: npc=%s dialog=%s" % [_current_npc_id, _current_dialog_id])


## 推进对话(进入下一句 / 选项 0 默认)
func advance() -> void:
	if not is_active:
		return
	var line: Dictionary = get_current_line()
	if line.is_empty():
		# 行不存在,结束对话
		end_dialogue()
		return

	# 有选项则不直接推进(等 choose)
	if line.has("choices") and (line["choices"] as Array).size() > 0:
		# 默认选第一个(让玩家按 E 也能推进)
		choose(0)
		return

	# 无选项,跳到 next
	var next_id: String = line.get("next", "")
	if next_id == "":
		end_dialogue()
		return
	_current_line_id = next_id
	_show_current_line()


## 选择某个选项
func choose(index: int) -> void:
	if not is_active:
		return
	var line: Dictionary = get_current_line()
	if line.is_empty():
		end_dialogue()
		return
	var choices: Array = line.get("choices", [])
	if choices.is_empty():
		push_warning("[DialogueSystem] 当前行没有选项")
		return
	if index < 0 or index >= choices.size():
		push_warning("[DialogueSystem] 选项越界: %d (0..%d)" % [index, choices.size() - 1])
		return

	var choice: Dictionary = choices[index]
	var next_id: String = choice.get("next", "")
	dialogue_choice_made.emit(index, next_id)
	print("[DialogueSystem] 选择: %d -> %s" % [index, next_id])

	if next_id == "":
		end_dialogue()
		return
	_current_line_id = next_id
	_show_current_line()


## 结束对话
func end_dialogue() -> void:
	if not is_active:
		return
	var npc_id: StringName = _current_npc_id
	_current_tree = null
	_current_line_id = ""
	is_active = false
	dialogue_ended.emit(npc_id)
	# 恢复鼠标捕获(玩家回到正常游戏)
	Input.set_mouse_mode(Input.MOUSE_MODE_CAPTURED)
	print("[DialogueSystem] 对话结束: npc=%s" % npc_id)


## 内部:推送当前行到 UI,并触发 on_enter 事件
func _show_current_line() -> void:
	var line: Dictionary = get_current_line()
	if line.is_empty():
		end_dialogue()
		return

	# 触发 on_enter 事件(目前仅 print + 文档化,后续接 QuestManager)
	var on_enter: String = line.get("on_enter", "")
	if on_enter != "":
		print("[DialogueSystem] on_enter: %s" % on_enter)
		_handle_on_enter(on_enter)

	dialogue_line.emit(line)


## 内部:处理 on_enter 事件(简化版,扩展点)
func _handle_on_enter(event_name: String) -> void:
	match event_name:
		"trigger_quest_painter", "trigger_quest_painter_intro":
			# 接 QuestManager(目前仅日志,避免循环依赖)
			print("[DialogueSystem] 任务触发(占位): %s" % event_name)
		_:
			push_warning("[DialogueSystem] 未知 on_enter 事件: %s" % event_name)