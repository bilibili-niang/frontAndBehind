extends Node
## 对话数据:中庭世界(故乡)(2 NPC)
## Elder(故乡长者)— 主线引导
## Merchant(故乡行商)— 出发前补给
## 由 dialogue_database.gd 引用

const DialogueTree = preload("res://scripts/data/dialogue_tree.gd")

const DIALOGUES: Dictionary = {
	# ============================================================
	# === Elder(故乡长者)— 基础对话 ===
	# ============================================================
	&"elder_default": {
		"npc_id": &"elder",
		"start_id": "elder_intro",
		"lines": [
			{
				"id": "elder_intro",
				"speaker_id": &"elder",
				"text": "旅行者,你终于要出门了吗?",
				"choices": [
					{"text": "是的,出发去维罗纳", "next": "elder_verona"},
					{"text": "还没准备好", "next": "elder_ready"},
					{"text": "再见了", "next": "elder_bye"},
				],
			},
			{
				"id": "elder_verona",
				"speaker_id": &"elder",
				"text": "维罗纳是个好地方。记得去长河边坐坐,你会喜欢上那儿的傍晚。",
				"next": "elder_bye",
			},
			{
				"id": "elder_ready",
				"speaker_id": &"elder",
				"text": "别急,先去集市买些干粮和水。路上可没有这些。",
				"next": "elder_bye",
			},
			{
				"id": "elder_bye",
				"speaker_id": &"elder",
				"text": "愿风指引你的方向。",
				"next": "",
			},
		],
	},
	# ============================================================
	# === Merchant(故乡行商)— 基础对话 ===
	# ============================================================
	&"merchant_default": {
		"npc_id": &"merchant",
		"start_id": "merchant_intro",
		"lines": [
			{
				"id": "merchant_intro",
				"speaker_id": &"merchant",
				"text": "嘿,旅行者!出门前看看我的货?",
				"choices": [
					{"text": "有什么补给?", "next": "merchant_supply"},
					{"text": "只是看看", "next": "merchant_bye"},
				],
			},
			{
				"id": "merchant_supply",
				"speaker_id": &"merchant",
				"text": "干粮、净水、地图、防身刀。基础补给 ¥100 全套。",
				"next": "merchant_bye",
			},
			{
				"id": "merchant_bye",
				"speaker_id": &"merchant",
				"text": "路上小心!记得常回来看看!",
				"next": "",
			},
		],
	},
}