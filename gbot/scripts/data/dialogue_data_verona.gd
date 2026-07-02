extends Node
## 对话数据:维罗纳王国(2 NPC)
## Verron(咖啡厅老板)— 完整对话树,含任务触发(关键 NPC)
## Virel(画家)— 基础对话
## 由 dialogue_database.gd 引用

const DialogueTree = preload("res://scripts/data/dialogue_tree.gd")

const DIALOGUES: Dictionary = {
	# ============================================================
	# === Verron(咖啡厅老板)— 完整对话树,含任务触发(关键 NPC) ===
	# ============================================================
	&"verron_default": {
		"npc_id": &"verron",
		"start_id": "verron_intro",
		"lines": [
			{
				"id": "verron_intro",
				"speaker_id": &"verron",
				"text": "啊,远道而来的旅行者!欢迎来到维罗纳王国。",
				"choices": [
					{"text": "你好,这里真美", "next": "verron_greet"},
					{"text": "想买杯咖啡", "next": "verron_buy_coffee"},
					{"text": "我在找人", "next": "verron_painter_quest"},
				],
			},
			{
				"id": "verron_greet",
				"speaker_id": &"verron",
				"text": "哈哈,喜欢这里就多待几天。维罗纳的傍晚最美,记得去长河边看看。",
				"next": "verron_food",
			},
			{
				"id": "verron_food",
				"speaker_id": &"verron",
				"text": "对了,要是饿了,我这儿有可颂、奶酪、马卡龙,都是本地口味。",
				"choices": [
					{"text": "来一份可颂", "next": "verron_end"},
					{"text": "我先逛逛", "next": "verron_end"},
				],
			},
			{
				"id": "verron_buy_coffee",
				"speaker_id": &"verron",
				"text": "好嘞!我亲手烘的豆子,一杯保准你忘不了。(¥15)",
				"next": "verron_thanks",
			},
			{
				"id": "verron_thanks",
				"speaker_id": &"verron",
				"text": "慢用。要是觉得好喝,下次再来啊!",
				"next": "verron_end",
			},
			{
				"id": "verron_painter_quest",
				"speaker_id": &"verron",
				"text": "找谁?哦...是 Virel 薇莱尔吧。她最近心情不好,丢了几幅画。",
				"next": "verron_painter_hint",
				"on_enter": "trigger_quest_painter_intro",
			},
			{
				"id": "verron_painter_hint",
				"speaker_id": &"verron",
				"text": "你沿着长河往东走,在紫晶大教堂门口应该能找到她。替我问她好。",
				"choices": [
					{"text": "我会去的", "next": "verron_painter_end"},
					{"text": "她丢了什么画?", "next": "verron_painter_detail"},
				],
			},
			{
				"id": "verron_painter_detail",
				"speaker_id": &"verron",
				"text": "好像是三幅印象派风景画。她说被城里的小混混拿走了。",
				"next": "verron_painter_end",
			},
			{
				"id": "verron_painter_end",
				"speaker_id": &"verron",
				"text": "那就拜托你了。回头帮我问问她好。",
				"next": "verron_end",
			},
			{
				"id": "verron_end",
				"speaker_id": &"verron",
				"text": "路上小心啊,旅行者!",
				"next": "",
			},
		],
	},
	# ============================================================
	# === Virel(画家)— 基础对话 ===
	# ============================================================
	&"virel_default": {
		"npc_id": &"virel",
		"start_id": "virel_intro",
		"lines": [
			{
				"id": "virel_intro",
				"speaker_id": &"virel",
				"text": "你好,旅行者。我是 Virel,一个画画的。",
				"choices": [
					{"text": "你的画很好看", "next": "virel_thanks"},
					{"text": "听说你丢了画?", "next": "virel_lost"},
					{"text": "我只是路过", "next": "virel_bye"},
				],
			},
			{
				"id": "virel_thanks",
				"speaker_id": &"virel",
				"text": "谢谢...不过最近没什么心情画。",
				"next": "virel_bye",
			},
			{
				"id": "virel_lost",
				"speaker_id": &"virel",
				"text": "是啊。三幅印象派风景画,被城里的小混混拿走了。",
				"next": "virel_lost_ask",
			},
			{
				"id": "virel_lost_ask",
				"speaker_id": &"virel",
				"text": "要是你能帮我找回来,我愿意送一幅新作给你。",
				"choices": [
					{"text": "我愿意帮忙", "next": "virel_quest_accept"},
					{"text": "我考虑考虑", "next": "virel_bye"},
				],
				"on_enter": "trigger_quest_painter",
			},
			{
				"id": "virel_quest_accept",
				"speaker_id": &"virel",
				"text": "太感谢了!去城南的红酒街问问,那群混混经常在那儿。",
				"next": "virel_bye",
			},
			{
				"id": "virel_bye",
				"speaker_id": &"virel",
				"text": "再见了,祝你在维罗纳玩得开心。",
				"next": "",
			},
		],
	},
}