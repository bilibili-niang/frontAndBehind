extends Node3D
## Verron 维龙 NPC 实例(数据驱动 + 场景模板)
## 用法:把此 .tscn 实例化,自动从 npc_base.gd 加载数据
## 简化:为了避免再写一个 .tscn,本文件只生成一个工厂函数

const NPC_BASE = preload("res://scripts/world/npc_base.gd")
const NPC_SCENE_PATH := "res://scenes/world/npc_template.tscn"


## 工厂:在 parent 下创建指定 npc_id 的 NPC 节点
## 返回 NpcBase 实例
static func create(parent: Node3D, npc_id: StringName, pos: Vector3, scene_path: String = NPC_SCENE_PATH) -> Node3D:
	var packed: PackedScene = load(scene_path)
	if packed == null:
		push_error("[NpcFactory] 场景加载失败: %s" % scene_path)
		return null
	var inst: Node3D = packed.instantiate()
	if inst == null:
		push_error("[NpcFactory] 场景实例化失败: %s" % scene_path)
		return null
	parent.add_child(inst)
	inst.global_position = pos
	if inst is NPC_BASE:
		(inst as NPC_BASE).npc_id = npc_id
		# _ready 已经执行过,_apply_npc_data 不会自动跑
		(inst as NPC_BASE)._apply_npc_data()
	return inst