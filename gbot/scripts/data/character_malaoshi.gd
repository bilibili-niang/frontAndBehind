extends "res://scripts/data/character_base.gd"
## 马老师(武师 · 半自动型)
## 原型梗:马保国(接化发)
## 战斗风格:半自动(自动普攻 + 手动技能)
## 视觉色:灰色
## 参考:玩法定义 v0.3.2 §7.0.2


func _init() -> void:
	id = "malaoshi"
	display_name = "马老师"
	profession = "武师"
	archetype = "semi"  # 半自动
	visual_color = Color(0.55, 0.55, 0.6)  # 灰色(太极服)
	main_stat = "strength"  # 主属性:力量(普攻伤害 +20%)
	sub_stat = "constitution"  # 副属性:体质(生命值 +15%)
	base_attack = 90
	base_defense = 60
	base_max_hp = 120
	# 技能
	basic_attack_name = "接"  # 普攻:近战拳击
	skills = ["化", "发"]  # 2 个主动技能(大招算独立)
	ultimate_name = "闪电五连鞭"  # 大招
	# 备注:被动"耗子尾汁"在技能系统集成时单独处理
	is_unlocked = false  # 需完成"接化发"任务解锁
