extends Node3D

@export var ground_size := Vector3(80.0, 1.0, 80.0)
@export var ground_color := Color(0.35, 0.5, 0.25, 1.0)


func _ready() -> void:
	create_ground()
	create_reference_blocks()


func create_ground() -> void:
	var body := StaticBody3D.new()
	body.name = "GeneratedGround"
	add_child(body)

	var mesh_instance := MeshInstance3D.new()
	var mesh := BoxMesh.new()
	mesh.size = ground_size
	mesh_instance.mesh = mesh
	mesh_instance.position.y = -ground_size.y / 2.0
	mesh_instance.set_surface_override_material(0, create_material(ground_color))
	body.add_child(mesh_instance)

	var collision := CollisionShape3D.new()
	var shape := BoxShape3D.new()
	shape.size = ground_size
	collision.shape = shape
	collision.position.y = -ground_size.y / 2.0
	body.add_child(collision)


func create_reference_blocks() -> void:
	create_block(Vector3(4, 0.5, -5), Vector3(3, 1, 3), Color(0.55, 0.38, 0.2, 1.0))
	create_block(Vector3(-6, 1.0, -8), Vector3(2, 2, 2), Color(0.45, 0.45, 0.45, 1.0))
	create_block(Vector3(8, 0.25, 6), Vector3(5, 0.5, 2), Color(0.25, 0.42, 0.18, 1.0))


func create_block(position: Vector3, size: Vector3, color: Color) -> void:
	var body := StaticBody3D.new()
	body.name = "TerrainBlock"
	body.position = position
	add_child(body)

	var mesh_instance := MeshInstance3D.new()
	var mesh := BoxMesh.new()
	mesh.size = size
	mesh_instance.mesh = mesh
	mesh_instance.set_surface_override_material(0, create_material(color))
	body.add_child(mesh_instance)

	var collision := CollisionShape3D.new()
	var shape := BoxShape3D.new()
	shape.size = size
	collision.shape = shape
	body.add_child(collision)


func create_material(color: Color) -> StandardMaterial3D:
	var material := StandardMaterial3D.new()
	material.albedo_color = color
	material.roughness = 0.9
	return material
