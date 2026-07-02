extends Resource
## 家具数据(单件)
## 大本营可放置的家具配置:桌子/椅子/床/书柜/盆栽/装饰画/地毯等
## 用途:大本营场景中按 grid 摆放,组成玩家自定义房间
## API: see FurnitureDatabase.get_furniture(id)

class_name Furniture

## 唯一 id(查询主键)
@export var id: String = ""
## 显示名称(中文)
@export var display_name: String = ""
## 类别: table / chair / bed / decoration / plant / wall / floor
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
		"table":
			return "桌子"
		"chair":
			return "椅子"
		"bed":
			return "床"
		"decoration":
			return "装饰"
		"plant":
			return "植物"
		"wall":
			return "墙面"
		"floor":
			return "地面"
		_:
			return "其他"


## 获取价格(元,float)
## 内部存储为分,UI 显示时换算
func get_price_yuan() -> float:
	return float(price_cents) / 100.0