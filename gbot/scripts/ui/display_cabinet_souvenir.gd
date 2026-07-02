extends CanvasLayer
## 纪念品展柜(DisplayCabinetSouvenir)
## 大本营场景中显示纪念品收集进度
## 按 TAB 键打开 / 关闭
## 4 列网格展示 SOUVENIRS 全部 item
## 已收集:彩色色块 + 名字;未收集:灰色
## 点击显示详情(name + description)在底部 Label
## "全部收集"时显示祝贺 Label

const OPEN_KEY := KEY_TAB
const TITLE := "纪念品展柜"

@onready var _panel: Panel = $Panel
@onready var _title: Label = $Panel/Margin/VBox/Title
@onready var _scroll: ScrollContainer = $Panel/Margin/VBox/Scroll
@onready var _grid: GridContainer = $Panel/Margin/VBox/Scroll/Grid
@onready var _detail: Label = $Panel/Margin/VBox/DetailLabel
@onready var _congrats: Label = $Panel/Margin/VBox/CongratsLabel
@onready var _close_button: Button = $Panel/Margin/VBox/CloseButton

var _is_open: bool = false
var _db: RefCounted = null
var _inv: Node = null


func _ready() -> void:
	# 暂停时菜单仍能响应
	process_mode = Node.PROCESS_MODE_ALWAYS
	_panel.visible = false
	_congrats.visible = false
	_title.text = TITLE
	_close_button.text = "关闭 (ESC)"
	_close_button.pressed.connect(close)
	_db = preload("res://scripts/data/item_databases.gd").new()
	await get_tree().process_frame
	if Engine.has_singleton("InventoryManager"):
		_inv = Engine.get_singleton("InventoryManager")
		if _inv.has_signal("item_collected"):
			_inv.item_collected.connect(_on_item_collected)
	print("[DisplayCabinetSouvenir] 展柜就绪,按 TAB 打开")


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


## 刷新网格
func _refresh() -> void:
	for child in _grid.get_children():
		child.queue_free()
	var items: Array = _db.get_items_by_type("souvenir")
	var collected_count: int = 0
	for item_data in items:
		var slot := _build_slot(item_data)
		_grid.add_child(slot)
		var item_id: String = item_data.get("id", "")
		if _inv and _inv.has_item(item_id):
			collected_count += 1
	# 检查全部收集
	var total: int = items.size()
	if total > 0 and collected_count >= total:
		_congrats.visible = true
		_congrats.text = "★ 恭喜!纪念品已全部收集 ★"
	else:
		_congrats.visible = false


## 构建单个物品槽(Button + ColorRect + Label)
func _build_slot(item_data: Dictionary) -> Control:
	var item_id: String = item_data.get("id", "")
	var collected: bool = _inv.has_item(item_id) if _inv else false
	var color: Color = item_data.get("color", Color.GRAY)
	if not collected:
		color = Color(0.3, 0.3, 0.3, 0.7)
	var box := Button.new()
	box.custom_minimum_size = Vector2(90, 100)
	box.focus_mode = Control.FOCUS_NONE
	# 彩色色块
	var rect := ColorRect.new()
	rect.color = color
	rect.custom_minimum_size = Vector2(50, 50)
	rect.position = Vector2(20, 8)
	box.add_child(rect)
	# 名称
	var lbl := Label.new()
	lbl.text = item_data.get("name", item_id) if collected else "???"
	lbl.position = Vector2(4, 62)
	lbl.custom_minimum_size = Vector2(82, 32)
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
	_detail.text = "%s %s\n\n%s" % [status, name_str, desc]


## 收集信号监听
func _on_item_collected(_item_id: String, category: String) -> void:
	if _is_open and category == "souvenir":
		_refresh()