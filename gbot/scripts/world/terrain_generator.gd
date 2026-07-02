extends Node3D
## 程序化地形生成器
## 旷野 + 山 + 水,Perlin 噪声驱动

@export var map_size: Vector2 = Vector2(200.0, 200.0)
@export var resolution: float = 1.0  # 米/顶点
@export var max_height: float = 30.0
@export var water_level: float = -5.0
@export var seed_value: int = 42
@export var edge_falloff_margin: float = 20.0  # 边缘渐变距离
@export var terrain_color: Color = Color(0.35, 0.5, 0.25, 1.0)
@export var sand_color: Color = Color(0.76, 0.7, 0.5, 1.0)
@export var rock_color: Color = Color(0.45, 0.4, 0.35, 1.0)

var heights: PackedFloat32Array = PackedFloat32Array()
var vertex_count_x: int = 0
var vertex_count_z: int = 0
var noise: FastNoiseLite


func _ready() -> void:
	_setup_noise()
	_generate_heights()
	_build_visual_mesh()
	_build_physics()
	generate_water()
	spawn_decorations()
	print("[TerrainGenerator] 地形生成完成 (%dx%d 顶点, 种子=%d)" % [vertex_count_x, vertex_count_z, seed_value])


func _setup_noise() -> void:
	noise = FastNoiseLite.new()
	noise.seed = seed_value
	noise.noise_type = FastNoiseLite.TYPE_PERLIN
	noise.frequency = 0.02
	noise.fractal_octaves = 4
	noise.fractal_lacunarity = 2.0
	noise.fractal_gain = 0.5


func _generate_heights() -> void:
	vertex_count_x = int(map_size.x / resolution) + 1
	vertex_count_z = int(map_size.y / resolution) + 1
	heights.resize(vertex_count_x * vertex_count_z)

	for z in range(vertex_count_z):
		for x in range(vertex_count_x):
			var world_x: float = x * resolution - map_size.x / 2.0
			var world_z: float = z * resolution - map_size.y / 2.0
			var h: float = noise.get_noise_2d(world_x, world_z) * max_height
			# 边缘渐变到 0(避免硬边)
			var edge_factor: float = _edge_falloff(x, z)
			h *= edge_factor
			heights[z * vertex_count_x + x] = h


func _edge_falloff(x: int, z: int) -> float:
	var dist_to_edge: float = min(
		float(x), float(vertex_count_x - 1 - x),
		float(z), float(vertex_count_z - 1 - z)
	)
	return clamp(dist_to_edge / edge_falloff_margin, 0.0, 1.0)


func _build_visual_mesh() -> void:
	var st: SurfaceTool = SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)

	for z in range(vertex_count_z - 1):
		for x in range(vertex_count_x - 1):
			var i00: int = z * vertex_count_x + x
			var i10: int = z * vertex_count_x + x + 1
			var i01: int = (z + 1) * vertex_count_x + x
			var i11: int = (z + 1) * vertex_count_x + x + 1

			var v00: Vector3 = Vector3(
				x * resolution - map_size.x / 2.0,
				heights[i00],
				z * resolution - map_size.y / 2.0
			)
			var v10: Vector3 = Vector3(
				(x + 1) * resolution - map_size.x / 2.0,
				heights[i10],
				z * resolution - map_size.y / 2.0
			)
			var v01: Vector3 = Vector3(
				x * resolution - map_size.x / 2.0,
				heights[i01],
				(z + 1) * resolution - map_size.y / 2.0
			)
			var v11: Vector3 = Vector3(
				(x + 1) * resolution - map_size.x / 2.0,
				heights[i11],
				(z + 1) * resolution - map_size.y / 2.0
			)

			# 根据高度决定颜色
			var avg_h: float = (heights[i00] + heights[i11]) / 2.0
			var c: Color = _color_at_height(avg_h)

			# 三角形 1
			st.set_color(c); st.set_normal(Vector3.UP)
			st.add_vertex(v00); st.add_vertex(v10); st.add_vertex(v11)
			# 三角形 2
			st.set_color(c); st.set_normal(Vector3.UP)
			st.add_vertex(v00); st.add_vertex(v11); st.add_vertex(v01)

	st.generate_normals()
	var mesh: ArrayMesh = st.commit()

	var mesh_instance: MeshInstance3D = MeshInstance3D.new()
	mesh_instance.name = "VisualTerrain"
	mesh_instance.mesh = mesh
	add_child(mesh_instance)


func _color_at_height(h: float) -> Color:
	# 低于水位:沙色
	# 中等高度:草绿
	# 极高:岩石色
	if h < water_level + 2.0:
		return sand_color
	elif h > max_height * 0.7:
		return rock_color
	else:
		return terrain_color


func _build_physics() -> void:
	var body: StaticBody3D = StaticBody3D.new()
	body.name = "TerrainPhysics"
	add_child(body)

	var collision: CollisionShape3D = CollisionShape3D.new()
	var heightmap_shape: HeightMapShape3D = HeightMapShape3D.new()
	heightmap_shape.map_width = vertex_count_x
	heightmap_shape.map_depth = vertex_count_z
	heightmap_shape.map_data = heights
	collision.shape = heightmap_shape
	body.add_child(collision)


func generate_water() -> void:
	# 找到所有低于水位的中心点,生成湖泊
	# 简化:在地图中心 + 几个固定位置生成湖泊
	# 大哥后续可以改成 noise 阈值法
	pass


func spawn_decorations() -> void:
	# 装饰散布(将在 decoration_spawner.gd 中实现)
	pass


func get_height_at(world_x: float, world_z: float) -> float:
	# 给玩家 / 水面查询使用
	var gx: int = int((world_x + map_size.x / 2.0) / resolution)
	var gz: int = int((world_z + map_size.y / 2.0) / resolution)
	if gx < 0 or gx >= vertex_count_x or gz < 0 or gz >= vertex_count_z:
		return 0.0
	return heights[gz * vertex_count_x + gx]