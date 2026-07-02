extends Resource
## NPC 数据资源(基于玩法定义 §七 国家/NPC 虚构名)
## 所有 NPC 字段都是静态数据,运行时只读
## 通过 NpcDatabase 单例访问,不要直接 new()

class_name NpcData

## NPC 唯一 ID(如 "verron")
@export var id: StringName = &""
## 显示名(含中英,如 "Verron 维龙")
@export var display_name: String = ""
## 职业(咖啡厅老板 / 画家 / 渔民 等)
@export var archetype: String = ""
## 简介(2-4 句,用于头顶气泡或对话起始)
@export_multiline var description: String = ""
## 所属国家 ID(verona_kingdom / asahi_kingdom 等)
@export var country: StringName = &""
## 关联对话 ID(默认对话树入口)
@export var dialog_id: StringName = &""
## NPC 视觉颜色(用于头顶名字标签 / UI 配色)
@export var icon_color: Color = Color.WHITE


## 检查 NPC 数据是否有效
func is_valid() -> bool:
	return id != &"" and not display_name.is_empty()