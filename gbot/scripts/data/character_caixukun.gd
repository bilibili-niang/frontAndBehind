extends "res://scripts/data/character_base.gd"
## 菜虚鲲(唱跳师 · 挂机型)
## 原型梗:蔡徐坤(唱跳 rap 篮球)
## 战斗风格:挂机(自动释放普攻 + 技能)
## 视觉色:金色
## 参考:玩法定义 v0.3.2 §7.0.1


func _init() -> void:
	id = "caixukun"
	display_name = "菜虚鲲"
	profession = "唱跳师"
	archetype = "auto"  # 挂机
	visual_color = Color(1.0, 0.85, 0.3)  # 金色
	main_stat = "intelligence"  # 主属性:智力(技能伤害 +20%)
	sub_stat = "agility"  # 副属性:敏捷(攻速 +10%)
	base_attack = 80
	base_defense = 40
	base_max_hp = 100
	# 技能
	basic_attack_name = "篮球投掷"  # 普攻:远程投掷
	skills = ["唱跳音波", "Rap 节奏", "打篮球"]  # 3 个主动技能
	ultimate_name = "鸡你太美"  # 大招
	# 菜虚鲲默认解锁(玩法定义 §1.5.4)
	is_unlocked = true
