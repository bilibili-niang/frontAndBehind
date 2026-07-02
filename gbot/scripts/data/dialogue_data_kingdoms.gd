extends Node
## 对话数据:朝雾王国 + 阿特卡里联邦(4 NPC)
## Akashi(温泉老板娘) + Hakari(渔民)— 朝雾
## Atkar(导游) + Layara(香料商)— 阿特卡里
## 由 dialogue_database.gd 引用

const DialogueTree = preload("res://scripts/data/dialogue_tree.gd")

const DIALOGUES: Dictionary = {
	# ============================================================
	# === Akashi(温泉老板娘)— 基础对话 ===
	# ============================================================
	&"akashi_default": {
		"npc_id": &"akashi",
		"start_id": "akashi_intro",
		"lines": [
			{
				"id": "akashi_intro",
				"speaker_id": &"akashi",
				"text": "いらっしゃいませ。欢迎来到雾温泉。",
				"choices": [
					{"text": "想泡温泉", "next": "akashi_bath"},
					{"text": "这里有什么好吃的?", "next": "akashi_food"},
					{"text": "打扰了", "next": "akashi_bye"},
				],
			},
			{
				"id": "akashi_bath",
				"speaker_id": &"akashi",
				"text": "我们这儿有室内和露天两种,室外的可以看到雾峰哦。",
				"next": "akashi_price",
			},
			{
				"id": "akashi_price",
				"speaker_id": &"akashi",
				"text": "一晚住宿加泡汤,¥680 双人房。",
				"next": "akashi_bye",
			},
			{
				"id": "akashi_food",
				"speaker_id": &"akashi",
				"text": "怀石料理、拉面、寿司都有。最推荐我们的和果子。",
				"next": "akashi_bye",
			},
			{
				"id": "akashi_bye",
				"speaker_id": &"akashi",
				"text": "またお越しください。再见。",
				"next": "",
			},
		],
	},
	# ============================================================
	# === Hakari(渔民)— 基础对话 ===
	# ============================================================
	&"hakari_default": {
		"npc_id": &"hakari",
		"start_id": "hakari_intro",
		"lines": [
			{
				"id": "hakari_intro",
				"speaker_id": &"hakari",
				"text": "哟,客人!今早的鲷鱼可是我亲手钓的。",
				"choices": [
					{"text": "早上几点出海?", "next": "hakari_sea"},
					{"text": "买两条尝尝", "next": "hakari_buy"},
					{"text": "我先走了", "next": "hakari_bye"},
				],
			},
			{
				"id": "hakari_sea",
				"speaker_id": &"hakari",
				"text": "凌晨三点啊,赶在雾峰日出之前,那会儿鱼最多。",
				"next": "hakari_bye",
			},
			{
				"id": "hakari_buy",
				"speaker_id": &"hakari",
				"text": "好嘞!¥30 一条,做成刺身最棒。",
				"next": "hakari_bye",
			},
			{
				"id": "hakari_bye",
				"speaker_id": &"hakari",
				"text": "慢走啊!下次再来!",
				"next": "",
			},
		],
	},
	# ============================================================
	# === Atkar(导游)— 基础对话 ===
	# ============================================================
	&"atkar_default": {
		"npc_id": &"atkar",
		"start_id": "atkar_intro",
		"lines": [
			{
				"id": "atkar_intro",
				"speaker_id": &"atkar",
				"text": "你好啊,旅行者!想参观大金字塔吗?",
				"choices": [
					{"text": "带我去看看", "next": "atkar_tour"},
					{"text": "这里有什么传说?", "next": "atkar_legend"},
					{"text": "不,谢谢", "next": "atkar_bye"},
				],
			},
			{
				"id": "atkar_tour",
				"speaker_id": &"atkar",
				"text": "好!¥50 一日游,我带你去看金字塔内部。",
				"next": "atkar_bye",
			},
			{
				"id": "atkar_legend",
				"speaker_id": &"atkar",
				"text": "传说金字塔下藏着法老的秘密通道,通向长河之源。",
				"next": "atkar_bye",
			},
			{
				"id": "atkar_bye",
				"speaker_id": &"atkar",
				"text": "沙漠里小心迷路,记得带水。",
				"next": "",
			},
		],
	},
	# ============================================================
	# === Layara(香料商)— 基础对话 ===
	# ============================================================
	&"layara_default": {
		"npc_id": &"layara",
		"start_id": "layara_intro",
		"lines": [
			{
				"id": "layara_intro",
				"speaker_id": &"layara",
				"text": "嗨!来看看香料吗?我从长河上游带的货。",
				"choices": [
					{"text": "有藏红花吗?", "next": "layara_saffron"},
					{"text": "买一份香料套装", "next": "layara_set"},
					{"text": "不了", "next": "layara_bye"},
				],
			},
			{
				"id": "layara_saffron",
				"speaker_id": &"layara",
				"text": "有有有!¥200 一小撮,泡茶最香。",
				"next": "layara_bye",
			},
			{
				"id": "layara_set",
				"speaker_id": &"layara",
				"text": "香料套装 ¥65,有孜然、辣椒、姜黄三种。",
				"next": "layara_bye",
			},
			{
				"id": "layara_bye",
				"speaker_id": &"layara",
				"text": "下次再来啊!",
				"next": "",
			},
		],
	},
}