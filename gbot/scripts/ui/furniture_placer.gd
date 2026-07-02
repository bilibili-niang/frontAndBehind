extends CanvasLayer
## 家具放置器(FurniturePlacer)
## 大本营装修 UI,按 TAB 打开 / 关闭
## 左侧:已购家具 List(从 FurnitureDatabase.get_all() 查)
## 未购项:显示价格 + "购买"按钮(HomeBaseManager.buy_furniture)
## 已购项:显示 "放置"按钮
## 右侧:已购家具列表 + 点击 → 在大本营场景中的预定义位置放置
## 简化:5 个固定位置轮流用
## "关闭"按钮 = 关闭面板

const OPEN_KEY := KEY_TAB
const TITLE := "家具放置"

## 5 个固定放置位置(相对大本营中心)
const PLACE_POSITIONS: Array[Vector3] = [
	Vector3(-6.0, 0.0, -8.0),
	Vector3(-3.0, 0.0, -8.0),
	Vector3(0.0, 0.0, -8.0),
	Vector3(3.0, 0.0, -8.0),
	Vector3(6.0, 0.0, -8.0),
]

@onready var _panel: Panel = $Panel
@onready var _title: Label = $Panel/Margin/VBox/Title
@onready var _list: VBoxContainer = $Panel/Margin/VBox/HBox/ShopScroll/ShopList
@onready var _placed_list: ItemList = $Panel/Margin/VBox/HBox/PlacedPanel/PlacedList
@onready var _status: Label = $Panel/Margin/VBox/StatusLabel
@onready var _close_button: Button = $Panel/Margin/VBox/CloseButton

var _is_open: bool = false
var _furniture_db: RefCounted = null
var _home_mgr: Node = null
var _placed_count: int = 0  # 已放置数量(用于轮流取位置)


func _ready() -> void:
	# 暂停时也能响应
	process_mode = Node.PROCESS_MODE_ALWAYS
	_panel.visible = false
	_title.text = TITLE
	_close_button.text = "关闭 (ESC)"
	_close_button.pressed.connect(close)
	_placed_list.item_selected.connect(_on_placed_selected)
	_furniture_db = preload("res://scripts/data/furniture_database.gd").new()
	await get_tree().process_frame
	if Engine.has_singleton("HomeBaseManager"):
		_home_mgr = Engine.get_singleton("HomeBaseManager")
	else:
		push_warning("[FurniturePlacer] HomeBaseManager 不可用,购买/放置将失败")
	print("[FurniturePlacer] 家具放置器就绪,按 TAB 打开")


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


## 刷新左右两侧
func _refresh() -> void:
	# 清空左侧列表
	for child in _list.get_children():
		child.queue_free()
	_placed_list.clear()
	_placed_count = 0
	if _furniture_db == null:
		_status.text = "家具数据库加载失败"
		return
	var all_furniture: Array = _furniture_db.get_all()
	for f in all_furniture:
		if f == null:
			continue
		var row := _build_row(f)
		_list.add_child(row)
	# 刷新已购家具列表(展示已购买但未放置的)
	_refresh_placed_list()
	_status.text = "家具总数:%d" % all_furniture.size()


## 构建单行家具(名称 + 价格 + 购买 / 放置 按钮)
func _build_row(f: Resource) -> Control:
	var owned: bool = _home_mgr.has_furniture(f.id) if _home_mgr else false
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 8)
	# 名称
	var name_lbl := Label.new()
	name_lbl.text = f.display_name
	name_lbl.custom_minimum_size = Vector2(120, 0)
	name_lbl.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	row.add_child(name_lbl)
	# 价格 / 状态
	var price_lbl := Label.new()
	if owned:
		price_lbl.text = "已购"
		price_lbl.modulate = Color(0.4, 0.9, 0.4)
	else:
		price_lbl.text = "¥%.2f" % f.get_price_yuan()
	row.custom_minimum_size = Vector2(0, 36)
	price_lbl.custom_minimum_size = Vector2(80, 0)
	price_lbl.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	row.add_child(price_lbl)
	# 按钮
	var btn := Button.new()
	if owned:
		btn.text = "放置"
		btn.pressed.connect(_on_place_pressed.bind(f))
	else:
		btn.text = "购买"
		btn.pressed.connect(_on_buy_pressed.bind(f))
	btn.custom_minimum_size = Vector2(80, 32)
	row.add_child(btn)
	return row


## 购买回调
func _on_buy_pressed(f: Resource) -> void:
	if _home_mgr == null:
		_status.text = "HomeBaseManager 不可用"
		return
	var ok: bool = _home_mgr.buy_furniture(f.id)
	if ok:
		_status.text = "购买成功:%s" % f.display_name
		_refresh()
	else:
		_status.text = "购买失败:%s(可能钱不够或已购)" % f.display_name


## 放置回调
func _on_place_pressed(f: Resource) -> void:
	if _home_mgr == null:
		_status.text = "HomeBaseManager 不可用"
		return
	if _placed_count >= PLACE_POSITIONS.size():
		_status.text = "已达到最大放置数(%d)" % PLACE_POSITIONS.size()
		return
	var pos: Vector3 = PLACE_POSITIONS[_placed_count]
	var ok: bool = _home_mgr.place_furniture(f.id, pos)
	if ok:
		_placed_count += 1
		_status.text = "已放置 %s 到 %s" % [f.display_name, pos]
		_refresh_placed_list()
	else:
		_status.text = "放置失败:%s" % f.display_name


## 刷新已购家具列表(右侧)
func _refresh_placed_list() -> void:
	_placed_list.clear()
	if _home_mgr == null:
		return
	var owned_ids: Array = _home_mgr.get_owned_furniture()
	for id in owned_ids:
		var f: Resource = _furniture_db.get_furniture(id) if _furniture_db else null
		if f != null:
			_placed_list.add_item(f.display_name)
		else:
			_placed_list.add_item(id)


## 已购家具选择回调(可扩展:重放置 / 删除)
func _on_placed_selected(index: int) -> void:
	if index < 0 or index >= _placed_list.item_count:
		return
	var item_text: String = _placed_list.get_item_text(index)
	_status.text = "选中已购家具:%s" % item_text