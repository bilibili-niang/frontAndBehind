extends StaticBody3D
## 通用 NPC 节点(数据驱动)
## 用法:
##   1. 在场景中创建 StaticBody3D + 子节点(CollisionShape3D + MeshInstance3D + Label3D)
##   2. 挂 npc_base.gd 脚本
##   3. 在 Inspector 填 npc_id(对应 NpcDatabase 中 ID)
##   4. 玩家走近按 E -> DialogueSystem.start_dialogue(npc_id)
## 通过 Inspector 暴露 npc_id / display_name(头顶文字)即可,无需每个 NPC 写一个脚本

class_name NpcBase

## NPC ID(对应 NpcDatabase;如 "verron")
@export var npc_id: StringName = &""
## 头顶名字(留空则从数据库读)
@export var display_name_override: String = ""
## 视觉颜色覆盖(留空则从数据库读)
@export var color_override: Color = Color(0, 0, 0, 0)  # alpha=0 表示用数据库
## 触发半径(米,玩家进入此距离可按 E 交互)
@export var interact_radius: float = 2.5

## 头顶 Label3D 节点
@onready var name_label: Label3D = $NameLabel
## 身体 Mesh 节点
@onready var body_mesh: MeshInstance3D = $BodyMesh

## 信号:玩家按 E 触发对话
signal interacted(npc_id: StringName)

## 是否在交互范围内
var _player_in_range: bool = false
## 引用玩家
var _player: Node3D = null


func _ready() -> void:
	add_to_group("npcs")
	_apply_npc_data()
	# 监听 dialogue_ended,确保玩家离开对话后能再次交互
	if Engine.has_singleton("DialogueSystem"):
		DialogueSystem.dialogue_ended.connect(_on_dialogue_ended)


func _process(_delta: float) -> void:
	if _player == null:
		_player = _find_player()
		return
	var dist: float = global_position.distance_to(_player.global_position)
	_player_in_range = dist <= interact_radius


func _input(event: InputEvent) -> void:
	if not _player_in_range:
		return
	# 仅在未激活对话时响应
	if Engine.has_singleton("DialogueSystem") and DialogueSystem.is_dialogue_active():
		return
	if event.is_action_pressed("interact"):
		_try_interact()


## 应用 NPC 数据(从数据库填充头顶名字 + 身体颜色)
func _apply_npc_data() -> void:
	if not Engine.has_singleton("NpcDatabase"):
		return
	var db_node: Node = Engine.get_singleton("NpcDatabase")
	if db_node == null or not db_node.has_method("get_npc"):
		return
	var npc: Dictionary = db_node.get_npc(npc_id)
	if npc.is_empty():
		push_warning("[NpcBase] NPC 数据为空: %s" % npc_id)
		return

	# 头顶名字
	var label_text: String = display_name_override
	if label_text == "":
		label_text = npc.get("display_name", "?")
	if name_label:
		name_label.text = label_text

	# 身体颜色
	var color: Color = color_override
	if color.a == 0.0:
		color = npc.get("icon_color", Color.WHITE)
	if body_mesh:
		var mat: StandardMaterial3D = body_mesh.get_active_material(0) as StandardMaterial3D
		if mat == null:
			mat = StandardMaterial3D.new()
		mat.albedo_color = color
		body_mesh.set_surface_override_material(0, mat)


## 查找玩家节点
func _find_player() -> Node3D:
	var players: Array = get_tree().get_nodes_in_group("player")
	if players.is_empty():
		return null
	return players[0]


## 尝试交互
func _try_interact() -> void:
	if npc_id == &"":
		push_warning("[NpcBase] npc_id 未设置,无法交互")
		return
	interacted.emit(npc_id)
	if Engine.has_singleton("DialogueSystem"):
		DialogueSystem.start_dialogue(npc_id)


## 对话结束回调(目前无需操作,保留扩展)
func _on_dialogue_ended(_npc_id: StringName) -> void:
	pass