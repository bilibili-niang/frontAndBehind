extends CanvasLayer
## 食物展柜(DisplayCabinetFood) - 食谱本
## 大本营场景中显示食物消费记录
## 按 TAB 键打开 / 关闭
## 3 列展示 FOODS 全部 item
## 已消费:列出 + 价格;未消费:锁图标(用 "?" 字符)
## 顶部 Label:总支出(消费过的食物价格累加)

const OPEN_KEY := KEY_TAB
const TITLE := "食谱本"
const GRID_COLUMNS := 3

@onready var _panel: Panel = $Panel
@onready var _title: Label = $Panel/Margin/VBox/Title
@onready var _total_label: Label = $Panel/Margin/VBox/TotalLabel
@onready var _grid: GridContainer = $Panel/Margin/VBox/Scroll/Grid
@onready var _close_button: Button = $Panel/Margin/VBox/CloseButton

var _is_open: bool = false
var _db: RefCounted = null
var _inv: Node = null
var _prices: RefCounted = null


func _ready() -> void:
	# 暂停时也能响应
	process_mode = Node.PROCESS_MODE_ALWAYS
	_panel.visible = false
	_title.text = TITLE
	_close_button.text = "关闭 (ESC)"
	_close_button.pressed.connect(close)
	_db = preload("res://scripts/data/item_databases.gd").new()
	_prices = preload("res://scripts/data/prices.gd").new()
	await get_tree().process_frame
	if Engine.has_singleton("InventoryManager"):
		_inv = Engine.get_singleton("InventoryManager")
		if _inv.has_signal("item_collected"):
			_inv.item_collected.connect(_on_item_collected)
	print("[DisplayCabinetFood] 食谱本就绪,按 TAB 打开")


func _input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed and not event.echo:
		if event.keycode == OPEN_KEY or event.keycode == KEY_ESCAPE:
			if _is_open:
				close()
			else:
				toggle()


## 切换显示
func toggle() -> void:
	_is_open = not _is_open
	_panel.visible = _is_open
	if _is_open:
		_refresh()
		Input.set_mouse_mode(Input.MOUSE_MODE_VISIBLE)


## 关闭面板
func close() -> void:
	_is_open = false
	_panel.visible = false


## 刷新网格 + 总支出
func _refresh() -> void:
	for child in _grid.get_children():
		child.queue_free()
	var items: Array = _db.get_items_by_type("food")
	var total_spent_cents: int = 0
	for item_data in items:
		var slot := _build_slot(item_data)
		_grid.add_child(slot)
		var item_id: String = item_data.get("id", "")
		if _inv and _inv.has_item(item_id):
			var price_cents: int = _prices.get_food_price(item_id) if _prices else 0
			total_spent_cents += price_cents
	# 显示总支出(元)
	var yuan: float = float(total_spent_cents) / 100.0
	_total_label.text = "已消费总计:¥%.2f" % yuan


## 构建单个食物槽(Button + ColorRect + Label + 价格 Label)
func _build_slot(item_data: Dictionary) -> Control:
	var item_id: String = item_data.get("id", "")
	var consumed: bool = _inv.has_item(item_id) if _inv else false
	var color: Color = item_data.get("color", Color.GRAY)
	if not consumed:
		color = Color(0.3, 0.3, 0.3, 0.7)
	var box := Button.new()
	box.custom_minimum_size = Vector2(120, 110)
	box.focus_mode = Control.FOCUS_NONE
	# 食物色块
	var rect := ColorRect.new()
	rect.color = color
	rect.custom_minimum_size = Vector2(60, 50)
	rect.position = Vector2(30, 8)
	box.add_child(rect)
	# 名称(已消费显示名字,未消费显示 ?)
	var name_lbl := Label.new()
	name_lbl.text = item_data.get("name", item_id) if consumed else "?"
	name_lbl.position = Vector2(4, 62)
	name_lbl.custom_minimum_size = Vector2(112, 18)
	name_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	box.add_child(name_lbl)
	# 价格(已消费显示价格,未消费显示锁图标)
	var price_lbl := Label.new()
	if consumed and _prices:
		var price_cents: int = _prices.get_food_price(item_id)
		price_lbl.text = "¥%.2f" % (float(price_cents) / 100.0)
	else:
		price_lbl.text = "🔒"
	price_lbl.position = Vector2(4, 82)
	price_lbl.custom_minimum_size = Vector2(112, 18)
	price_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	box.add_child(price_lbl)
	return box


## 收集信号监听(food 分类触发时刷新)
func _on_item_collected(_item_id: String, category: String) -> void:
	if _is_open and category == "food":
		_refresh()