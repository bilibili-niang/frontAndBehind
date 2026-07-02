extends Node
## 场景管理器:在主场景与故乡场景之间切换

const MAIN_SCENE := "res://scenes/main.tscn"
const HOME_WORLD := "res://scenes/home_world.tscn"
const HOME_BASE := "res://scenes/home_base.tscn"

var current_scene_path: String = ""


func _ready() -> void:
	# 注册为全局单例
	Engine.register_singleton("SceneManager", self)


func goto_scene(path: String) -> void:
	# 简化:重新加载场景树根
	get_tree().change_scene_to_file(path)


func goto_home_world() -> void:
	goto_scene(HOME_WORLD)


func goto_main() -> void:
	goto_scene(MAIN_SCENE)


func goto_home_base() -> void:
	goto_scene(HOME_BASE)