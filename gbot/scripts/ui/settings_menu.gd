extends CanvasLayer
## 设置菜单 UI
## 显示 / 调整 / 保存玩家偏好
## MVP 控件:主音量 / BGM / 鼠标灵敏度 / 恢复默认 / 保存 / 取消
## process_mode = ALWAYS(暂停时也能用)
## 由 SettingsLauncher 监听 PauseMenu.settings_pressed 触发

@onready var _panel: Panel = $Panel
@onready var _master_slider: HSlider = $Panel/Margin/VBox/Audio/MasterSlider
@onready var _master_label: Label = $Panel/Margin/VBox/Audio/MasterLabel
@onready var _bgm_slider: HSlider = $Panel/Margin/VBox/Audio/BgmSlider
@onready var _bgm_label: Label = $Panel/Margin/VBox/Audio/BgmLabel
@onready var _sensitivity_slider: HSlider = $Panel/Margin/VBox/Input/SensitivitySlider
@onready var _sensitivity_label: Label = $Panel/Margin/VBox/Input/SensitivityLabel
@onready var _reset_button: Button = $Panel/Margin/VBox/ButtonRow/ResetButton
@onready var _save_button: Button = $Panel/Margin/VBox/ButtonRow/SaveButton
@onready var _cancel_button: Button = $Panel/Margin/VBox/ButtonRow/CancelButton

var _is_open: bool = false


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	_panel.visible = false
	# 信号连接
	_master_slider.value_changed.connect(_on_master_changed)
	_bgm_slider.value_changed.connect(_on_bgm_changed)
	_sensitivity_slider.value_changed.connect(_on_sensitivity_changed)
	_reset_button.pressed.connect(_on_reset_pressed)
	_save_button.pressed.connect(_on_save_pressed)
	_cancel_button.pressed.connect(_on_cancel_pressed)
	_load_from_settings()


func _input(event: InputEvent) -> void:
	if not _is_open:
		return
	if event.is_action_pressed("ui_cancel"):
		_on_cancel_pressed()
		get_viewport().set_input_as_handled()


# === 公共 API ===

func open() -> void:
	_is_open = true
	_panel.visible = true
	_load_from_settings()
	Input.set_mouse_mode(Input.MOUSE_MODE_VISIBLE)


func close() -> void:
	_is_open = false
	_panel.visible = false
	Input.set_mouse_mode(Input.MOUSE_MODE_CAPTURED)


# === 内部 ===

func _load_from_settings() -> void:
	if not Engine.has_singleton("SettingsManager"):
		push_warning("[SettingsMenu] SettingsManager 未注册,使用本地默认值")
		return
	_master_slider.value = SettingsManager.get_setting("audio.master_volume", 1.0)
	_bgm_slider.value = SettingsManager.get_setting("audio.bgm_volume", 0.8)
	_sensitivity_slider.value = SettingsManager.get_setting("input.mouse_sensitivity", 0.002)
	_update_labels()


func _update_labels() -> void:
	_master_label.text = "主音量: %d%%" % int(_master_slider.value * 100)
	_bgm_label.text = "背景音乐: %d%%" % int(_bgm_slider.value * 100)
	_sensitivity_label.text = "鼠标灵敏度: %.3f" % _sensitivity_slider.value


# === 信号回调 ===

func _on_master_changed(value: float) -> void:
	if Engine.has_singleton("SettingsManager"):
		SettingsManager.set_setting("audio.master_volume", value)
	_update_labels()


func _on_bgm_changed(value: float) -> void:
	if Engine.has_singleton("SettingsManager"):
		SettingsManager.set_setting("audio.bgm_volume", value)
	_update_labels()


func _on_sensitivity_changed(value: float) -> void:
	if Engine.has_singleton("SettingsManager"):
		SettingsManager.set_setting("input.mouse_sensitivity", value)
	_update_labels()


func _on_reset_pressed() -> void:
	if Engine.has_singleton("SettingsManager"):
		SettingsManager.reset_to_defaults()
	_load_from_settings()


func _on_save_pressed() -> void:
	if Engine.has_singleton("SettingsManager"):
		SettingsManager.save_settings()
	close()


func _on_cancel_pressed() -> void:
	# 取消:从文件重新加载,丢弃内存改动
	if Engine.has_singleton("SettingsManager"):
		SettingsManager.load_settings()
	close()