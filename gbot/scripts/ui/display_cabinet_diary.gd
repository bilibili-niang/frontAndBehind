extends CanvasLayer
## 日记展柜(DisplayCabinetDiary) - 日记本
## 大本营场景中显示已收集的日记
## 按 TAB 键打开 / 关闭
## 左侧 List:已收集的日记标题
## 右侧:选中日记的 content(2-4 句)+ 字体大一点(可读性)
## 默认选中第一个,空时显示"暂无日记"
## 按钮:上一页 / 下一页(已收集日记翻页)

const OPEN_KEY := KEY_TAB
const TITLE := "日记本"
const FONT_SIZE := 18

@onready var _panel: Panel = $Panel
@onready var _title: Label = $Panel/Margin/VBox/Title
@onready var _list: ItemList = $Panel/Margin/VBox/HBox/List
@onready var _content: Label = $Panel/Margin/VBox/HBox/ContentPanel/ContentLabel
@onready var _prev_button: Button = $Panel/Margin/VBox/HBox/NavRow/PrevButton
@onready var _next_button: Button = $Panel/Margin/VBox/HBox/NavRow/NextButton
@onready var _close_button: Button = $Panel/Margin/VBox/CloseButton

var _is_open: bool = false
var _collected_ids: Array[String] = []
var _current_index: int = 0
var _db: RefCounted = null
var _inv: Node = null


func _ready() -> void:
	# 暂停时也能响应
	process_mode = Node.PROCESS_MODE_ALWAYS
	_panel.visible = false
	_title.text = TITLE
	_close_button.text = "关闭 (ESC)"
	_prev_button.text = "<< 上一页"
	_next_button.text = "下一页 >>"
	# 字体加大,可读性
	_content.add_theme_font_size_override("font_size", FONT_SIZE)
	_close_button.pressed.connect(close)
	_prev_button.pressed.connect(_on_prev_pressed)
	_next_button.pressed.connect(_on_next_pressed)
	_list.item_selected.connect(_on_list_selected)
	_db = preload("res://scripts/data/item_databases.gd").new()
	await get_tree().process_frame
	if Engine.has_singleton("InventoryManager"):
		_inv = Engine.get_singleton("InventoryManager")
		if _inv.has_signal("item_collected"):
			_inv.item_collected.connect(_on_item_collected)
	print("[DisplayCabinetDiary] 日记本就绪,按 TAB 打开")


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


## 刷新列表 + 默认选中第一个
func _refresh() -> void:
	_collected_ids.clear()
	_list.clear()
	var items: Array = _db.get_items_by_type("diary")
	for item in items:
		var item_id: String = item.get("id", "")
		if _inv and _inv.has_item(item_id):
			var name_str: String = item.get("name", item_id)
			_list.add_item(name_str)
			_collected_ids.append(item_id)
	# 默认选中第一个(若存在)
	if _collected_ids.size() > 0:
		_current_index = 0
		_list.select(0)
		_show_current()
	else:
		_content.text = "暂无日记"


## 显示当前选中日记内容
func _show_current() -> void:
	if _current_index < 0 or _current_index >= _collected_ids.size():
		return
	var item_id: String = _collected_ids[_current_index]
	var data: Variant = _db.get_item(item_id)
	if data == null:
		_content.text = "(日记内容缺失)"
		return
	var content: String = data.get("content", "(无内容)")
	var name_str: String = data.get("name", "")
	_content.text = "【%s】\n\n%s" % [name_str, content]
	# 更新按钮状态
	_prev_button.disabled = (_current_index <= 0)
	_next_button.disabled = (_current_index >= _collected_ids.size() - 1)


## 列表选择回调
func _on_list_selected(index: int) -> void:
	if index >= 0 and index < _collected_ids.size():
		_current_index = index
		_show_current()


## 上一页
func _on_prev_pressed() -> void:
	if _current_index > 0:
		_current_index -= 1
		_list.select(_current_index)
		_show_current()


## 下一页
func _on_next_pressed() -> void:
	if _current_index < _collected_ids.size() - 1:
		_current_index += 1
		_list.select(_current_index)
		_show_current()


## 收集信号监听(diary 分类触发时刷新)
func _on_item_collected(_item_id: String, category: String) -> void:
	if _is_open and category == "diary":
		_refresh()