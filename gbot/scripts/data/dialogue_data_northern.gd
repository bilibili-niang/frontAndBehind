extends Node
## 对话数据:霜火共和国 + 万寿菊共和国 + 红沙王国(6 NPC)
## Frost(猎人) + Frega(温泉老板)— 霜火
## Reiros(菊花祭祭司) + Cala(厨师)— 万寿菊
## Hassan(商人) + Zari(陶艺师)— 红沙
## 由 dialogue_database.gd 引用

const DialogueTree = preload("res://scripts/data/dialogue_tree.gd")

const DIALOGUES: Dictionary = {
	# ============================================================
	# === Frost(猎人)— 基础对话 ===
	# ============================================================
	&"frost_default": {
		"npc_id": &"frost",
		"start_id": "frost_intro",
		"lines": [
			{
				"id": "frost_intro",
				"speaker_id": &"frost",
				"text": "呵,陌生人。来霜火山可不简单,你需要准备。",
				"choices": [
					{"text": "山上有什么?", "next": "frost_mountain"},
					{"text": "你能带我走一趟吗?", "next": "frost_guide"},
					{"text": "我只是看看", "next": "frost_bye"},
				],
			},
			{
				"id": "frost_mountain",
				"speaker_id": &"frost",
				"text": "巨狼、极光、火山。运气好的话还能看到霜火湖里的精灵。",
				"next": "frost_bye",
			},
			{
				"id": "frost_guide",
				"speaker_id": &"frost",
				"text": "可以。但我得先看看你的装备。¥200 一趟。",
				"next": "frost_bye",
			},
			{
				"id": "frost_bye",
				"speaker_id": &"frost",
				"text": "路上小心巨狼。",
				"next": "",
			},
		],
	},
	# ============================================================
	# === Frega(温泉老板)— 基础对话 ===
	# ============================================================
	&"frega_default": {
		"npc_id": &"frega",
		"start_id": "frega_intro",
		"lines": [
			{
				"id": "frega_intro",
				"speaker_id": &"frega",
				"text": "哈!远道而来啊!快进来暖暖身子!",
				"choices": [
					{"text": "这里真暖和", "next": "frega_warm"},
					{"text": "来一份发酵鱼", "next": "frega_food"},
					{"text": "我是来买羊毛的", "next": "frega_wool"},
					{"text": "走了", "next": "frega_bye"},
				],
			},
			{
				"id": "frega_warm",
				"speaker_id": &"frega",
				"text": "我们霜火山下的温泉可是全北欧最暖的!¥80 一晚。",
				"next": "frega_bye",
			},
			{
				"id": "frega_food",
				"speaker_id": &"frega",
				"text": "发酵鱼配雪原酸奶,本地特色。¥80 一份。",
				"next": "frega_bye",
			},
			{
				"id": "frega_wool",
				"speaker_id": &"frega",
				"text": "毛衣 ¥450,小皮草 ¥280。都是自家做的。",
				"next": "frega_bye",
			},
			{
				"id": "frega_bye",
				"speaker_id": &"frega",
				"text": "再见了!下次来记得带点家乡的故事!",
				"next": "",
			},
		],
	},
	# ============================================================
	# === Reiros(菊花祭祭司)— 基础对话 ===
	# ============================================================
	&"reiros_default": {
		"npc_id": &"reiros",
		"start_id": "reiros_intro",
		"lines": [
			{
				"id": "reiros_intro",
				"speaker_id": &"reiros",
				"text": "欢迎来到万寿菊圣城。我是 Reiros,菊花祭的祭司。",
				"choices": [
					{"text": "菊花祭是什么?", "next": "reiros_festival"},
					{"text": "请给我祝福", "next": "reiros_bless"},
					{"text": "打扰了", "next": "reiros_bye"},
				],
			},
			{
				"id": "reiros_festival",
				"speaker_id": &"reiros",
				"text": "纪念先祖的节日。这一天,亡者的灵魂会回到人间,我们用万寿菊引路。",
				"next": "reiros_bye",
			},
			{
				"id": "reiros_bless",
				"speaker_id": &"reiros",
				"text": "愿先祖保佑你,旅行者。",
				"next": "reiros_bye",
			},
			{
				"id": "reiros_bye",
				"speaker_id": &"reiros",
				"text": "愿万寿菊永远指引你的路。",
				"next": "",
			},
		],
	},
	# ============================================================
	# === Cala(厨师)— 基础对话 ===
	# ============================================================
	&"cala_default": {
		"npc_id": &"cala",
		"start_id": "cala_intro",
		"lines": [
			{
				"id": "cala_intro",
				"speaker_id": &"cala",
				"text": "哈!哈!哈!来尝尝我的 Tacos!",
				"choices": [
					{"text": "来一份 Tacos", "next": "cala_tacos"},
					{"text": "你做饭多久了?", "next": "cala_history"},
					{"text": "不了", "next": "cala_bye"},
				],
			},
			{
				"id": "cala_tacos",
				"speaker_id": &"cala",
				"text": "好嘞!¥15 一份,5 种馅料任选!",
				"next": "cala_bye",
			},
			{
				"id": "cala_history",
				"speaker_id": &"cala",
				"text": "我从奶奶那学的。她在菊花祭上做了 60 年饭。",
				"next": "cala_bye",
			},
			{
				"id": "cala_bye",
				"speaker_id": &"cala",
				"text": "下次再来!记得带朋友!",
				"next": "",
			},
		],
	},
	# ============================================================
	# === Hassan(商人)— 基础对话 ===
	# ============================================================
	&"hassan_default": {
		"npc_id": &"hassan",
		"start_id": "hassan_intro",
		"lines": [
			{
				"id": "hassan_intro",
				"speaker_id": &"hassan",
				"text": "欢迎欢迎!红沙市集什么都有!",
				"choices": [
					{"text": "有塔吉锅吗?", "next": "hassan_tagine"},
					{"text": "买一块小地毯", "next": "hassan_carpet"},
					{"text": "我只是看看", "next": "hassan_bye"},
				],
			},
			{
				"id": "hassan_tagine",
				"speaker_id": &"hassan",
				"text": "塔吉锅 ¥50 一份,羊肉和蔬菜的,香气扑鼻!",
				"next": "hassan_bye",
			},
			{
				"id": "hassan_carpet",
				"speaker_id": &"hassan",
				"text": "小地毯 ¥320,纯手工编织,带回国给朋友最合适。",
				"next": "hassan_bye",
			},
			{
				"id": "hassan_bye",
				"speaker_id": &"hassan",
				"text": "再会!祝你旅途顺利!",
				"next": "",
			},
		],
	},
	# ============================================================
	# === Zari(陶艺师)— 基础对话 ===
	# ============================================================
	&"zari_default": {
		"npc_id": &"zari",
		"start_id": "zari_intro",
		"lines": [
			{
				"id": "zari_intro",
				"speaker_id": &"zari",
				"text": "你好啊,看看我的瓷器?",
				"choices": [
					{"text": "这些怎么做的?", "next": "zari_how"},
					{"text": "买一件瓷器", "next": "zari_buy"},
					{"text": "不打扰了", "next": "zari_bye"},
				],
			},
			{
				"id": "zari_how",
				"speaker_id": &"zari",
				"text": "用红沙海的红泥,窑烧 3 天,再彩绘。我们天青城的传统。",
				"next": "zari_bye",
			},
			{
				"id": "zari_buy",
				"speaker_id": &"zari",
				"text": "瓷器 ¥500 一件,可以盛水也可以做摆设。",
				"next": "zari_bye",
			},
			{
				"id": "zari_bye",
				"speaker_id": &"zari",
				"text": "路上小心,别打碎了哦。",
				"next": "",
			},
		],
	},
}