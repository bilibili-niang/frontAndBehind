extends Node
## 监听 PauseMenu.settings_pressed 信号,实例化并打开 SettingsMenu
## 放在 home_world.tscn(或其他主场景)作为子节点
## 不做 autoload(避免 +1 个全局单例)
## SettingsMenu 实例 lazy load,首次打开时创建,之后复用

const SETTINGS_MENU_PATH := "res://scripts/ui/settings_menu.tscn"

var _settings_menu: CanvasLayer = null


func _ready() -> void:
	# 等一帧,确保 PauseMenu 也加 group 完成
	await get_tree().process_frame
	var pause_menu: Node = get_tree().get_first_node_in_group(&"pause_menu")
	if pause_menu == null:
		push_warning("[SettingsLauncher] 找不到 PauseMenu(可能还没加载)")
		return
	if not pause_menu.has_signal("settings_pressed"):
		push_warning("[SettingsLauncher] PauseMenu 没有 settings_pressed 信号")
		return
	pause_menu.settings_pressed.connect(_on_settings_pressed)
	print("[SettingsLauncher] 已连接 PauseMenu.settings_pressed")


func _on_settings_pressed() -> void:
	if _settings_menu == null:
		var scene: PackedScene = load(SETTINGS_MENU_PATH)
		if scene == null:
			push_error("[SettingsLauncher] 加载失败: %s" % SETTINGS_MENU_PATH)
			return
		_settings_menu = scene.instantiate()
		# 加到 SceneTree root,确保在所有场景之上
		get_tree().root.add_child(_settings_menu)
	if _settings_menu.has_method("open"):
		_settings_menu.open()
	else:
		push_warning("[SettingsLauncher] SettingsMenu 没有 open() 方法")