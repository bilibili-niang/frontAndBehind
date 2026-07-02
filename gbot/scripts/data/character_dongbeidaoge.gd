extends "res://scripts/data/character_base.gd"
## 东北刀哥(刀客 · 手动型)
## 原型梗:东北刀哥(开瓢)
## 战斗风格:手动(全手动操作)
## 视觉色:红色
## 参考:玩法定义 v0.3.2 §7.0.3


func _init() -> void:
	id = "dongbeidaoge"
	display_name = "东北刀哥"
	profession = "刀客"
	archetype = "manual"  # 手动
	visual_color = Color(0.85, 0.2, 0.2)  # 红色(东北花袄)
	main_stat = "strength"  # 主属性:力量(普攻伤害 +25%)
	sub_stat = "agility"  # 副属性:敏捷(暴击率 +15%)
	base_attack = 110
	base_defense = 50
	base_max_hp = 110
	# 技能
	basic_attack_name = "砍"  # 普攻:近战挥刀
	skills = ["横劈", "跳劈", "开瓢"]  # 3 个主动技能
	ultimate_name = "削你"  # 大招
	is_unlocked = false  # 需完成"开瓢传说"任务解锁
