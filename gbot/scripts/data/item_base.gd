extends Resource
## 物品基类
## 所有可收集物品的抽象父类(纪念品 / 照片 / 食物 / 日记)
## 使用 Resource 以便序列化和静态配置

class_name ItemBase

## 唯一 id(如 "caixukun_basketball" / "croissant" / "verona_arrival")
@export var id: String = ""
## 显示名称(中文)
@export var display_name: String = ""
## 描述 / 背景故事
@export var description: String = ""
## 所属国家 id(如 "verona_kingdom" / "asahi_kingdom")
@export var country: String = ""
## 图标主色(用于 UI 渲染)
@export var icon_color: Color = Color.WHITE
## 是否已收集
@export var collected: bool = false


## 获取物品分类名 — 子类必须重写
## 返回 "souvenir" / "photo" / "food" / "diary"
func get_category() -> String:
	return "base"


## 获取显示名(子类可重写以支持动态名)
func get_display_name() -> String:
	return display_name


## 静态助手:从 .tres 路径加载并验证
## 用法:ItemBase.load_from_path("res://data/items/foods/croissant.tres")
static func load_from_path(path: String) -> ItemBase:
	if not ResourceLoader.exists(path):
		push_error("[ItemBase] 资源不存在: %s" % path)
		return null
	var res: ItemBase = load(path)
	if res == null:
		push_error("[ItemBase] 加载失败: %s" % path)
		return null
	if res.id == "":
		push_warning("[ItemBase] 资源缺少 id: %s" % path)
	return res
