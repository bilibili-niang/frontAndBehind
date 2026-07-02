extends Node
## 静态 NPC 数据库(14 NPC,按国家分组)
## 提供 O(1) 查询 + 按国家过滤 + 全部 NPC 列表
## 单例,通过 NpcDatabase 节点访问

## 14 NPC 虚构名(基于玩法定义 §七 / §七.2-7.7 国家列表)
const NPC_LIST: Array[Dictionary] = [
	# === 维罗纳王国(原型:欧风) ===
	{
		"id": &"verron",
		"display_name": "Verron 维龙",
		"archetype": "咖啡厅老板",
		"description": "在维罗纳长河畔开了 30 年咖啡厅的中年男人,精通烘焙,喜欢给旅行者讲故事。",
		"country": &"verona_kingdom",
		"dialog_id": &"verron_default",
		"icon_color": Color(0.55, 0.35, 0.15),  # 棕色(咖啡色)
	},
	{
		"id": &"virel",
		"display_name": "Virel 薇莱尔",
		"archetype": "画家",
		"description": "印象派女画家,最近心情不好,丢了几幅画作,在城里四处打听。",
		"country": &"verona_kingdom",
		"dialog_id": &"virel_default",
		"icon_color": Color(0.65, 0.45, 0.75),  # 紫色(印象派)
	},
	# === 朝雾王国(原型:东方岛国) ===
	{
		"id": &"akashi",
		"display_name": "Akashi 明石",
		"archetype": "温泉老板娘",
		"description": "雾温泉旅馆的女主人,和服优雅,精通茶道,说话轻声细语。",
		"country": &"asahi_kingdom",
		"dialog_id": &"akashi_default",
		"icon_color": Color(0.85, 0.45, 0.55),  # 樱粉
	},
	{
		"id": &"hakari",
		"display_name": "Hakari 羽雁",
		"archetype": "渔民",
		"description": "千樱道边的小渔民,皮肤黝黑,会用本地话讲海上故事。",
		"country": &"asahi_kingdom",
		"dialog_id": &"hakari_default",
		"icon_color": Color(0.40, 0.55, 0.70),  # 海蓝
	},
	# === 阿特卡里联邦(原型:沙漠古文明) ===
	{
		"id": &"atkar",
		"display_name": "Atkar 阿特卡",
		"archetype": "导游",
		"description": "大金字塔的本地导游,精通象形文字,会给游客讲法老传说。",
		"country": &"atkari_federation",
		"dialog_id": &"atkar_default",
		"icon_color": Color(0.95, 0.78, 0.30),  # 黄沙金
	},
	{
		"id": &"layara",
		"display_name": "Layara 拉拉",
		"archetype": "香料商",
		"description": "长河边的香料摊女商人,会用三种语言招呼客人,笑容灿烂。",
		"country": &"atkari_federation",
		"dialog_id": &"layara_default",
		"icon_color": Color(0.90, 0.50, 0.30),  # 辣椒橙
	},
	# === 霜火共和国(原型:北欧极地) ===
	{
		"id": &"frost",
		"display_name": "Frost 弗罗斯特",
		"archetype": "猎人",
		"description": "霜火山上的老猎人,蓄着大胡子,会用雪橇带你穿越冰川。",
		"country": &"frostfire_republic",
		"dialog_id": &"frost_default",
		"icon_color": Color(0.55, 0.70, 0.85),  # 冰蓝
	},
	{
		"id": &"frega",
		"display_name": "Frega 弗蕾加",
		"archetype": "温泉老板",
		"description": "霜蓝温泉的女老板,性格豪爽,会用雪原酸奶招待客人。",
		"country": &"frostfire_republic",
		"dialog_id": &"frega_default",
		"icon_color": Color(0.45, 0.65, 0.80),  # 霜蓝
	},
	# === 万寿菊共和国(原型:中美洲) ===
	{
		"id": &"reiros",
		"display_name": "Reiros 雷罗斯",
		"archetype": "菊花祭祭司",
		"description": "菊花祭坛的老祭司,脸上有彩绘,会用部族古语祝福旅人。",
		"country": &"marigold_republic",
		"dialog_id": &"reiros_default",
		"icon_color": Color(1.00, 0.60, 0.20),  # 万寿菊橙
	},
	{
		"id": &"cala",
		"display_name": "Cala 卡拉",
		"archetype": "厨师",
		"description": "万寿菊圣城的女厨师,Tacos 做得一绝,笑声爽朗。",
		"country": &"marigold_republic",
		"dialog_id": &"cala_default",
		"icon_color": Color(0.95, 0.45, 0.30),  # 辣椒红
	},
	# === 红沙王国(原型:北非) ===
	{
		"id": &"hassan",
		"display_name": "Hassan 哈桑",
		"archetype": "商人",
		"description": "红沙市集的老商人,精明能干,会用算盘讲价。",
		"country": &"redsand_kingdom",
		"dialog_id": &"hassan_default",
		"icon_color": Color(0.80, 0.35, 0.30),  # 红沙
	},
	{
		"id": &"zari",
		"display_name": "Zari 扎里",
		"archetype": "陶艺师",
		"description": "天青城的年轻陶艺师,会用红泥做出彩色瓷器。",
		"country": &"redsand_kingdom",
		"dialog_id": &"zari_default",
		"icon_color": Color(0.85, 0.55, 0.40),  # 陶土色
	},
	# === 中庭世界(故乡,默认) ===
	{
		"id": &"elder",
		"display_name": "Elder 长老",
		"archetype": "故乡长者",
		"description": "中庭世界的村长,会在玩家出门前给与祝福。",
		"country": &"midrealm",
		"dialog_id": &"elder_default",
		"icon_color": Color(0.70, 0.70, 0.65),  # 米黄
	},
	{
		"id": &"merchant",
		"display_name": "Merchant 行商",
		"archetype": "旅行商人",
		"description": "在中庭世界四处游走的旅行商人,售卖基础补给。",
		"country": &"midrealm",
		"dialog_id": &"merchant_default",
		"icon_color": Color(0.60, 0.55, 0.50),  # 灰褐
	},
]

## ID -> NPC 字典 索引(_ready 时构建,O(1) 查询)
var _by_id: Dictionary = {}


func _ready() -> void:
	_build_index()
	Engine.register_singleton("NpcDatabase", self)
	print("[NpcDatabase] 已就绪,%d 个 NPC" % NPC_LIST.size())


## 构建 ID 索引
func _build_index() -> void:
	_by_id.clear()
	for npc in NPC_LIST:
		var id: StringName = npc.get("id", &"")
		if id == &"":
			push_warning("[NpcDatabase] NPC 缺少 id 字段,跳过")
			continue
		if _by_id.has(id):
			push_warning("[NpcDatabase] 重复 NPC id: %s" % id)
			continue
		_by_id[id] = npc


## 通过 ID 获取 NPC 字典(找不到返回空字典)
func get_npc(id: StringName) -> Dictionary:
	return _by_id.get(id, {})


## 获取所有 NPC 字典(按国家分组)
func get_all() -> Array:
	return NPC_LIST.duplicate()


## 按国家过滤 NPC
func get_npcs_by_country(country: StringName) -> Array:
	var result: Array = []
	for npc in NPC_LIST:
		if npc.get("country", &"") == country:
			result.append(npc)
	return result


## 获取 NPC 显示名(找不到返回 "?")
func get_display_name(id: StringName) -> String:
	var npc: Dictionary = get_npc(id)
	return npc.get("display_name", "?")


## 获取 NPC 视觉颜色(找不到返回白色)
func get_icon_color(id: StringName) -> Color:
	var npc: Dictionary = get_npc(id)
	return npc.get("icon_color", Color.WHITE)


## 获取所有国家 ID 列表
func get_all_countries() -> Array:
	var countries: Dictionary = {}
	for npc in NPC_LIST:
		var c: StringName = npc.get("country", &"")
		if c != &"":
			countries[c] = true
	return countries.keys()