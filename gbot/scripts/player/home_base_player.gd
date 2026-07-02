extends CharacterBody3D
## 大本营简化玩家
## 只能 WASD 移动 + 鼠标视角
## 无战斗 / 攀爬 / 跳跃(简化)
## 按 E 接近出口时返回 home_world
## 摄像头在大本营玩家头顶正上方俯视

@export var speed := 4.0
@export var mouse_sensitivity := 0.003
@export var gravity := 18.0

## 出口触发半径
@export var exit_interact_radius: float = 2.0
## exit 节点标记(用于跳场景)
@export var home_world_path: String = "res://scenes/home_world.tscn"

@onready var camera_pivot: Node3D = $CameraPivot
@onready var camera: Camera3D = $CameraPivot/Camera3D
@onready var exit_marker: Node3D = null  # 由场景注入(可用 group)

var _is_near_exit: bool = false


func _ready() -> void:
	Input.set_mouse_mode(Input.MOUSE_MODE_CAPTURED)
	add_to_group("player")
	# 找出口节点(场上的 ExitMarker 在 group "home_base_exit" 中)
	await get_tree().process_frame
	var exits: Array = get_tree().get_nodes_in_group("home_base_exit")
	if not exits.is_empty():
		exit_marker = exits[0] as Node3D
	print("[HomeBasePlayer] 简化玩家就绪")


func _input(event: InputEvent) -> void:
	# 鼠标视角
	if event is InputEventMouseMotion and Input.get_mouse_mode() == Input.MOUSE_MODE_CAPTURED:
		rotate_y(-event.relative.x * mouse_sensitivity)
		camera_pivot.rotate_x(-event.relative.y * mouse_sensitivity)
		camera_pivot.rotation.x = clamp(camera_pivot.rotation.x, deg_to_rad(-60), deg_to_rad(60))
	# 左键恢复鼠标捕获
	if event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_LEFT:
		Input.set_mouse_mode(Input.MOUSE_MODE_CAPTURED)
	# ESC 退出 / 释放鼠标
	if event.is_action_pressed("ui_cancel"):
		# 不暂停(大本营有独立 UI),改成释放鼠标
		Input.set_mouse_mode(Input.MOUSE_MODE_VISIBLE)
	# TAB:把控制权转给 HomeBaseMenu(它的 _input 自己处理)
	# 这里**不**拦截 TAB,让 HomeBaseMenu 的 _input 收到
	# 注意:Godot _input 是所有节点都收到,我们信任 HomeBaseMenu 处理 TAB
	# E 键交互出口
	if event.is_action_pressed("interact") and _is_near_exit:
		_exit_to_home_world()


func _physics_process(delta: float) -> void:
	# 重力
	if not is_on_floor():
		velocity.y -= gravity * delta

	# 移动输入
	var input_dir: Vector2 = Input.get_vector("move_left", "move_right", "move_forward", "move_backward")
	var direction: Vector3 = (transform.basis * Vector3(input_dir.x, 0, input_dir.y)).normalized()
	if direction:
		velocity.x = direction.x * speed
		velocity.z = direction.z * speed
	else:
		velocity.x = move_toward(velocity.x, 0, speed * delta * 8)
		velocity.z = move_toward(velocity.z, 0, speed * delta * 8)

	move_and_slide()
	_check_exit_proximity()


## 检查是否接近出口
func _check_exit_proximity() -> void:
	if exit_marker == null:
		_is_near_exit = false
		return
	var dist: float = global_position.distance_to(exit_marker.global_position)
	var prev: bool = _is_near_exit
	_is_near_exit = dist <= exit_interact_radius
	if _is_near_exit != prev:
		# 状态变化(可以在这里触发 UI prompt)
		print("[HomeBasePlayer] 接近出口: %s" % _is_near_exit)


## 退出到 home_world
func _exit_to_home_world() -> void:
	if Engine.has_singleton("SceneManager"):
		SceneManager.goto_home_world()
	else:
		get_tree().change_scene_to_file(home_world_path)
	print("[HomeBasePlayer] 退出大本营")