extends EnemyBase
## 街头混混(维罗纳王国,难度 🟢)
## 低 HP / 低攻击,适合挂机模式教学战
## 视觉:红色 BoxMesh

class_name EnemyStreetThug


func _setup_stats() -> void:
	max_hp = 50
	current_hp = max_hp
	attack_power = 10
	defense = 5
	xp_reward = 10
	currency_reward = 100
	move_speed = 2.5
	attack_cooldown = 1.8


func _ready() -> void:
	# 先设置名字 + 视觉,再 super._ready() 调 _setup_stats
	name = "StreetThug"
	_visual_setup()
	super._ready()


# 视觉:红色 Box + 眼睛(小盒子)
func _visual_setup() -> void:
	var body: MeshInstance3D = MeshInstance3D.new()
	var box: BoxMesh = BoxMesh.new()
	box.size = Vector3(0.8, 1.6, 0.8)
	body.mesh = box
	body.position = Vector3(0, 0.8, 0)
	var mat: StandardMaterial3D = StandardMaterial3D.new()
	mat.albedo_color = Color(0.8, 0.15, 0.15)
	body.material_override = mat
	add_child(body)

	# 眼睛(两个小黑块)
	for offset_x in [-0.15, 0.15]:
		var eye: MeshInstance3D = MeshInstance3D.new()
		var eye_mesh: BoxMesh = BoxMesh.new()
		eye_mesh.size = Vector3(0.12, 0.12, 0.05)
		eye.mesh = eye_mesh
		eye.position = Vector3(offset_x, 1.2, -0.42)
		var eye_mat: StandardMaterial3D = StandardMaterial3D.new()
		eye_mat.albedo_color = Color(0, 0, 0)
		eye.material_override = eye_mat
		add_child(eye)


# 街头混混的攻击:挥拳
func _perform_attack() -> void:
	super._perform_attack()
	# 简单效果:玩家后退一下
	if get_tree().get_first_node_in_group("player") != null:
		print("[StreetThug] 挥拳!")