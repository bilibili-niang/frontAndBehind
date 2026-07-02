extends EnemyBase
## 木乃伊(阿特卡里联邦,难度 🟡)
## 较高 HP / 较高攻击 / 中等防御
## 视觉:米黄色 BoxMesh + 绷带纹理(简化用材质代替)

class_name EnemyMummy


func _setup_stats() -> void:
	max_hp = 120
	current_hp = max_hp
	attack_power = 25
	defense = 15
	xp_reward = 35
	currency_reward = 200
	move_speed = 2.0  # 木乃伊走得慢
	attack_cooldown = 2.0


func _ready() -> void:
	name = "Mummy"
	_visual_setup()
	super._ready()


func _visual_setup() -> void:
	# 身体(绷带米黄)
	var body: MeshInstance3D = MeshInstance3D.new()
	var box: BoxMesh = BoxMesh.new()
	box.size = Vector3(0.85, 1.8, 0.85)
	body.mesh = box
	body.position = Vector3(0, 0.9, 0)
	var mat: StandardMaterial3D = StandardMaterial3D.new()
	mat.albedo_color = Color(0.85, 0.78, 0.55)
	mat.roughness = 0.95
	body.material_override = mat
	add_child(body)

	# 头部(更小,绷带感)
	var head: MeshInstance3D = MeshInstance3D.new()
	var head_mesh: SphereMesh = SphereMesh.new()
	head_mesh.radius = 0.28
	head_mesh.height = 0.56
	head.mesh = head_mesh
	head.position = Vector3(0, 2.05, 0)
	head.material_override = mat
	add_child(head)

	# 发光眼睛(诡异橙红)
	for offset_x in [-0.12, 0.12]:
		var eye: MeshInstance3D = MeshInstance3D.new()
		var eye_mesh: SphereMesh = SphereMesh.new()
		eye_mesh.radius = 0.05
		eye.mesh = eye_mesh
		eye.position = Vector3(offset_x, 2.08, -0.25)
		var eye_mat: StandardMaterial3D = StandardMaterial3D.new()
		eye_mat.albedo_color = Color(1.0, 0.4, 0.0)
		eye_mat.emission_enabled = true
		eye_mat.emission = Color(1.0, 0.5, 0.0)
		eye_mat.emission_energy_multiplier = 2.0
		eye.material_override = eye_mat
		add_child(eye)


# 木乃伊攻击:诅咒拍击
func _perform_attack() -> void:
	super._perform_attack()
	print("[Mummy] 诅咒拍击!")