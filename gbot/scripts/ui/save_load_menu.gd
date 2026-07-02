extends CanvasLayer
## 存档 / 读档菜单
## 5 存档槽列表 + 模式切换(存档 / 读档)+ 操作按钮
## 通过 process_mode = ALWAYS 让暂停时也能用
## 由 HomeBaseMenu 的"存档"按钮 / PauseMenu 的"快速保存"打开

const TITLE := "存档 / 读档"

@onready var _panel: Panel = $Panel
@onready var _title: Label = $Panel/Margin/VBox/Title
@onready var _mode_tabs: HBoxContainer = $Panel/Margin/VBox/ModeTabs
@onready var _save_tab: Button = $Panel/Margin/VBox/ModeTabs/SaveTab
@onready var _load_tab: Button = $Panel/Margin/VBox/ModeTabs/LoadTab
@onready var _slot_list: VBoxContainer = $Panel/Margin/VBox/SlotList
@onready var _hint_label: Label = $Panel/Margin/VBox/HintLabel
@onready var _close_button: Button = $Panel/Margin/VBox/CloseButton

# 当前模式:0 = 存档,1 = 读档
var _mode: int = 0
# 当前选中的槽位
var _selected_slot: int = -1
# 5 个槽位按钮缓存
var _slot_buttons: Array[Button] = []


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	visible = false
	# 信号
	if Engine.has_singleton("SaveManager"):
		SaveManager.save_completed.connect(_on_save_completed)
		SaveManager.load_completed.connect(_on_load_completed)
		SaveManager.save_failed.connect(_on_save_failed)
	_save_tab.pressed.connect(_on_save_tab_pressed)
	_load_tab.pressed.connect(_on_load_tab_pressed)
	_close_button.pressed.connect(close)
	# 动态创建 5 个槽位按钮
	_build_slot_buttons()
	_refresh_slot_list()


func _input(event: InputEvent) -> void:
	if not visible:
		return
	if event.is_action_pressed("ui_cancel"):
		close()
		get_viewport().set_input_as_handled()


func open(mode: int = 0) -> void:
	visible = true
	_mode = mode
	_refresh_slot_list()


func close() -> void:
	visible = false


func _on_save_tab_pressed() -> void:
	_mode = 0
	_refresh_slot_list()


func _on_load_tab_pressed() -> void:
	_mode = 1
	_refresh_slot_list()


# === 槽位 UI ===

func _build_slot_buttons() -> void:
	for child in _slot_list.get_children():
		child.queue_free()
	_slot_buttons.clear()
	for i in range(5):
		var btn := Button.new()
		btn.custom_minimum_size = Vector2(0, 60)
		btn.text = "槽位 %d (空)" % i
		btn.alignment = HORIZONTAL_ALIGNMENT_LEFT
		btn.pressed.connect(_on_slot_button_pressed.bind(i))
		_slot_list.add_child(btn)
		_slot_buttons.append(btn)


func _refresh_slot_list() -> void:
	if not Engine.has_singleton("SaveManager"):
		_hint_label.text = "SaveManager 未注册"
		return
	var infos: Array = SaveManager.get_all_slots_info()
	for i in range(_slot_buttons.size()):
		var btn: Button = _slot_buttons[i]
		var info: Dictionary = infos[i] if i < infos.size() else {"exists": false}
		if not info.get("exists", false):
			btn.text = "[槽位 %d] 空" % i
		else:
			var ts: int = int(info.get("timestamp", 0))
			var summary: Dictionary = info.get("summary", {})
			var money: float = float(summary.get("currency_yuan", 0.0))
			var lv: int = int(summary.get("current_level", 1))
			var char_id: String = String(summary.get("current_character", ""))
			var quests: int = int(summary.get("completed_quests", 0))
			var date_str: String = Time.get_datetime_string_from_unix_time(ts) if ts > 0 else "?"
			btn.text = "[槽位 %d] %s | Lv.%d %s | ¥%.0f | 任务 %d" % [
				i, date_str, lv, char_id, money, quests
			]
		btn.disabled = (_mode == 1) and not info.get("exists", false)
	# 高亮当前模式 tab
	_save_tab.button_pressed = (_mode == 0)
	_load_tab.button_pressed = (_mode == 1)
	_hint_label.text = "点击槽位%s" % ["存档(覆盖)" if _mode == 0 else "读档(覆盖当前进度)"]


func _on_slot_button_pressed(slot: int) -> void:
	_selected_slot = slot
	if not Engine.has_singleton("SaveManager"):
		return
	if _mode == 0:
		# 存档
		if SaveManager.save_to_slot(slot):
			_hint_label.text = "已保存到槽位 %d" % slot
		else:
			_hint_label.text = "保存失败"
	elif _mode == 1:
		# 读档
		if SaveManager.load_from_slot(slot):
			_hint_label.text = "已从槽位 %d 读档" % slot
			# 读档后自动关闭
			get_tree().create_timer(0.6).timeout.connect(close)
		else:
			_hint_label.text = "读档失败"
	_refresh_slot_list()


func _on_save_completed(slot: int, _data: Dictionary) -> void:
	print("[SaveLoadMenu] 保存完成:槽位 %d" % slot)


func _on_load_completed(slot: int, _data: Dictionary) -> void:
	print("[SaveLoadMenu] 读档完成:槽位 %d" % slot)


func _on_save_failed(slot: int, reason: String) -> void:
	_hint_label.text = "保存失败[%d]:%s" % [slot, reason]
	push_warning("[SaveLoadMenu] 保存失败: %s" % reason)