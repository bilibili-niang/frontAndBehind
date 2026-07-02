extends CanvasLayer
## 照片展柜(DisplayCabinetPhoto) - 相框墙
## 大本营场景中显示照片收集进度
## 按 TAB 键打开 / 关闭
## 3×3 网格展示 PHOTOS 全部 item(占位:用 photo_color 色块)
## 已收集:显示彩色相框;未收集:问号
## 显示进度(已收集数 / 总数)

const OPEN_KEY := KEY_TAB
const TITLE := "相框墙"
const GRID_COLUMNS := 3

@onready var _panel: Panel = $Panel
@onready var _title: Label = $Panel/Margin/VBox/Title
@onready var _progress: Label = $Panel/Margin/VBox/ProgressLabel
@onready var _grid: GridContainer = $Panel/Margin/VBox/Scroll/Grid
@onready var _close_button: Button = $Panel/Margin/VBox/CloseButton

var _is_open: bool = false
var _db: RefCounted = null
var _inv: Node = null


func _ready() -> void:
	# 暂停时也能响应
	process_mode = Node.PROCESS_MODE_ALWAYS
	_panel.visible = false
	_title.text = TITLE
	_close_button.text = "关闭 (ESC)"
	_close_button.pressed.connect(close)
	_db = preload("res://scripts/data/item_databases.gd").new()
	await get_tree().process_frame
	if Engine.has_singleton("InventoryManager"):
		_inv = Engine.get_singleton("InventoryManager")
		if _inv.has_signal("item_collected"):
			_inv.item_collected.connect(_on_item_collected)
	print("[DisplayCabinetPhoto] 相框墙就绪,按 TAB 打开")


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


## 刷新网格 + 进度
func _refresh() -> void:
	for child in _grid.get_children():
		child.queue_free()
	var items: Array = _db.get_items_by_type("photo")
	var collected_count: int = 0
	for item_data in items:
		var slot := _build_frame(item_data)
		_grid.add_child(slot)
		var item_id: String = item_data.get("id", "")
		if _inv and _inv.has_item(item_id):
			collected_count += 1
	var total: int = items.size()
	_progress.text = "进度:%d / %d" % [collected_count, total]


## 构建单个相框(ColorRect + Label,作为 Panel 子节点)
func _build_frame(item_data: Dictionary) -> Control:
	var item_id: String = item_data.get("id", "")
	var collected: bool = _inv.has_item(item_id) if _inv else false
	# 已收集:photo_color(主色);未收集:灰色
	var frame_color: Color = item_data.get("photo_color", item_data.get("color", Color.GRAY))
	if not collected:
		frame_color = Color(0.3, 0.3, 0.3, 0.7)
	var panel := PanelContainer.new()
	panel.custom_minimum_size = Vector2(160, 120)
	# 相框色(外层)
	var frame_rect := ColorRect.new()
	frame_rect.color = Color(0.4, 0.25, 0.15)
	frame_rect.custom_minimum_size = Vector2(160, 120)
	panel.add_child(frame_rect)
	# 内部照片色块
	var photo_rect := ColorRect.new()
	photo_rect.name = "Photo"
	photo_rect.color = frame_color
	photo_rect.custom_minimum_size = Vector2(140, 90)
	photo_rect.position = Vector2(10, 8)
	panel.add_child(photo_rect)
	# 标题
	var lbl := Label.new()
	lbl.text = item_data.get("name", item_id) if collected else "?"
	lbl.position = Vector2(10, 100)
	lbl.custom_minimum_size = Vector2(140, 16)
	lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	panel.add_child(lbl)
	return panel


## 收集信号监听(只在 photo 分类触发时刷新)
func _on_item_collected(_item_id: String, category: String) -> void:
	if _is_open and category == "photo":
		_refresh()