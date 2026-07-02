extends CanvasLayer
## 任务追踪 HUD(屏幕右上角 / 顶部)
## 显示当前激活任务(最多 3 个)+ 进度文字
## 默认隐藏,按 J 键切换显示 / 隐藏
## 监听 QuestManager.quest_started / quest_completed / objective_updated 自动刷新

# === 节点引用 ===
@onready var _panel: PanelContainer = $Panel
@onready var _container: VBoxContainer = $Panel/MarginContainer/QuestList
@onready var _title_label: Label = $Panel/MarginContainer/TitleLabel

# === 配置 ===
const MAX_DISPLAY: int = 3  # 最多显示 3 个任务
const HIDE_OFFSET: Vector2 = Vector2(400, 0)  # 隐藏时向右平移
const SHOW_OFFSET: Vector2 = Vector2.ZERO


func _ready() -> void:
	# 暂停时仍能操作(任务弹窗需要)
	process_mode = Node.PROCESS_MODE_ALWAYS
	# 默认隐藏
	_visible(false)
	# 等管理节点就绪后连接信号
	await get_tree().process_frame
	if Engine.has_singleton("QuestManager"):
		QuestManager.quest_started.connect(_on_quest_started)
		QuestManager.quest_completed.connect(_on_quest_completed)
		QuestManager.objective_updated.connect(_on_objective_updated)
		_refresh_all()
	else:
		push_warning("[QuestHud] QuestManager 未注册")


func _unhandled_input(event: InputEvent) -> void:
	# J 键切换显示
	if event is InputEventKey and event.pressed and not event.echo:
		if event.keycode == KEY_J:
			_toggle_visibility()


# === 显示控制 ===

func _toggle_visibility() -> void:
	_panel.visible = not _panel.visible
	# 隐藏时把 input 屏蔽,避免挡住鼠标点击
	_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE if _panel.visible else Control.MOUSE_FILTER_STOP


func _visible(show: bool) -> void:
	_panel.visible = show


# === 刷新逻辑 ===

## 重新构建整个列表
func _refresh_all() -> void:
	_clear_rows()
	if not Engine.has_singleton("QuestManager"):
		return
	var active: Array = QuestManager.get_active_quests()
	var display_count: int = min(active.size(), MAX_DISPLAY)
	for i in range(display_count):
		var q: Quest = active[i]
		_add_quest_row(q, i)
	# 标题显示任务数
	_title_label.text = "任务追踪 (%d)" % active.size()


## 清空所有行
func _clear_rows() -> void:
	for child in _container.get_children():
		child.queue_free()


## 添加一个任务行
func _add_quest_row(q: Quest, _index: int) -> void:
	if q == null:
		return
	var box := VBoxContainer.new()
	box.custom_minimum_size = Vector2(360, 0)
	box.add_theme_constant_override("separation", 4)

	# 任务标题
	var title := Label.new()
	title.text = "[%s] %s" % [q.get_type_str().to_upper(), q.title]
	title.add_theme_font_size_override("font_size", 14)
	box.add_child(title)

	# 每个目标一行
	var progress: Dictionary = QuestManager.get_quest_progress(q.id)
	for i in range(q.objectives.size()):
		var obj: Dictionary = q.objectives[i]
		var target: int = int(obj.get("count", 1))
		var cur: int = int(progress.get(i, 0))
		var label := Label.new()
		label.text = "  - %s %s: %d / %d" % [_type_label(obj.get("type", "")), obj.get("target_id", ""), cur, target]
		label.add_theme_font_size_override("font_size", 12)
		box.add_child(label)
	_container.add_child(box)


## 目标类型 -> 中文标签
func _type_label(t: String) -> String:
	match t:
		Quest.OBJ_COLLECT:
			return "收集"
		Quest.OBJ_TALK:
			return "对话"
		Quest.OBJ_DEFEAT:
			return "击败"
		Quest.OBJ_VISIT:
			return "造访"
		_:
			return t


# === 信号回调 ===

func _on_quest_started(_quest_id: String) -> void:
	_refresh_all()
	# 接取新任务时自动显示 HUD
	if not _panel.visible:
		_toggle_visibility()


func _on_quest_completed(_quest_id: String, _rewards: Dictionary) -> void:
	_refresh_all()


func _on_objective_updated(quest_id: String, _obj_index: int, _progress: int, _target_count: int) -> void:
	# 只刷新该任务的行(简化:全量刷新)
	_refresh_row_only(quest_id)


## 刷新单个任务行(避免全量重建闪烁)
func _refresh_row_only(quest_id: String) -> void:
	if not Engine.has_singleton("QuestManager"):
		return
	_clear_rows()
	_refresh_all()
