extends CanvasLayer
## 角色选择菜单 UI
## 显示 3 个角色卡片(名字 / 视觉色 / 等级 / 操作量 / 风格)
## 点击切换出战角色
## 默认隐藏,按 C 键打开 / 关闭
## 暂停时仍能响应(process_mode = PROCESS_MODE_ALWAYS)

signal menu_dismissed

# === 节点引用 ===
@onready var background: ColorRect = $Background
@onready var main_panel: PanelContainer = $MainPanel
@onready var title_label: Label = $MainPanel/MarginContainer/VBoxContainer/TitleLabel
@onready var hint_label: Label = $MainPanel/MarginContainer/VBoxContainer/HintLabel
@onready var cards_container: HBoxContainer = $MainPanel/MarginContainer/VBoxContainer/CardsContainer
@onready var caixukun_card: PanelContainer = $MainPanel/MarginContainer/VBoxContainer/CardsContainer/CaixukunCard
@onready var malaoshi_card: PanelContainer = $MainPanel/MarginContainer/VBoxContainer/CardsContainer/MalaoshiCard
@onready var dongbeidaoge_card: PanelContainer = $MainPanel/MarginContainer/VBoxContainer/CardsContainer/DongbeidaogeCard
@onready var caixukun_button: Button = $MainPanel/MarginContainer/VBoxContainer/CardsContainer/CaixukunCard/MarginContainer/VBoxContainer/SelectButton
@onready var malaoshi_button: Button = $MainPanel/MarginContainer/VBoxContainer/CardsContainer/MalaoshiCard/MarginContainer/VBoxContainer/SelectButton
@onready var dongbeidaoge_button: Button = $MainPanel/MarginContainer/VBoxContainer/CardsContainer/DongbeidaogeCard/MarginContainer/VBoxContainer/SelectButton
@onready var close_button: Button = $MainPanel/MarginContainer/VBoxContainer/CloseButton

# === 状态 ===
const TOGGLE_ACTION: String = "toggle_character_menu"


func _ready() -> void:
	# 暂停时仍能响应
	process_mode = Node.PROCESS_MODE_ALWAYS

	# 默认隐藏
	visible = false

	# 绑定按钮
	caixukun_button.pressed.connect(_on_caixukun_pressed)
	malaoshi_button.pressed.connect(_on_malaoshi_pressed)
	dongbeidaoge_button.pressed.connect(_on_dongbeidaoge_pressed)
	close_button.pressed.connect(close_menu)

	# 背景点击关闭
	background.gui_input.connect(_on_background_gui_input)

	# 监听角色切换,刷新卡片高亮
	if Engine.has_singleton("CharacterManager"):
		CharacterManager.character_switched.connect(_on_character_switched)
		CharacterManager.character_unlocked.connect(_on_character_unlocked)
	else:
		push_warning("[CharacterSelectMenu] CharacterManager 未注册")

	# 初始刷新卡片显示
	_refresh_all_cards()


# === 输入处理 ===

func _input(event: InputEvent) -> void:
	# 按 C 键(物理键 67)切换菜单
	if event is InputEventKey and event.pressed and not event.echo:
		if event.physical_keycode == 67:  # KEY_C
			toggle_menu()


# === 菜单控制 ===

func toggle_menu() -> void:
	if visible:
		close_menu()
	else:
		open_menu()


func open_menu() -> void:
	_refresh_all_cards()
	visible = true
	# 显示菜单时释放鼠标
	Input.set_mouse_mode(Input.MOUSE_MODE_VISIBLE)


func close_menu() -> void:
	visible = false
	# 关闭菜单时重新捕获鼠标
	Input.set_mouse_mode(Input.MOUSE_MODE_CAPTURED)
	menu_dismissed.emit()


# === 按钮回调 ===

func _on_caixukun_pressed() -> void:
	_try_switch(CharacterManager.ID_CAIXUKUN)


func _on_malaoshi_pressed() -> void:
	_try_switch(CharacterManager.ID_MALAOSHI)


func _on_dongbeidaoge_pressed() -> void:
	_try_switch(CharacterManager.ID_DONGBEIDAOGE)


func _on_background_gui_input(event: InputEvent) -> void:
	if event is InputEventMouseButton and event.pressed:
		close_menu()


# === 切换逻辑 ===

func _try_switch(character_id: String) -> void:
	if not Engine.has_singleton("CharacterManager"):
		return
	var ok: bool = CharacterManager.switch_to(character_id)
	if ok:
		# 切换成功,关闭菜单
		close_menu()


# === 信号回调 ===

func _on_character_switched(_new_id: String) -> void:
	_refresh_all_cards()


func _on_character_unlocked(_id: String) -> void:
	_refresh_all_cards()


# === 卡片刷新 ===

func _refresh_all_cards() -> void:
	if not Engine.has_singleton("CharacterManager"):
		return
	_refresh_card(ID_CAIXUKUN, caixukun_card, caixukun_button)
	_refresh_card(ID_MALAOSHI, malaoshi_card, malaoshi_button)
	_refresh_card(ID_DONGBEIDAOGE, dongbeidaoge_card, dongbeidaoge_button)


func _refresh_card(character_id: String, card: PanelContainer, button: Button) -> void:
	var c: CharacterBase = CharacterManager.get_character(character_id)
	if c == null:
		return

	var name_label: Label = card.get_node("MarginContainer/VBoxContainer/NameLabel")
	var color_rect: ColorRect = card.get_node("MarginContainer/VBoxContainer/HeaderContainer/ColorRect")
	var level_label: Label = card.get_node("MarginContainer/VBoxContainer/InfoContainer/LevelLabel")
	var archetype_label: Label = card.get_node("MarginContainer/VBoxContainer/InfoContainer/ArchetypeLabel")
	var status_label: Label = card.get_node("MarginContainer/VBoxContainer/StatusLabel")

	name_label.text = c.display_name
	color_rect.color = c.visual_color
	level_label.text = "等级:Lv.%d" % c.level
	archetype_label.text = "风格:%s" % CharacterManager.archetype_to_label(c.archetype)

	# 解锁状态
	if not c.is_unlocked:
		status_label.text = "未解锁"
		status_label.modulate = Color(0.7, 0.7, 0.7)
		button.disabled = true
		button.text = "未解锁"
	elif character_id == CharacterManager.get_current_id():
		status_label.text = "当前出战"
		status_label.modulate = Color(0.3, 1.0, 0.3)
		button.disabled = true
		button.text = "已出战"
	else:
		status_label.text = "可出战"
		status_label.modulate = Color(0.8, 0.8, 0.8)
		button.disabled = false
		button.text = "出战"
