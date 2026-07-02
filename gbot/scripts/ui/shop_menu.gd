extends CanvasLayer
## 商店 UI(简化版)
## 按 P 键打开 / 关闭
## 显示物品列表 + 价格 + 购买按钮
## 货币不足时禁用按钮

const PriceDatabaseScript := preload("res://scripts/data/prices.gd")
static var _prices_instance: RefCounted = null


## 静态访问价格数据库(懒加载)
static func get_prices() -> RefCounted:
	if _prices_instance == null:
		_prices_instance = PriceDatabaseScript.new()
	return _prices_instance

signal item_purchased(item_id: String, price_cents: int)
signal purchase_failed(item_id: String, reason: String)

# === 简化版商品数据 ===
# category: food / souvenir / equipment
# id: 价格表 key
# name: 显示名
const SHOP_ITEMS := [
	# 食物
	{"category": "food", "id": "croissant", "name": "可颂"},
	{"category": "food", "id": "sushi_set", "name": "寿司套餐"},
	{"category": "food", "id": "tacos", "name": "Tacos"},
	{"category": "food", "id": "tajine", "name": "塔吉锅"},
	# 纪念品
	{"category": "souvenir", "id": "fridge_magnet", "name": "冰箱贴"},
	{"category": "souvenir", "id": "perfume_small", "name": "香水小瓶"},
	{"category": "souvenir", "id": "porcelain", "name": "瓷器"},
	# 装备(简化为部分)
	{"category": "equipment", "slot": "weapon", "id": "basketball", "name": "篮球(菜虚鲲)"},
	{"category": "equipment", "slot": "weapon", "id": "big_knife", "name": "大刀(东北刀哥)"},
	{"category": "equipment", "slot": "outfit", "id": "tshirt", "name": "T恤"},
	{"category": "equipment", "slot": "outfit", "id": "brand_outfit", "name": "品牌装"},
]

const SHOP_OPEN_KEY: Key = KEY_P
const SHOP_TITLE: String = "商店"

@onready var panel: PanelContainer = $ShopPanel
@onready var items_container: VBoxContainer = $ShopPanel/MarginContainer/MainVBox/ItemsScroll/ItemsContainer
@onready var title_label: Label = $ShopPanel/MarginContainer/MainVBox/TitleLabel
@onready var balance_label: Label = $ShopPanel/MarginContainer/MainVBox/BalanceLabel
@onready var close_button: Button = $ShopPanel/MarginContainer/MainVBox/ButtonsRow/CloseButton

var _is_open: bool = false
var _item_buttons: Array[Button] = []


func _ready() -> void:
	# 始终响应(暂停时也能用)
	process_mode = Node.PROCESS_MODE_ALWAYS
	# 默认隐藏
	visible = false
	is_open = false
	title_label.text = SHOP_TITLE
	close_button.pressed.connect(close)
	_populate_items()
	_refresh_balance_label()


func _input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed and not event.echo:
		if event.keycode == SHOP_OPEN_KEY:
			toggle()


## 切换打开 / 关闭
func toggle() -> void:
	if _is_open:
		close()
	else:
		open()


## 打开商店
func open() -> void:
	if _is_open:
		return
	_is_open = true
	visible = true
	_refresh_balance_label()
	_refresh_all_buttons()
	# === 关键: 打开商店时暂停游戏(避免被敌人偷打) ===
	if Engine.has_singleton("PauseManager"):
		PauseManager.pause()
	print("[ShopMenu] 商店已打开(按 P 关闭,已暂停)")


## 关闭商店
func close() -> void:
	if not _is_open:
		return
	_is_open = false
	visible = false
	# 关闭商店时恢复游戏
	if Engine.has_singleton("PauseManager"):
		PauseManager.resume()
	print("[ShopMenu] 商店已关闭(已恢复)")


var is_open: bool:
	get:
		return _is_open


## 填充商品列表
func _populate_items() -> void:
	for item in SHOP_ITEMS:
		var row := HBoxContainer.new()
		row.add_theme_constant_override("separation", 12)

		var name_label := Label.new()
		name_label.custom_minimum_size = Vector2(200, 0)
		name_label.text = "%s" % item.name
		name_label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		row.add_child(name_label)

		var price_label := Label.new()
		price_label.custom_minimum_size = Vector2(140, 0)
		price_label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		var price := _get_item_price(item)
		price_label.text = get_prices().format_yuan(price) if price > 0 else "??"
		row.add_child(price_label)

		var spacer := Control.new()
		spacer.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_child(spacer)

		var buy_button := Button.new()
		buy_button.text = "购买"
		buy_button.custom_minimum_size = Vector2(100, 36)
		buy_button.pressed.connect(_on_buy_pressed.bind(item))
		row.add_child(buy_button)
		_item_buttons.append(buy_button)

		items_container.add_child(row)


## 获取商品价格(分)
func _get_item_price(item: Dictionary) -> int:
	var cat: String = item.get("category", "")
	var id: String = item.get("id", "")
	var prices: RefCounted = get_prices()
	match cat:
		"food":
			return prices.get_food_price(id)
		"souvenir":
			return prices.get_souvenir_price(id)
		"equipment":
			var slot: String = item.get("slot", "weapon")
			return prices.get_equipment_price(id, slot)
		_:
			return 0


## 购买按钮回调
func _on_buy_pressed(item: Dictionary) -> void:
	if not Engine.has_singleton("CurrencyManager"):
		push_error("[ShopMenu] CurrencyManager 未注册")
		purchase_failed.emit(item.get("id", ""), "no_currency_manager")
		return
	var price := _get_item_price(item)
	if price <= 0:
		push_warning("[ShopMenu] 商品 %s 价格无效" % item.get("id"))
		purchase_failed.emit(item.get("id", ""), "invalid_price")
		return
	if not CurrencyManager.has_enough(price):
		print("[ShopMenu] 货币不足,无法购买 %s(需要 %d 分)" % [item.get("id"), price])
		purchase_failed.emit(item.get("id", ""), "insufficient_funds")
		return
	if not CurrencyManager.spend(price):
		purchase_failed.emit(item.get("id", ""), "spend_failed")
		return
	# 入背包:食物/纪念品/装备都通过 InventoryManager.add_item 登记
	if Engine.has_singleton("InventoryManager"):
		InventoryManager.add_item(item.get("id", ""))
	else:
		push_warning("[ShopMenu] InventoryManager 未注册,跳过入背包")
	print("[ShopMenu] 购买成功:%s,花费 %d 分" % [item.get("name"), price])
	item_purchased.emit(item.get("id", ""), price)
	_refresh_balance_label()
	_refresh_all_buttons()


## 刷新余额显示
func _refresh_balance_label() -> void:
	if not is_instance_valid(balance_label):
		return
	if Engine.has_singleton("CurrencyManager"):
		balance_label.text = "当前余额:%s" % CurrencyManager.format_balance()
	else:
		balance_label.text = "当前余额:---"


## 刷新所有购买按钮(根据余额禁用/启用)
func _refresh_all_buttons() -> void:
	if not Engine.has_singleton("CurrencyManager"):
		for btn in _item_buttons:
			btn.disabled = true
		return
	for i in _item_buttons.size():
		var btn := _item_buttons[i]
		if i >= SHOP_ITEMS.size():
			continue
		var item: Dictionary = SHOP_ITEMS[i]
		var price := _get_item_price(item)
		btn.disabled = price <= 0 or not CurrencyManager.has_enough(price)
