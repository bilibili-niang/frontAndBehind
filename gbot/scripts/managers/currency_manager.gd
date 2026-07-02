extends Node
## 货币管理器(单例,人民币联动)
## 内部以"分"为单位,避免浮点精度
## 信号 balance_changed(new_balance_cents) 在余额变化时触发
## 注册为 autoload:CurrencyManager

signal balance_changed(new_balance_cents: int)

# 初始余额(分) = ¥5000.00
const INITIAL_BALANCE_CENTS: int = 500000

var _balance_cents: int = 0


func _ready() -> void:
	# 初始化余额
	_balance_cents = INITIAL_BALANCE_CENTS
	# 注册全局单例
	Engine.register_singleton("CurrencyManager", self)
	print("[CurrencyManager] 初始余额:¥%.2f" % get_balance_yuan())


## 获取余额(分)
func get_balance() -> int:
	return _balance_cents


## 获取余额(元,float)
func get_balance_yuan() -> float:
	return float(_balance_cents) / 100.0


## 增加货币(分)
func add(amount_cents: int) -> void:
	if amount_cents <= 0:
		push_warning("[CurrencyManager] add:金额必须为正,忽略 %d" % amount_cents)
		return
	_balance_cents += amount_cents
	balance_changed.emit(_balance_cents)
	print("[CurrencyManager] +%d 分,当前余额:¥%.2f" % [amount_cents, get_balance_yuan()])


## 增加货币(元)
func add_yuan(amount: float) -> void:
	var cents := int(round(amount * 100.0))
	add(cents)


## 消费货币(分)
## 余额不足时返回 false,余额不变
func spend(amount_cents: int) -> bool:
	if amount_cents <= 0:
		push_warning("[CurrencyManager] spend:金额必须为正,忽略 %d" % amount_cents)
		return false
	if _balance_cents < amount_cents:
		print("[CurrencyManager] 余额不足:需要 %d 分,当前 %d 分" % [amount_cents, _balance_cents])
		return false
	_balance_cents -= amount_cents
	balance_changed.emit(_balance_cents)
	print("[CurrencyManager] -%d 分,当前余额:¥%.2f" % [amount_cents, get_balance_yuan()])
	return true


## 消费货币(元)
func spend_yuan(amount: float) -> bool:
	var cents := int(round(amount * 100.0))
	return spend(cents)


## 检查余额是否足够
func has_enough(amount_cents: int) -> bool:
	return _balance_cents >= amount_cents


## 格式化金额(分 -> "¥X,XXX.XX")
## 例如:123456 -> "¥1,234.56"
func format_yuan(amount_cents: int) -> String:
	var sign := ""
	var abs_cents := amount_cents
	if amount_cents < 0:
		sign = "-"
		abs_cents = -amount_cents

	var yuan_part: int = abs_cents / 100
	var cent_part: int = abs_cents % 100
	var yuan_str: String = String.num(yuan_part)
	# 千分位
	var formatted: String = ""
	var count := 0
	for i in range(yuan_str.length() - 1, -1, -1):
		if count > 0 and count % 3 == 0:
			formatted = "," + formatted
		formatted = yuan_str[i] + formatted
		count += 1
	return "%s¥%s.%02d" % [sign, formatted, cent_part]


## 格式化当前余额
func format_balance() -> String:
	return format_yuan(_balance_cents)


# === 存档 / 读档 ===

## 返回当前状态的序列化数据(由 SaveManager 调用)
func get_save_data() -> Dictionary:
	return {"balance_cents": _balance_cents}


## 从序列化数据恢复状态(由 SaveManager 调用)
func load_save_data(data: Dictionary) -> void:
	var new_balance: int = int(data.get("balance_cents", 0))
	if new_balance < 0:
		push_warning("[CurrencyManager] 存档余额为负,忽略: %d" % new_balance)
		return
	_balance_cents = new_balance
	balance_changed.emit(_balance_cents)
	print("[CurrencyManager] 读档完成,余额 %s" % format_balance())
