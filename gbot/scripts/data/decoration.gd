extends Resource
## 装饰数据(单件)
## 与家具类似,但语义上是"纯美化装饰",不增加功能性 buff
## 大本营场景中可放置的装饰品:墙面挂件/地面摆件/天花板吊灯/角落摆件等
## API: see DecorationDatabase(后续模块)

class_name Decoration

## 唯一 id
@export var id: String = ""
## 显示名称(中文)
@export var display_name: String = ""
## 类别: wall / floor / ceiling / corner
@export var category: String = "decoration"
## 价格(分,人民币;1 元 = 100 分)
@export var price_cents: int = 0
## 3D mesh 标识(用于生成 BoxMesh 占位渲染)
@export var mesh_id: String = "box_small"
## 图标主色(用于 UI 渲染)
@export var icon_color: Color = Color.WHITE
## 描述 / 来源说明
@export var description: String = ""


## 获取分类中文名(用于 UI 显示)
## 匹配不到时返回 "其他"
func get_category_label() -> String:
	match category:
		"wall":
			return "墙面"
		"floor":
			return "地面"
		"ceiling":
			return "天花板"
		"corner":
			return "角落"
		_:
			return "其他"


## 获取价格(元,float)
## 内部存储为分,UI 显示时换算
func get_price_yuan() -> float:
	return float(price_cents) / 100.0