extends CanvasLayer
## 收集详情面板(InventoryDetail)
## 按 I 键打开 / 关闭
## 4 个 tab(纪念品 / 照片 / 食物 / 日记)
## Grid 网格展示物品(已收集:彩色;未收集:灰色)
## 点击物品显示详情

const TAB_KEY := KEY_I

## 4 个分类配置
const CATEGORIES := [
	{"key": "souvenir", "label": "纪念品", "icon": "★"},
	{"key": "photo", "label": "照片", "icon": "◉"},
	{"key": "food", "label": "食物", "icon": "♦"},
	{"key": "diary", "label": "日记", "icon": "✎"},
]

var _is_open: bool = false
var _current_tab: String = "souvenir"
var _manager: Node = null
var _db: Node = null


@onready var _panel: Panel = $Panel
@onready var _tab_row: HBoxContainer = $Panel/Margin/VBox/TabRow
@onready var _grid: GridContainer = $Panel/Margin/VBox/Scroll/Grid
@onready var _detail_label: Label = $Panel/Margin/VBox/DetailLabel


func _ready() -> void:
	# 默认隐藏
	_panel.visible = false
	await get_tree().process_frame
	if Engine.has_singleton("InventoryManager"):
		_manager = Engine.get_singleton("InventoryManager")
	else:
		push_warning("[InventoryDetail] InventoryManager 单例未找到")
	if _manager.has_signal("item_collected"):
		_manager.item_collected.connect(_on_item_collected)
	# 数据库
	_db = preload("res://scripts/data/item_databases.gd").new()
	_build_tabs()
	_refresh_grid()
	print("[InventoryDetail] 详情面板就绪,按 I 键打开")


func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed and not event.echo:
		if event.keycode == TAB_KEY:
			toggle()


## 切换显示
func toggle() -> void:
	_is_open = not _is_open
	_panel.visible = _is_open
	if _is_open:
		_refresh_grid()
		Input.set_mouse_mode(Input.MOUSE_MODE_VISIBLE)


## 构建顶部 4 个 tab
func _build_tabs() -> void:
	for cfg in CATEGORIES:
		var btn := Button.new()
		btn.text = "%s %s" % [cfg["icon"], cfg["label"]]
		btn.name = "Tab_%s" % cfg["key"]
		btn.toggle_mode = true
		btn.focus_mode = Control.FOCUS_NONE
		btn.custom_minimum_size = Vector2(110, 36)
		btn.pressed.connect(_on_tab_pressed.bind(cfg["key"]))
		_tab_row.add_child(btn)


## tab 点击回调
func _on_tab_pressed(category: String) -> void:
	_current_tab = category
	# 更新 tab 状态
	for child in _tab_row.get_children():
		if child is Button:
			child.button_pressed = (child.name == "Tab_%s" % category)
	_refresh_grid()


## 刷新网格
func _refresh_grid() -> void:
	# 清空旧
	for child in _grid.get_children():
		child.queue_free()
	var items: Array = _db.get_items_by_type(_current_tab)
	for item_data in items:
		var slot := _build_slot(item_data)
		_grid.add_child(slot)


## 构建单个物品槽
func _build_slot(item_data: Dictionary) -> Control:
	var item_id: String = item_data.get("id", "")
	var collected: bool = _manager.has_item(item_id) if _manager else false
	var color: Color = item_data.get("color", Color.GRAY)
	if not collected:
		color = Color(0.3, 0.3, 0.3, 0.7)
	var box := Button.new()
	box.custom_minimum_size = Vector2(80, 80)
	box.focus_mode = Control.FOCUS_NONE
	# 用 ColorRect 作为图标
	var rect := ColorRect.new()
	rect.color = color
	rect.custom_minimum_size = Vector2(40, 40)
	rect.position = Vector2(20, 8)
	box.add_child(rect)
	var lbl := Label.new()
	lbl.text = item_data.get("name", item_id)
	lbl.position = Vector2(4, 52)
	lbl.custom_minimum_size = Vector2(72, 20)
	lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	box.add_child(lbl)
	box.pressed.connect(_on_slot_pressed.bind(item_data, collected))
	return box


## 物品点击回调
func _on_slot_pressed(item_data: Dictionary, collected: bool) -> void:
	var name_str: String = item_data.get("name", "")
	var desc: String = item_data.get("description", "")
	var status: String = "[已收集]" if collected else "[未收集]"
	_detail_label.text = "%s %s\n%s" % [status, name_str, desc]


## 监听收集信号
func _on_item_collected(_item_id: String, category: String) -> void:
	if _is_open and category == _current_tab:
		_refresh_grid()
