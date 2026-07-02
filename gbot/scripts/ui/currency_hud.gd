extends CanvasLayer
## 货币 HUD(屏幕右上角常驻)
## 监听 CurrencyManager.balance_changed 信号,自动更新显示
## 余额变化时播放 0.3s 缩放动效

@onready var label: Label = $Panel/MarginContainer/AmountLabel

# 缩放动效目标缩放值
const SCALE_PULSE: float = 1.15
const ANIM_DURATION: float = 0.3


func _ready() -> void:
	# 始终响应(游戏中持续可见)
	process_mode = Node.PROCESS_MODE_ALWAYS

	# 连接货币变化信号
	if Engine.has_singleton("CurrencyManager"):
		CurrencyManager.balance_changed.connect(_on_balance_changed)
		# 初始化显示
		_refresh_display()
	else:
		push_warning("[CurrencyHud] CurrencyManager 未注册,等待 _process 重试")
		# 用 process 轮询等待
		set_process(true)


func _process(_delta: float) -> void:
	# 等待 CurrencyManager 注册完成
	if Engine.has_singleton("CurrencyManager"):
		CurrencyManager.balance_changed.connect(_on_balance_changed)
		_refresh_display()
		set_process(false)


## 余额变化回调
func _on_balance_changed(_new_balance_cents: int) -> void:
	_refresh_display()
	_play_pulse_anim()


## 刷新显示文本
func _refresh_display() -> void:
	if not is_instance_valid(label):
		return
	if Engine.has_singleton("CurrencyManager"):
		label.text = CurrencyManager.format_balance()


## 播放脉冲缩放动效
func _play_pulse_anim() -> void:
	if not is_instance_valid(label):
		return
	var tween := create_tween()
	tween.set_ease(Tween.EASE_OUT)
	tween.set_trans(Tween.TRANS_BACK)
	tween.tween_property(label, "scale", Vector2.ONE * SCALE_PULSE, ANIM_DURATION * 0.5)
	tween.tween_property(label, "scale", Vector2.ONE, ANIM_DURATION * 0.5)
