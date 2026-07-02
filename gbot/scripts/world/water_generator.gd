extends Node3D
## 水面生成器:在低于水位的区域生成湖泊

@export var water_color: Color = Color(0.2, 0.4, 0.7, 0.7)
@export var water_level: float = -5.0
@export var map_size: Vector2 = Vector2(200.0, 200.0)

# 引用地形(在 _ready 时查找)
var terrain: Node3D = null


func _ready() -> void:
	terrain = get_parent().get_node_or_null("Terrain")
	if terrain == null:
		push_warning("[WaterGenerator] 未找到 Terrain 父节点")
		return

	var heights: PackedFloat32Array = terrain.get("heights") if "heights" in terrain else PackedFloat32Array()
	if heights.is_empty():
		push_warning("[WaterGenerator] Terrain 高度图为空")
		return

	_generate_lakes(heights)


func _generate_lakes(heights: PackedFloat32Array) -> void:
	# 简化方案:扫描地形,找到所有低于水位的连通区域,生成湖泊
	# 用 BFS 找出最大 3 个湖泊
	var visited: Dictionary = {}
	var lakes: Array = []

	for z in range(0, terrain.vertex_count_z, 5):  # 步进 5 提高性能
		for x in range(0, terrain.vertex_count_x, 5):
			var idx: int = z * terrain.vertex_count_x + x
			if visited.get(idx, false):
				continue
			var h: float = heights[idx]
			if h > water_level:
				continue
			# BFS 找连通区域
			var lake: Array = _bfs_water_region(x, z, visited, heights)
			if lake.size() > 100:  # 至少 100 个采样点才算湖泊
				lakes.append(lake)

	# 按大小排序,取前 3 个
	lakes.sort_custom(func(a, b): return a.size() > b.size())
	lakes = lakes.slice(0, 3)

	# 为每个湖泊生成水面
	for i in range(lakes.size()):
		_create_water_plane(lakes[i], i)


func _bfs_water_region(start_x: int, start_z: int, visited: Dictionary, heights: PackedFloat32Array) -> Array:
	var stack: Array = [[start_x, start_z]]
	var region: Array = []

	while not stack.is_empty():
		var pos: Array = stack.pop_back()
		var x: int = pos[0]
		var z: int = pos[1]
		var idx: int = z * terrain.vertex_count_x + x
		if visited.get(idx, false):
			continue
		if x < 0 or x >= terrain.vertex_count_x or z < 0 or z >= terrain.vertex_count_z:
			continue
		if heights[idx] > water_level:
			continue
		visited[idx] = true
		region.append([x, z, heights[idx]])
		# 4 邻居(简化:不用对角线)
		stack.append([x + 5, z])
		stack.append([x - 5, z])
		stack.append([x, z + 5])
		stack.append([x, z - 5])

	return region


func _create_water_plane(lake_points: Array, lake_id: int) -> void:
	# 计算湖泊包围盒
	var min_x: float = INF
	var max_x: float = -INF
	var min_z: float = INF
	var max_z: float = -INF
	for p in lake_points:
		var x: int = p[0]
		var z: int = p[1]
		min_x = min(min_x, float(x))
		max_x = max(max_x, float(x))
		min_z = min(min_z, float(z))
		max_z = max(max_z, float(z))

	var world_min_x: float = min_x * 1.0 - map_size.x / 2.0
	var world_max_x: float = max_x * 1.0 - map_size.x / 2.0
	var world_min_z: float = min_z * 1.0 - map_size.y / 2.0
	var world_max_z: float = max_z * 1.0 - map_size.y / 2.0
	var center_x: float = (world_min_x + world_max_x) / 2.0
	var center_z: float = (world_min_z + world_max_z) / 2.0
	var size_x: float = world_max_x - world_min_x + 10.0  # 加 10 米边缘
	var size_z: float = world_max_z - world_min_z + 10.0

	var plane_mesh: PlaneMesh = PlaneMesh.new()
	plane_mesh.size = Vector2(size_x, size_z)

	var water_instance: MeshInstance3D = MeshInstance3D.new()
	water_instance.name = "Lake_%d" % lake_id
	water_instance.mesh = plane_mesh
	water_instance.position = Vector3(center_x, water_level, center_z)

	var material: StandardMaterial3D = StandardMaterial3D.new()
	material.albedo_color = water_color
	material.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	material.cull_mode = BaseMaterial3D.CULL_DISABLED
	water_instance.material_override = material

	add_child(water_instance)
	print("[WaterGenerator] 湖泊 %d 生成:中心(%.1f, %.1f), 大小(%.1f x %.1f)" % [lake_id, center_x, center_z, size_x, size_z])