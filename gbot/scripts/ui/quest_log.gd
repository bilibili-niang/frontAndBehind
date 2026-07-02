extends CanvasLayer
## 任务日志(完整列表,L 键打开)
## 3 个 Tab:主线 / 支线 / 挑战,每条任务卡片显示状态 + 接取按钮

@onready var _root: Control = $Root
@onready var _main_list: VBoxContainer = $Root/Panel/MarginContainer/VBoxContainer/TabContainer/MainList/MainListVBox
@onready var _side_list: VBoxContainer = $Root/Panel/MarginContainer/VBoxContainer/TabContainer/SideList/SideListVBox
@onready var _challenge_list: VBoxContainer = $Root/Panel/MarginContainer/VBoxContainer/TabContainer/ChallengeList/ChallengeListVBox
@onready var _close_btn: Button = $Root/Panel/MarginContainer/VBoxContainer/HBoxContainer/CloseButton
@onready var _status_label: Label = $Root/Panel/MarginContainer/VBoxContainer/HBoxContainer/StatusLabel


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	_root.visible = false
	_close_btn.pressed.connect(_on_close_pressed)
	await get_tree().process_frame
	if Engine.has_singleton("QuestManager"):
		QuestManager.quest_started.connect(_refresh_all)
		QuestManager.quest_completed.connect(_on_quest_completed)
		_refresh_all()
	else:
		push_warning("[QuestLog] QuestManager 未注册")


func _unhandled_input(event: InputEvent) -> void:
	if not (event is InputEventKey and event.pressed and not event.echo):
		return
	if event.keycode == KEY_L:
		_toggle()
	elif event.keycode == KEY_ESCAPE and _root.visible:
		_root.visible = false
		get_viewport().set_input_as_handled()


# === 显示控制 ===

func _toggle() -> void:
	_root.visible = not _root.visible
	if _root.visible:
		_refresh_all()


func _on_close_pressed() -> void:
	_root.visible = false


# === 刷新逻辑 ===

func _refresh_all() -> void:
	var db := _db()
	if db == null:
		return
	_fill_list(_main_list, db.get_main_quests())
	_fill_list(_side_list, db.get_side_quests())
	_fill_list(_challenge_list, db.get_challenge_quests())
	_refresh_status_label()


func _fill_list(container: VBoxContainer, quests: Array) -> void:
	for child in container.get_children():
		child.queue_free()
	var sorted: Array = quests.duplicate()
	sorted.sort_custom(func(a, b): return a.id < b.id)
	for q in sorted:
		container.add_child(_build_card(q))


func _build_card(q: Quest) -> Control:
	# 卡片根
	var card := PanelContainer.new()
	card.custom_minimum_size = Vector2(0, 80)
	var margin := MarginContainer.new()
	margin.add_theme_constant_override("margin_left", 10)
	margin.add_theme_constant_override("margin_top", 8)
	margin.add_theme_constant_override("margin_right", 10)
	margin.add_theme_constant_override("margin_bottom", 8)
	card.add_child(margin)
	var vbox := VBoxContainer.new()
	vbox.add_theme_constant_override("separation", 4)
	margin.add_child(vbox)
	# 标题行
	var status := _get_status(q.id)
	vbox.add_child(_build_title_row(q, status))
	# 描述
	var desc := Label.new()
	desc.text = q.description
	desc.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	desc.add_theme_font_size_override("font_size", 12)
	desc.modulate = Color(0.85, 0.85, 0.85)
	vbox.add_child(desc)
	# 进度(进行中)
	if status == "active":
		vbox.add_child(_build_progress_label(q))
	# 按钮
	var btn := Button.new()
	btn.text = _button_text(status, q)
	btn.disabled = (status == "completed") or (status == "active") or (status == "available" and not _can_accept(q))
	btn.pressed.connect(_on_card_button_pressed.bind(q))
	vbox.add_child(btn)
	return card


func _build_title_row(q: Quest, status: String) -> HBoxContainer:
	var hbox := HBoxContainer.new()
	hbox.add_theme_constant_override("separation", 8)
	var title := Label.new()
	title.text = "[%s] %s" % [_type_to_label(q.quest_type), q.title]
	title.add_theme_font_size_override("font_size", 16)
	if status == "active":
		title.modulate = Color(1.0, 0.85, 0.4)
	elif status == "completed":
		title.modulate = Color(0.5, 1.0, 0.5)
	hbox.add_child(title)
	var spacer := Control.new()
	spacer.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	hbox.add_child(spacer)
	var status_lbl := Label.new()
	status_lbl.text = _status_label(status)
	status_lbl.add_theme_font_size_override("font_size", 12)
	hbox.add_child(status_lbl)
	return hbox


func _build_progress_label(q: Quest) -> Label:
	var progress: Dictionary = QuestManager.get_quest_progress(q.id)
	var obj_text := ""
	for i in range(q.objectives.size()):
		var obj: Dictionary = q.objectives[i]
		var target: int = int(obj.get("count", 1))
		var cur: int = int(progress.get(i, 0))
		obj_text += "%s(%s): %d/%d  " % [obj.get("target_id", ""), obj.get("type", ""), cur, target]
	var lbl := Label.new()
	lbl.text = obj_text
	lbl.add_theme_font_size_override("font_size", 11)
	lbl.modulate = Color(0.7, 0.7, 1.0)
	return lbl


# === 状态判定 ===

func _get_status(quest_id: String) -> String:
	if QuestManager.is_completed(quest_id):
		return "completed"
	if QuestManager.is_active(quest_id):
		return "active"
	return "available"


func _can_accept(q: Quest) -> bool:
	for prereq in q.prerequisites:
		if not QuestManager.is_completed(prereq):
			return false
	return true


func _button_text(status: String, q: Quest) -> String:
	match status:
		"available":
			return "可接取" if _can_accept(q) else "前置未完成"
		"active":
			return "进行中"
		"completed":
			return "已完成"
		_:
			return ""


func _status_label(status: String) -> String:
	match status:
		"available":
			return "可接"
		"active":
			return "进行中"
		"completed":
			return "已完成"
		_:
			return status


func _type_to_label(t: int) -> String:
	match t:
		Quest.QuestType.MAIN:
			return "主线"
		Quest.QuestType.SIDE:
			return "支线"
		Quest.QuestType.CHALLENGE:
			return "挑战"
		_:
			return "未知"


# === 状态栏 ===

func _refresh_status_label() -> void:
	var active_count: int = QuestManager.get_active_quests().size()
	var completed_count: int = QuestManager.get_completed_quests().size()
	_status_label.text = "进行中:%d  已完成:%d" % [active_count, completed_count]


# === 信号回调 ===

func _on_quest_completed(_quest_id: String, _rewards: Dictionary) -> void:
	if _root.visible:
		_refresh_all()


func _on_card_button_pressed(q: Quest) -> void:
	if q == null:
		return
	if QuestManager.is_active(q.id) or QuestManager.is_completed(q.id):
		return
	if not _can_accept(q):
		return
	if QuestManager.start_quest(q.id):
		_refresh_all()


# === 工具 ===

func _db() -> Node:
	if not Engine.has_singleton("QuestManager"):
		return null
	return QuestManager.get_database()
