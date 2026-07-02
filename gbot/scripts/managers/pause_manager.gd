extends Node
## 全局暂停管理器(单例)
## 负责游戏暂停 / 继续 + 鼠标状态切换
## 参考:原神 / 艾尔登法环 / 黑神话

signal pause_state_changed(is_paused: bool)

var is_paused: bool = false


func _ready() -> void:
	# 注册为全局单例
	Engine.register_singleton("PauseManager", self)


## 切换暂停状态
func toggle_pause() -> void:
	if is_paused:
		resume()
	else:
		pause()


## 暂停游戏
func pause() -> void:
	if is_paused:
		return
	is_paused = true
	get_tree().paused = true
	Input.set_mouse_mode(Input.MOUSE_MODE_VISIBLE)
	pause_state_changed.emit(true)
	print("[PauseManager] 游戏已暂停")


## 继续游戏
func resume() -> void:
	if not is_paused:
		return
	is_paused = false
	get_tree().paused = false
	Input.set_mouse_mode(Input.MOUSE_MODE_CAPTURED)
	pause_state_changed.emit(false)
	print("[PauseManager] 游戏已继续")


## 检查是否暂停(给其他系统查询)
func is_game_paused() -> bool:
	return is_paused