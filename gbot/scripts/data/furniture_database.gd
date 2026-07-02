extends RefCounted
## 家具数据库(静态)
## 大本营可放置家具的查询入口
## 包含 16 件示例家具,覆盖桌/椅/床/装饰/植物/墙/地 全分类
## API: get_furniture(id) / get_all() / get_by_category(category)

class_name FurnitureDatabase

# === 静态家具数据(按 category 顺序,便于阅读) ===
# id -> { display_name, category, price_cents, mesh_id, icon_color, description }
# 价格单位:分(¥800 = 800 分)
const _FURNITURE_DATA := {
	# --- 桌子类(4 件) ---
	"wooden_table": {
		"display_name": "木桌",
		"category": "table",
		"price_cents": 80000,
		"mesh_id": "box_table",
		"icon_color": Color(0.55, 0.38, 0.25),
		"description": "基础木桌,适合放置在大本营中央",
	},
	"bookshelf": {
		"display_name": "书柜",
		"category": "table",
		"price_cents": 150000,
		"mesh_id": "box_table",
		"icon_color": Color(0.4, 0.3, 0.2),
		"description": "大型书柜,可存放书籍和纪念品",
	},
	"sofa": {
		"display_name": "沙发",
		"category": "table",
		"price_cents": 350000,
		"mesh_id": "box_table",
		"icon_color": Color(0.45, 0.4, 0.5),
		"description": "三人沙发,疲惫时恢复心情",
	},
	"wardrobe": {
		"display_name": "衣柜",
		"category": "table",
		"price_cents": 280000,
		"mesh_id": "box_table",
		"icon_color": Color(0.5, 0.4, 0.3),
		"description": "实木衣柜,用于存放服装",
	},
	"bookshelf_small": {
		"display_name": "小书柜",
		"category": "table",
		"price_cents": 95000,
		"mesh_id": "box_table",
		"icon_color": Color(0.45, 0.35, 0.22),
		"description": "紧凑型书柜,适合小房间",
	},

	# --- 椅子类(1 件) ---
	"wooden_chair": {
		"display_name": "木椅",
		"category": "chair",
		"price_cents": 40000,
		"mesh_id": "box_chair",
		"icon_color": Color(0.5, 0.35, 0.2),
		"description": "基础木椅,需配合桌子使用",
	},

	# --- 床类(1 件) ---
	"bed": {
		"display_name": "床",
		"category": "bed",
		"price_cents": 200000,
		"mesh_id": "box_bed",
		"icon_color": Color(0.6, 0.5, 0.4),
		"description": "标准双人床,睡觉恢复体力",
	},

	# --- 装饰类(4 件) ---
	"lamp": {
		"display_name": "台灯",
		"category": "decoration",
		"price_cents": 50000,
		"mesh_id": "box_small",
		"icon_color": Color(0.9, 0.85, 0.5),
		"description": "暖光台灯,营造氛围",
	},
	"desk_lamp": {
		"display_name": "写字台灯",
		"category": "decoration",
		"price_cents": 80000,
		"mesh_id": "box_small",
		"icon_color": Color(0.85, 0.85, 0.6),
		"description": "可调光台灯,适合工作",
	},
	"floor_lamp": {
		"display_name": "落地灯",
		"category": "decoration",
		"price_cents": 150000,
		"mesh_id": "box_tall",
		"icon_color": Color(0.8, 0.75, 0.45),
		"description": "高脚落地灯,客厅标配",
	},
	"vase": {
		"display_name": "花瓶",
		"category": "decoration",
		"price_cents": 35000,
		"mesh_id": "box_small",
		"icon_color": Color(0.7, 0.3, 0.6),
		"description": "陶瓷花瓶,可插鲜花",
	},

	# --- 植物类(1 件) ---
	"potted_plant": {
		"display_name": "盆栽",
		"category": "plant",
		"price_cents": 60000,
		"mesh_id": "box_plant",
		"icon_color": Color(0.2, 0.55, 0.25),
		"description": "绿叶盆栽,净化空气",
	},

	# --- 墙面类(2 件) ---
	"painting": {
		"display_name": "装饰画",
		"category": "wall",
		"price_cents": 250000,
		"mesh_id": "box_wall",
		"icon_color": Color(0.7, 0.5, 0.3),
		"description": "艺术装饰画,提升房间格调",
	},
	"clock": {
		"display_name": "挂钟",
		"category": "wall",
		"price_cents": 60000,
		"mesh_id": "box_wall",
		"icon_color": Color(0.6, 0.5, 0.4),
		"description": "复古挂钟,显示当前时间",
	},

	# --- 地面类(2 件) ---
	"carpet": {
		"display_name": "地毯",
		"category": "floor",
		"price_cents": 120000,
		"mesh_id": "box_floor",
		"icon_color": Color(0.6, 0.3, 0.3),
		"description": "波斯风格地毯,客厅必备",
	},
	"rug": {
		"display_name": "小地毯",
		"category": "floor",
		"price_cents": 40000,
		"mesh_id": "box_floor",
		"icon_color": Color(0.55, 0.4, 0.3),
		"description": "床边小地毯,柔软舒适",
	},
}


## 按 id 查询家具
## furniture_id: 家具唯一 id(如 "wooden_table")
## 找不到时返回 null(注意边界)
func get_furniture(furniture_id: String) -> Furniture:
	var data: Dictionary = _FURNITURE_DATA.get(furniture_id, {})
	if data.is_empty():
		push_warning("[FurnitureDatabase] 未找到家具: %s" % furniture_id)
		return null
	return _build_furniture(furniture_id, data)


## 获取所有家具列表(共 16 件)
## 返回 Array[Furniture],按 _FURNITURE_DATA 声明顺序
func get_all() -> Array:
	var result: Array = []
	for furniture_id in _FURNITURE_DATA.keys():
		var item: Furniture = get_furniture(furniture_id)
		if item != null:
			result.append(item)
	return result


## 按分类查询家具
## category: table / chair / bed / decoration / plant / wall / floor
## 返回 Array[Furniture],找不到分类时返回空数组
func get_by_category(category: String) -> Array:
	var result: Array = []
	for furniture_id in _FURNITURE_DATA.keys():
		var data: Dictionary = _FURNITURE_DATA[furniture_id]
		var item_category: String = data.get("category", "")
		if item_category == category:
			var item: Furniture = get_furniture(furniture_id)
			if item != null:
				result.append(item)
	return result


## 获取家具总数
func get_count() -> int:
	return _FURNITURE_DATA.size()


# === 私有方法:从字典构造 Furniture 实例 ===
func _build_furniture(furniture_id: String, data: Dictionary) -> Furniture:
	var f: Furniture = Furniture.new()
	f.id = furniture_id
	f.display_name = data.get("display_name", "")
	f.category = data.get("category", "decoration")
	f.price_cents = int(data.get("price_cents", 0))
	f.mesh_id = data.get("mesh_id", "box_small")
	# icon_color 是 Color 类型,默认白色(用 Variant 中转,避免类型不匹配警告)
	var color_value = data.get("icon_color", Color.WHITE)
	if color_value is Color:
		f.icon_color = color_value
	else:
		f.icon_color = Color.WHITE
	f.description = data.get("description", "")
	return f