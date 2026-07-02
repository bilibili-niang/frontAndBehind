extends StaticBody3D
## 大本营入口节点(故乡世界中)
## 玩家走到附近按 E 进入大本营
## 加 group "home_world_home_base_entry"

@export var interact_radius: float = 2.0
@onready var _mesh: MeshInstance3D = $MeshInstance3D

var _player_near: bool = false


func _ready() -> void:
	add_to_group("home_world_home_base_entry")
	# 设置明显颜色
	if _mesh and _mesh.get_active_material(0):
		var mat: StandardMaterial3D = _mesh.get_active_material(0).duplicate() as StandardMaterial3D
		if mat:
			mat.albedo_color = Color(1.0, 0.85, 0.3)
			_mesh.set_surface_override_material(0, mat)
	print("[HomeBaseEntry] 入口节点就绪")


func _process(_delta: float) -> void:
	if _player_near:
		return
	var players: Array = get_tree().get_nodes_in_group("player")
	if players.is_empty():
		return
	var p: Node3D = players[0] as Node3D
	var d: float = global_position.distance_to(p.global_position)
	if d <= interact_radius:
		_player_near = true
		print("[HomeBaseEntry] 玩家接近,按 E 进入大本营")


func _unhandled_input(event: InputEvent) -> void:
	if not _player_near:
		return
	if event.is_action_pressed("interact"):
		if Engine.has_singleton("SceneManager"):
			SceneManager.goto_home_base()
		else:
			push_warning("[HomeBaseEntry] SceneManager 未注册")
		_player_near = false