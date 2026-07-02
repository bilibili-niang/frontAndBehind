extends CanvasLayer
## 对话框 UI(屏幕底部)
## 监听 DialogueSystem 信号更新内容
## 显示:说话者名字(用 NPC visual_color)+ 对话文字 + 选项按钮
## 操作:
##   - 按 E 或 空格:推进对话
##   - 选项按钮:点击选择

@onready var panel: Panel = $DialogueBox/Panel
@onready var speaker_label: Label = $DialogueBox/Panel/Margin/VBox/SpeakerLabel
@onready var text_label: RichTextLabel = $DialogueBox/Panel/Margin/VBox/TextLabel
@onready var choices_container: VBoxContainer = $DialogueBox/Panel/Margin/VBox/ChoicesContainer
@onready var advance_hint: Label = $DialogueBox/Panel/Margin/VBox/AdvanceHint

## 是否启用打字机效果(默认 true)
@export var typewriter_enabled: bool = true
## 打字机速度(字符/秒)
@export var typewriter_speed: float = 30.0

## 打字机状态
var _full_text: String = ""
var _displayed_text: String = ""
var _type_timer: float = 0.0
var _is_typing: bool = false
## 当前选项按钮列表
var _choice_buttons: Array = []
## 是否激活显示
var _is_visible: bool = false


func _ready() -> void:
	hide()
	# 监听 DialogueSystem 信号
	if Engine.has_singleton("DialogueSystem"):
		DialogueSystem.dialogue_started.connect(_on_dialogue_started)
		DialogueSystem.dialogue_line.connect(_on_dialogue_line)
		DialogueSystem.dialogue_ended.connect(_on_dialogue_ended)


func _process(delta: float) -> void:
	if not _is_visible:
		return
	if not _is_typing:
		return
	# 打字机推进
	_type_timer += delta
	var target_count: int = int(_type_timer * typewriter_speed)
	if target_count >= _full_text.length():
		_finish_typing()
		return
	_displayed_text = _full_text.substr(0, target_count)
	text_label.text = _displayed_text


func _input(event: InputEvent) -> void:
	if not _is_visible:
		return
	# 按 E 或 空格推进(只在非打字中 / 无选项时)
	if event.is_action_pressed("interact") or (event is InputEventKey and event.pressed and event.keycode == KEY_SPACE):
		if _is_typing:
			# 跳过打字机,直接显示全文
			_finish_typing()
			return
		if _choice_buttons.is_empty():
			# 无选项,推进
			DialogueSystem.advance()


## 对话开始:显示面板
func _on_dialogue_started(_npc_id: StringName) -> void:
	show()
	_is_visible = true
	_clear_choices()


## 对话行更新:填充文字 + 选项
func _on_dialogue_line(line_data: Dictionary) -> void:
	# 说话者名字 + 颜色
	var speaker_id: StringName = line_data.get("speaker_id", &"")
	var display_name: String = _get_speaker_name(speaker_id)
	var color: Color = _get_speaker_color(speaker_id)
	speaker_label.text = display_name
	speaker_label.add_theme_color_override("font_color", color)

	# 文字
	_full_text = line_data.get("text", "")
	_displayed_text = ""
	_type_timer = 0.0
	if typewriter_enabled and _full_text.length() > 0:
		_is_typing = true
		text_label.text = ""
		advance_hint.text = "[E/空格] 跳过"
	else:
		_is_typing = false
		text_label.text = _full_text
		advance_hint.text = "[E/空格] 继续"

	# 选项
	_clear_choices()
	var choices: Array = line_data.get("choices", [])
	if choices.is_empty():
		# 无选项:继续推进
		advance_hint.show()
	else:
		advance_hint.hide()
		_build_choices(choices)


## 对话结束:隐藏面板
func _on_dialogue_ended(_npc_id: StringName) -> void:
	_is_visible = false
	_is_typing = false
	_clear_choices()
	hide()


## 构建选项按钮
func _build_choices(choices: Array) -> void:
	for i in range(choices.size()):
		var choice: Dictionary = choices[i]
		var btn: Button = Button.new()
		btn.text = "%d. %s" % [i + 1, choice.get("text", "")]
		btn.focus_mode = Control.FOCUS_NONE
		var idx: int = i
		btn.pressed.connect(func() -> void: _on_choice_pressed(idx))
		choices_container.add_child(btn)
		_choice_buttons.append(btn)


## 清空选项
func _clear_choices() -> void:
	for btn in _choice_buttons:
		if is_instance_valid(btn):
			btn.queue_free()
	_choice_buttons.clear()


## 选项按钮被点
func _on_choice_pressed(index: int) -> void:
	if not Engine.has_singleton("DialogueSystem"):
		return
	DialogueSystem.choose(index)


## 完成打字机显示
func _finish_typing() -> void:
	_is_typing = false
	text_label.text = _full_text


## 获取说话者名字(从 NpcDatabase)
func _get_speaker_name(speaker_id: StringName) -> String:
	if not Engine.has_singleton("NpcDatabase"):
		return "?"
	var db_node: Node = Engine.get_singleton("NpcDatabase")
	if db_node == null:
		return "?"
	return db_node.get_display_name(speaker_id)


## 获取说话者颜色(从 NpcDatabase)
func _get_speaker_color(speaker_id: StringName) -> Color:
	if not Engine.has_singleton("NpcDatabase"):
		return Color.WHITE
	var db_node: Node = Engine.get_singleton("NpcDatabase")
	if db_node == null:
		return Color.WHITE
	return db_node.get_icon_color(speaker_id)