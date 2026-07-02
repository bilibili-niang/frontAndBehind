extends CanvasLayer
## 收集进度 HUD
## 屏幕右上角显示 4 类收集物的进度
## 鼠标 hover 显示详情

## 4 个分类配置
const CATEGORIES := [
	{"key": "souvenir", "label": "纪念品", "icon": "★"},
	{"key": "photo", "label": "照片", "icon": "◉"},
	{"key": "food", "label": "食物", "icon": "♦"},
	{"key": "diary", "label": "日记", "icon": "✎"},
]


@onready var _container: VBoxContainer = $HUD/Container
@onready var _manager: Node = null
var _rows: Array = []


func _ready() -> void:
	# 等管理节点就绪
	await get_tree().process_frame
	if Engine.has_singleton("InventoryManager"):
		_manager = Engine.get_singleton("InventoryManager")
	else:
		push_warning("[InventoryHud] InventoryManager 单例未找到")
		return

	_build_rows()
	if _manager.has_signal("item_collected"):
		_manager.item_collected.connect(_on_item_collected)
	print("[InventoryHud] HUD 就绪,监听 4 类收集进度")


## 构建 4 行进度显示
func _build_rows() -> void:
	for cfg in CATEGORIES:
		var row := HBoxContainer.new()
		row.name = "Row_%s" % cfg["key"]
		row.custom_minimum_size = Vector2(180, 28)
		# icon
		var icon := Label.new()
		icon.text = cfg["icon"]
		icon.custom_minimum_size = Vector2(24, 24)
		# label
		var label := Label.new()
		label.text = cfg["label"]
		label.custom_minimum_size = Vector2(56, 24)
		# count
		var count := Label.new()
		count.name = "Count"
		count.custom_minimum_size = Vector2(96, 24)
		count.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
		row.add_child(icon)
		row.add_child(label)
		row.add_child(count)
		_container.add_child(row)
		_rows.append({"key": cfg["key"], "count": count})
		_refresh_row(cfg["key"])


## 刷新某一行进度文字
func _refresh_row(category: String) -> void:
	if _manager == null:
		return
	var collected: int = _manager.get_collected_count(category)
	var total: int = _manager.get_total_count(category)
	for r in _rows:
		if r["key"] == category:
			r["count"].text = "%d / %d" % [collected, total]
			return


## 监听物品收集信号
func _on_item_collected(_item_id: String, category: String) -> void:
	_refresh_row(category)
