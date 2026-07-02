extends Resource
## 角色基类(数据资源)
## 定义 3 角色系统的通用数据:属性、等级、经验、技能、装备槽
## 子类:菜虚鲲 / 马老师 / 东北刀哥
## 用法:CharacterBase.new() 创建实例,或 preload(".tres") 加载持久化数据

class_name CharacterBase

# === 基础标识 ===
## 角色唯一 ID(小写英文 + 数字)
var id: String = ""
## 显示名称(中文)
var display_name: String = ""
## 职业名(唱跳师 / 武师 / 刀客)
var profession: String = ""

# === 战斗风格 ===
## 战斗风格:auto(挂机)/ semi(半自动)/ manual(手动)
var archetype: String = "auto"
## 视觉色(角色标识色)
var visual_color: Color = Color.WHITE

# === 属性 ===
## 主属性 ID(intelligence / strength)
var main_stat: String = ""
## 副属性 ID(agility / constitution)
var sub_stat: String = ""
## 基础攻击力
var base_attack: int = 10
## 基础防御力
var base_defense: int = 10
## 基础生命值
var base_max_hp: int = 100

# === 等级系统 ===
## 当前等级 1-100
var level: int = 1
## 当前经验值 0-999
var experience: int = 0
## 等级上限
const MAX_LEVEL: int = 100
## 升级所需经验公式:100 + (level - 1) * 50
const XP_BASE: int = 100
const XP_PER_LEVEL: int = 50

# === 技能 ===
## 普攻名称
var basic_attack_name: String = "普攻"
## 技能名称列表(3 个主动技能)
var skills: Array[String] = []
## 大招名称
var ultimate_name: String = "大招"

# === 装备槽(3 槽) ===
## 武器槽(weapon) — 篮球 / 接化发手套 / 大刀
var weapon_id: String = ""
## 饰品槽(accessory) — 项链 / 手环 / 戒指
var accessory_id: String = ""
## 时装槽(fashion) — 服装外观
var fashion_id: String = ""

# === 状态 ===
## 是否已解锁
var is_unlocked: bool = false


## 获取升级所需经验
func get_xp_required_for_next_level() -> int:
	return XP_BASE + (level - 1) * XP_PER_LEVEL


## 获取经验百分比(0.0-1.0)
func get_xp_progress() -> float:
	var required: int = get_xp_required_for_next_level()
	if required <= 0:
		return 0.0
	return float(experience) / float(required)


## 获取当前等级总属性(随等级线性提升)
func get_level_bonus() -> int:
	return (level - 1) * 2


## 获取当前实际攻击力(基础 + 等级加成)
func get_attack() -> int:
	return base_attack + get_level_bonus()


## 获取当前实际防御力
func get_defense() -> int:
	return base_defense + int(get_level_bonus() * 0.5)


## 获取当前实际最大 HP
func get_max_hp() -> int:
	return base_max_hp + get_level_bonus() * 5


## 获取所有技能名(含普攻 + 大招)
func get_all_skill_names() -> Array[String]:
	var all_skills: Array[String] = []
	all_skills.append(basic_attack_name)
	for s in skills:
		all_skills.append(s)
	all_skills.append(ultimate_name)
	return all_skills


## 验证数据完整性(子类 _init 后调用)
func validate() -> bool:
	if id.is_empty():
		push_error("[CharacterBase] id 为空")
		return false
	if display_name.is_empty():
		push_error("[CharacterBase] display_name 为空")
		return false
	if archetype not in ["auto", "semi", "manual"]:
		push_error("[CharacterBase] archetype 非法: %s" % archetype)
		return false
	return true


## 转字典(用于持久化)
func to_dict() -> Dictionary:
	return {
		"id": id,
		"level": level,
		"experience": experience,
		"is_unlocked": is_unlocked,
		"weapon_id": weapon_id,
		"accessory_id": accessory_id,
		"fashion_id": fashion_id,
	}


## 从字典恢复(用于读取存档)
func from_dict(data: Dictionary) -> void:
	level = data.get("level", 1)
	experience = data.get("experience", 0)
	is_unlocked = data.get("is_unlocked", false)
	weapon_id = data.get("weapon_id", "")
	accessory_id = data.get("accessory_id", "")
	fashion_id = data.get("fashion_id", "")
