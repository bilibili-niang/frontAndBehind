extends Node
## 静态对话数据库(主入口)
## 数据已按国家拆分到 4 个子文件:
##   - dialogue_data_home.gd(故乡 Elder / Merchant)
##   - dialogue_data_verona.gd(维罗纳 Verron / Virel)
##   - dialogue_data_kingdoms.gd(朝雾 + 阿特卡里 Akashi / Hakari / Atkar / Layara)
##   - dialogue_data_northern.gd(霜火 + 万寿菊 + 红沙 Frost / Frega / Reiros / Cala / Hassan / Zari)
##
## 提供 API: get_dialogue(id) / get_dialogue_by_npc(npc_id) / get_all_dialog_ids() / has_dialogue()
##
## 字段含义:
##   id: 行 ID(对话树内唯一)
##   speaker_id: 说话者 NPC ID
##   text: 对话文字
##   choices: 选项列表(无 choices 时用 next 字段顺序推进)
##   next: 直接跳转的下一行 ID(没有 choices 时)
##   condition: 跳转条件(可选,目前仅文档化,不强制执行)
##   on_enter: 进入此句时触发的事件(可选,目前仅文档化)

const DialogueTree = preload("res://scripts/data/dialogue_tree.gd")
const DataHome = preload("res://scripts/data/dialogue_data_home.gd")
const DataVerona = preload("res://scripts/data/dialogue_data_verona.gd")
const DataKingdoms = preload("res://scripts/data/dialogue_data_kingdoms.gd")
const DataNorthern = preload("res://scripts/data/dialogue_data_northern.gd")

## 全部对话: 顶层 key 为 NPC 的 dialog_id(如 "verron_default")
## 合并自 4 个子文件
const DIALOGUES: Dictionary = {
	# 故乡(中庭世界)
	&"elder_default": DataHome.DIALOGUES[&"elder_default"],
	&"merchant_default": DataHome.DIALOGUES[&"merchant_default"],
	# 维罗纳王国
	&"verron_default": DataVerona.DIALOGUES[&"verron_default"],
	&"virel_default": DataVerona.DIALOGUES[&"virel_default"],
	# 朝雾王国
	&"akashi_default": DataKingdoms.DIALOGUES[&"akashi_default"],
	&"hakari_default": DataKingdoms.DIALOGUES[&"hakari_default"],
	# 阿特卡里联邦
	&"atkar_default": DataKingdoms.DIALOGUES[&"atkar_default"],
	&"layara_default": DataKingdoms.DIALOGUES[&"layara_default"],
	# 霜火共和国
	&"frost_default": DataNorthern.DIALOGUES[&"frost_default"],
	&"frega_default": DataNorthern.DIALOGUES[&"frega_default"],
	# 万寿菊共和国
	&"reiros_default": DataNorthern.DIALOGUES[&"reiros_default"],
	&"cala_default": DataNorthern.DIALOGUES[&"cala_default"],
	# 红沙王国
	&"hassan_default": DataNorthern.DIALOGUES[&"hassan_default"],
	&"zari_default": DataNorthern.DIALOGUES[&"zari_default"],
}

## 对话 ID 索引缓存(dialog_id -> DialogueTree 实例)
var _tree_cache: Dictionary = {}


func _ready() -> void:
	# 预构建索引(后续 get_dialogue 直接返回缓存)
	for dialog_id in DIALOGUES.keys():
		var data: Dictionary = DIALOGUES[dialog_id]
		var tree: DialogueTree = DialogueTree.new(
			data.get("lines", []),
			data.get("start_id", ""),
			data.get("npc_id", &"")
		)
		_tree_cache[dialog_id] = tree
	Engine.register_singleton("DialogueDatabase", self)
	print("[DialogueDatabase] 已就绪,%d 个对话" % DIALOGUES.size())


## 通过对话 ID 获取对话树(找不到返回空 DialogueTree)
func get_dialogue(dialog_id: StringName) -> DialogueTree:
	return _tree_cache.get(dialog_id, DialogueTree.new([], "", &""))


## 通过 NPC ID 获取默认对话(等价于 get_dialogue(NPC.dialog_id))
func get_dialogue_by_npc(npc_id: StringName) -> DialogueTree:
	# 用 NpcDatabase 反查 NPC 的 dialog_id
	if not Engine.has_singleton("NpcDatabase"):
		push_warning("[DialogueDatabase] NpcDatabase 单例未注册,无法反查 NPC")
		return DialogueTree.new([], "", &"")
	var db_node: Node = Engine.get_singleton("NpcDatabase")
	if db_node == null or not db_node.has_method("get_npc"):
		return DialogueTree.new([], "", &"")
	var npc: Dictionary = db_node.get_npc(npc_id)
	if npc.is_empty():
		push_warning("[DialogueDatabase] NPC 不存在: %s" % npc_id)
		return DialogueTree.new([], "", &"")
	var dialog_id: StringName = npc.get("dialog_id", &"")
	if dialog_id == &"":
		push_warning("[DialogueDatabase] NPC 无 dialog_id: %s" % npc_id)
		return DialogueTree.new([], "", &"")
	return get_dialogue(dialog_id)


## 列出全部对话 ID
func get_all_dialog_ids() -> Array:
	return DIALOGUES.keys()


## 检查对话 ID 是否存在
func has_dialogue(dialog_id: StringName) -> bool:
	return DIALOGUES.has(dialog_id)