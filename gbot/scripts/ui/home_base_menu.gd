extends CanvasLayer
## 大本营主菜单(HomeBaseMenu)
## 大本营场景中按 TAB 打开的主菜单
## 4 个大按钮:纪念品 / 照片 / 食物 / 日记(打开对应 Cabinet)
## "升级大本营"按钮 + "装修"按钮 + "返回世界"按钮
## process_mode = ALWAYS(暂停时也能用)
## 用 ESC 关闭

const OPEN_KEY := KEY_TAB
const TITLE := "大本营"

@onready var _panel: Panel = $Panel
@onready var _title: Label = $Panel/Margin/VBox/Title
@onready var _btn_grid: GridContainer = $Panel/Margin/VBox/BtnGrid
@onready var _upgrade_label: Label = $Panel/Margin/VBox/UpgradeLabel
@onready var _upgrade_button: Button = $Panel/Margin/VBox/UpgradeButton
@onready var _furniture_button: Button = $Panel/Margin/VBox/FurnitureButton
@onready var _save_button: Button = $Panel/Margin/VBox/SaveButton
@onready var _return_button: Button = $Panel/Margin/VBox/ReturnButton
@onready var _close_button: Button = $Panel/Margin/VBox/CloseButton

const SAVE_LOAD_MENU_PATH := "res://scripts/ui/save_load_menu.tscn"
var _save_load_menu: CanvasLayer = null

# 4 个 Cabinet 场景路径(懒加载实例化)
const CABINET_SCENES := {
	"souvenir": "res://scripts/ui/display_cabinet_souvenir.tscn",
	"photo": "res://scripts/ui/display_cabinet_photo.tscn",
	"food": "res://scripts/ui/display_cabinet_food.tscn",
	"diary": "res://scripts/ui/display_cabinet_diary.tscn",
}
const FURNITURE_PLACER_PATH := "res://scripts/ui/furniture_placer.tscn"

const CABINET_LABELS := {
	"souvenir": "★ 纪念品",
	"photo": "◉ 相框墙",
	"food": "♦ 食谱本",
	"diary": "✎ 日记本",
}

var _is_open: bool = false
var _cabinet_instances: Dictionary = {}  # key -> CanvasLayer 实例缓存


func _ready() -> void:
	# 大本营菜单暂停时也要能用(它本身就是菜单)
	process_mode = Node.PROCESS_MODE_ALWAYS
	_panel.visible = false
	_title.text = TITLE
	_close_button.text = "关闭 (ESC)"
	# 6 个按钮
	_build_cabinet_buttons()
	_upgrade_button.text = "升级大本营"
	_furniture_button.text = "装修(家具)"
	_save_button.text = "存档 / 读档"
	_return_button.text = "返回世界"
	_close_button.pressed.connect(close)
	_upgrade_button.pressed.connect(_on_upgrade_pressed)
	_furniture_button.pressed.connect(_on_furniture_pressed)
	_save_button.pressed.connect(_on_save_button_pressed)
	_return_button.pressed.connect(_on_return_pressed)
	_refresh_upgrade_label()
	# 预加载存档菜单(大本营内才需要)
	# 注意:home_base.tscn 可能已通过节点实例化 SaveLoadMenu,这里要避免重复
	if _save_load_menu == null:
		# 先看是否已在场景树中(作为同级节点)
		var existing: Node = get_parent().get_node_or_null("SaveLoadMenu")
		if existing != null:
			_save_load_menu = existing
		else:
			var scene: PackedScene = load(SAVE_LOAD_MENU_PATH)
			if scene != null:
				_save_load_menu = scene.instantiate()
				add_child(_save_load_menu)
	print("[HomeBaseMenu] 主菜单就绪,按 TAB 打开")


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
		_refresh_upgrade_label()
		Input.set_mouse_mode(Input.MOUSE_MODE_VISIBLE)


## 关闭面板
func close() -> void:
	_is_open = false
	_panel.visible = false


## 构建 4 个 Cabinet 入口按钮
func _build_cabinet_buttons() -> void:
	for key in CABINET_SCENES.keys():
		var btn := Button.new()
		btn.text = CABINET_LABELS.get(key, key)
		btn.custom_minimum_size = Vector2(140, 60)
		btn.focus_mode = Control.FOCUS_NONE
		btn.pressed.connect(_open_cabinet.bind(key))
		_btn_grid.add_child(btn)


## 打开某个 Cabinet(懒加载)
func _open_cabinet(category: String) -> void:
	var scene_path: String = CABINET_SCENES.get(category, "")
	if scene_path.is_empty():
		push_warning("[HomeBaseMenu] 未知 cabinet: %s" % category)
		return
	# 检查是否已实例化
	var inst: Node = _cabinet_instances.get(category, null)
	if inst == null or not is_instance_valid(inst):
		var packed: PackedScene = load(scene_path)
		if packed == null:
			push_error("[HomeBaseMenu] 加载失败: %s" % scene_path)
			return
		inst = packed.instantiate()
		# 加在父节点上(根节点,作为常驻 UI)
		get_tree().root.add_child(inst)
		_cabinet_instances[category] = inst
	# 关闭主菜单并打开 cabinet
	close()
	# 调用 toggle
	if inst.has_method("toggle"):
		inst.toggle()
	elif inst.has_method("open"):
		inst.open()
	else:
		push_warning("[HomeBaseMenu] %s 没有 toggle/open 方法" % category)


## 升级标签
func _refresh_upgrade_label() -> void:
	if not Engine.has_singleton("HomeBaseManager"):
		_upgrade_label.text = "等级:?(管理器不可用)"
		_upgrade_button.disabled = true
		return
	var mgr: Node = Engine.get_singleton("HomeBaseManager")
	var level: int = mgr.get_level()
	var next_level: int = level + 1
	var cost: int = 0
	# 通过价格表查升级费(避免 home_base 内部依赖)
	var prices: RefCounted = preload("res://scripts/data/prices.gd").new()
	if prices != null:
		cost = prices.get_home_upgrade_cost(next_level)
	if cost > 0:
		var yuan: float = float(cost) / 100.0
		_upgrade_label.text = "等级:Lv%d → Lv%d  费用:¥%.2f" % [level, next_level, yuan]
		_upgrade_button.disabled = false
	else:
		# 已顶级
		_upgrade_label.text = "等级:Lv%d(顶级)" % level
		_upgrade_button.disabled = true


## 升级按钮回调
func _on_upgrade_pressed() -> void:
	if not Engine.has_singleton("HomeBaseManager"):
		push_warning("[HomeBaseMenu] HomeBaseManager 不可用")
		return
	var mgr: Node = Engine.get_singleton("HomeBaseManager")
	var ok: bool = mgr.upgrade_level()
	if ok:
		print("[HomeBaseMenu] 升级成功")
	else:
		print("[HomeBaseMenu] 升级失败(可能钱不够或已顶级)")
	_refresh_upgrade_label()


## 装修按钮回调
func _on_furniture_pressed() -> void:
	var packed: PackedScene = load(FURNITURE_PLACER_PATH)
	if packed == null:
		push_error("[HomeBaseMenu] 加载失败: %s" % FURNITURE_PLACER_PATH)
		return
	var inst: Node = packed.instantiate()
	get_tree().root.add_child(inst)
	close()
	if inst.has_method("toggle"):
		inst.toggle()
	elif inst.has_method("open"):
		inst.open()


## 存档按钮回调
func _on_save_button_pressed() -> void:
	if _save_load_menu == null:
		push_warning("[HomeBaseMenu] 存档菜单未实例化")
		return
	if not Engine.has_singleton("SaveManager"):
		push_warning("[HomeBaseMenu] SaveManager 未注册")
		return
	# 默认进入"存档"模式,玩家可切"读档"
	if _save_load_menu.has_method("open"):
		_save_load_menu.open(0)
		close()


## 返回世界按钮回调
func _on_return_pressed() -> void:
	if Engine.has_singleton("SceneManager"):
		SceneManager.goto_home_world()
	else:
		push_warning("[HomeBaseMenu] SceneManager 不可用")