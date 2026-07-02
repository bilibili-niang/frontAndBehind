extends Node3D
## 装饰散布:在地形上随机散布树 / 岩石 / 花草

@export var tree_count: int = 80
@export var rock_count: int = 40
@export var bush_count: int = 30
@export var seed_value: int = 42
@export var min_height: float = 0.0  # 低于此高度不放置(避免水里)
@export var max_slope: float = 0.7  # 坡度阈值(法线 Y < 此值则跳过)

var rng: RandomNumberGenerator
var terrain: Node3D = null


func _ready() -> void:
	rng = RandomNumberGenerator.new()
	rng.seed = seed_value
	terrain = get_parent().get_node_or_null("Terrain")
	if terrain == null:
		push_warning("[DecorationSpawner] 未找到 Terrain")
		return

	_spawn_trees()
	_spawn_rocks()
	_spawn_bushes()
	print("[DecorationSpawner] 装饰完成: %d 树, %d 岩石, %d 灌木" % [tree_count, rock_count, bush_count])


func _spawn_trees() -> void:
	var placed: int = 0
	var attempts: int = 0
	while placed < tree_count and attempts < tree_count * 10:
		attempts += 1
		var world_pos: Vector3 = _random_terrain_position()
		if not _is_valid_position(world_pos):
			continue
		_create_tree(world_pos)
		placed += 1


func _spawn_rocks() -> void:
	var placed: int = 0
	var attempts: int = 0
	while placed < rock_count and attempts < rock_count * 10:
		attempts += 1
		var world_pos: Vector3 = _random_terrain_position()
		if not _is_valid_position(world_pos):
			continue
		_create_rock(world_pos)
		placed += 1


func _spawn_bushes() -> void:
	var placed: int = 0
	var attempts: int = 0
	while placed < bush_count and attempts < bush_count * 10:
		attempts += 1
		var world_pos: Vector3 = _random_terrain_position()
		if not _is_valid_position(world_pos):
			continue
		_create_bush(world_pos)
		placed += 1


func _random_terrain_position() -> Vector3:
	var x: float = rng.randf_range(-terrain.map_size.x / 2.0, terrain.map_size.x / 2.0)
	var z: float = rng.randf_range(-terrain.map_size.y / 2.0, terrain.map_size.y / 2.0)
	var y: float = terrain.get_height_at(x, z)
	return Vector3(x, y, z)


func _is_valid_position(pos: Vector3) -> bool:
	if pos.y < min_height:
		return false
	# 检查坡度(简化:周围 3 点的高度差)
	var nearby_y: float = terrain.get_height_at(pos.x + 2.0, pos.z)
	var slope: float = abs(pos.y - nearby_y) / 2.0
	if slope > max_slope:
		return false
	return true


func _create_tree(pos: Vector3) -> void:
	# LowPoly 树:树干(Box) + 树冠(Cylinder 或 Sphere)
	var tree: Node3D = Node3D.new()
	tree.position = pos

	# 树干
	var trunk: MeshInstance3D = MeshInstance3D.new()
	var trunk_mesh: CylinderMesh = CylinderMesh.new()
	trunk_mesh.top_radius = 0.3
	trunk_mesh.bottom_radius = 0.4
	trunk_mesh.height = 2.0
	trunk.mesh = trunk_mesh
	trunk.position = Vector3(0, 1.0, 0)
	var trunk_mat: StandardMaterial3D = StandardMaterial3D.new()
	trunk_mat.albedo_color = Color(0.45, 0.3, 0.2)
	trunk.material_override = trunk_mat
	tree.add_child(trunk)

	# 树冠
	var leaves: MeshInstance3D = MeshInstance3D.new()
	var leaves_mesh: SphereMesh = SphereMesh.new()
	leaves_mesh.radius = 1.2
	leaves_mesh.height = 2.4
	leaves.mesh = leaves_mesh
	leaves.position = Vector3(0, 3.0, 0)
	var leaves_mat: StandardMaterial3D = StandardMaterial3D.new()
	leaves_mat.albedo_color = Color(0.2, 0.5, 0.15)
	leaves.material_override = leaves_mat
	tree.add_child(leaves)

	# 物理碰撞(简单圆柱)
	var body: StaticBody3D = StaticBody3D.new()
	var collision: CollisionShape3D = CollisionShape3D.new()
	var capsule: CapsuleShape3D = CapsuleShape3D.new()
	capsule.radius = 0.5
	capsule.height = 3.0
	collision.shape = capsule
	collision.position = Vector3(0, 1.5, 0)
	body.add_child(collision)
	tree.add_child(body)

	tree.scale = Vector3.ONE * rng.randf_range(0.8, 1.4)
	add_child(tree)


func _create_rock(pos: Vector3) -> void:
	var rock: MeshInstance3D = MeshInstance3D.new()
	var rock_mesh: BoxMesh = BoxMesh.new()
	var s: float = rng.randf_range(0.5, 2.0)
	rock_mesh.size = Vector3(s, s * 0.6, s * 0.8)
	rock.mesh = rock_mesh
	rock.position = pos + Vector3(0, rock_mesh.size.y / 2.0, 0)
	var mat: StandardMaterial3D = StandardMaterial3D.new()
	mat.albedo_color = Color(rng.randf_range(0.4, 0.6), rng.randf_range(0.4, 0.5), rng.randf_range(0.35, 0.45))
	mat.roughness = 0.95
	rock.material_override = mat

	# 物理
	var body: StaticBody3D = StaticBody3D.new()
	var collision: CollisionShape3D = CollisionShape3D.new()
	var shape: BoxShape3D = BoxShape3D.new()
	shape.size = rock_mesh.size
	collision.shape = shape
	collision.position = rock.position
	body.add_child(collision)
	body.position = Vector3.ZERO

	rock.add_child(body)
	add_child(rock)


func _create_bush(pos: Vector3) -> void:
	var bush: MeshInstance3D = MeshInstance3D.new()
	var bush_mesh: SphereMesh = SphereMesh.new()
	bush_mesh.radius = 0.5
	bush_mesh.height = 1.0
	bush.mesh = bush_mesh
	bush.position = pos + Vector3(0, 0.3, 0)
	var mat: StandardMaterial3D = StandardMaterial3D.new()
	mat.albedo_color = Color(0.3, 0.55, 0.2)
	bush.material_override = mat

	var body: StaticBody3D = StaticBody3D.new()
	var collision: CollisionShape3D = CollisionShape3D.new()
	var shape: SphereShape3D = SphereShape3D.new()
	shape.radius = 0.5
	collision.shape = shape
	collision.position = bush.position
	body.add_child(collision)

	bush.add_child(body)
	add_child(bush)