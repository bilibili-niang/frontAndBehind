extends EnemyBase
## 山贼(朝雾王国,难度 🟡)
## 中等 HP / 中等攻击 / 中等防御
## 视觉:绿色 BoxMesh + 棕色布料(头部)

class_name EnemyBandit


func _setup_stats() -> void:
	max_hp = 100
	current_hp = max_hp
	attack_power = 20
	defense = 10
	xp_reward = 25
	currency_reward = 150
	move_speed = 3.5
	attack_cooldown = 1.5


func _ready() -> void:
	name = "Bandit"
	_visual_setup()
	super._ready()


func _visual_setup() -> void:
	# 身体(深绿)
	var body: MeshInstance3D = MeshInstance3D.new()
	var box: BoxMesh = BoxMesh.new()
	box.size = Vector3(0.9, 1.6, 0.9)
	body.mesh = box
	body.position = Vector3(0, 0.8, 0)
	var mat: StandardMaterial3D = StandardMaterial3D.new()
	mat.albedo_color = Color(0.2, 0.45, 0.18)
	body.material_override = mat
	add_child(body)

	# 头部(棕色)
	var head: MeshInstance3D = MeshInstance3D.new()
	var head_mesh: SphereMesh = SphereMesh.new()
	head_mesh.radius = 0.32
	head_mesh.height = 0.64
	head.mesh = head_mesh
	head.position = Vector3(0, 1.85, 0)
	var head_mat: StandardMaterial3D = StandardMaterial3D.new()
	head_mat.albedo_color = Color(0.55, 0.35, 0.2)
	head.material_override = head_mat
	add_child(head)

	# 武器(短刀)
	var weapon: MeshInstance3D = MeshInstance3D.new()
	var weapon_mesh: BoxMesh = BoxMesh.new()
	weapon_mesh.size = Vector3(0.08, 0.5, 0.08)
	weapon.mesh = weapon_mesh
	weapon.position = Vector3(0.55, 1.0, -0.3)
	var weapon_mat: StandardMaterial3D = StandardMaterial3D.new()
	weapon_mat.albedo_color = Color(0.7, 0.7, 0.7)
	weapon_mat.metallic = 0.8
	weapon_mat.roughness = 0.3
	weapon.material_override = weapon_mat
	add_child(weapon)


# 山贼攻击:挥刀
func _perform_attack() -> void:
	super._perform_attack()
	print("[Bandit] 挥刀!")