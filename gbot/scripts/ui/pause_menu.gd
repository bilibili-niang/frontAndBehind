extends CanvasLayer
## 暂停菜单 UI
## 中央模态菜单,4 个按钮 + 背景遮罩
## 参考:原神 + 艾尔登法环

## 继续游戏按钮
signal resume_pressed
## 设置按钮(本次占位)
signal settings_pressed
## 退出到主菜单(本次占位)
signal quit_to_menu_pressed
## 退出游戏
signal quit_pressed

@onready var pause_panel: PanelContainer = $PausePanel
@onready var background: ColorRect = $Background
@onready var resume_button: Button = $PausePanel/VBoxContainer/ResumeButton
@onready var settings_button: Button = $PausePanel/VBoxContainer/SettingsButton
@onready var quit_to_menu_button: Button = $PausePanel/VBoxContainer/QuitToMenuButton
@onready var quit_button: Button = $PausePanel/VBoxContainer/QuitButton


func _ready() -> void:
	# 暂停时菜单仍能响应
	process_mode = Node.PROCESS_MODE_ALWAYS
	# 加入 group,供 settings_launcher.gd 通过 group 监听 settings_pressed
	add_to_group(&"pause_menu")

	# 信号连接
	resume_button.pressed.connect(_on_resume_pressed)
	settings_button.pressed.connect(_on_settings_pressed)
	quit_to_menu_button.pressed.connect(_on_quit_to_menu_pressed)
	quit_button.pressed.connect(_on_quit_pressed)

	# 监听 PauseManager 状态变化
	PauseManager.pause_state_changed.connect(_on_pause_state_changed)

	# 默认隐藏
	visible = false


func _on_pause_state_changed(is_paused: bool) -> void:
	if is_paused:
		show_menu()
	else:
		hide_menu()


## 显示暂停菜单
func show_menu() -> void:
	visible = true


## 隐藏暂停菜单
func hide_menu() -> void:
	visible = false


# === 按钮回调 ===

func _on_resume_pressed() -> void:
	resume_pressed.emit()
	PauseManager.resume()


func _on_settings_pressed() -> void:
	settings_pressed.emit()
	print("[PauseMenu] 设置菜单(本次占位)")


func _on_quit_to_menu_pressed() -> void:
	quit_to_menu_pressed.emit()
	print("[PauseMenu] 退出到主菜单(TODO: 接 SceneManager)")


func _on_quit_pressed() -> void:
	quit_pressed.emit()
	get_tree().quit()


# === 背景遮罩点击 ===

func _on_background_gui_input(event: InputEvent) -> void:
	if event is InputEventMouseButton and event.pressed:
		# 点击空白处 = 继续游戏
		PauseManager.resume()