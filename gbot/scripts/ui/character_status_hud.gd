extends CanvasLayer
## 角色状态 HUD(屏幕左下角常驻)
## 显示当前角色:头像色块 + 名字 + 等级 + HP 条
## 监听 CharacterManager.character_switched 自动刷新
## 暂停时仍能响应(process_mode = PROCESS_MODE_ALWAYS)

# === 节点引用 ===
@onready var panel: PanelContainer = $Panel
@onready var avatar_rect: ColorRect = $Panel/MarginContainer/HBoxContainer/AvatarRect
@onready var name_label: Label = $Panel/MarginContainer/HBoxContainer/VBoxContainer/NameLabel
@onready var level_label: Label = $Panel/MarginContainer/HBoxContainer/VBoxContainer/LevelLabel
@onready var hp_bar: ProgressBar = $Panel/MarginContainer/HBoxContainer/VBoxContainer/HpBar

# === 状态 ===
const HP_BAR_MAX: float = 100.0


func _ready() -> void:
	# 始终响应(游戏中持续可见)
	process_mode = Node.PROCESS_MODE_ALWAYS

	# 监听角色切换
	if Engine.has_singleton("CharacterManager"):
		CharacterManager.character_switched.connect(_on_character_switched)
		CharacterManager.level_up.connect(_on_level_up)
		_refresh_display()
	else:
		push_warning("[CharacterStatusHud] CharacterManager 未注册,等待 _process 重试")
		set_process(true)


func _process(_delta: float) -> void:
	# 等待 CharacterManager 注册完成
	if Engine.has_singleton("CharacterManager"):
		CharacterManager.character_switched.connect(_on_character_switched)
		CharacterManager.level_up.connect(_on_level_up)
		_refresh_display()
		set_process(false)


# === 信号回调 ===

func _on_character_switched(_new_id: String) -> void:
	_refresh_display()


func _on_level_up(_character_id: String, _new_level: int) -> void:
	_refresh_display()


# === 刷新显示 ===

func _refresh_display() -> void:
	if not Engine.has_singleton("CharacterManager"):
		return
	var c: CharacterBase = CharacterManager.get_current()
	if c == null:
		# 没有当前角色(理论上不会发生)
		name_label.text = "无角色"
		level_label.text = "Lv.?"
		hp_bar.value = 0
		avatar_rect.color = Color(0.3, 0.3, 0.3)
		return

	avatar_rect.color = c.visual_color
	name_label.text = c.display_name
	level_label.text = "Lv.%d" % c.level
	# HP 条用满血显示(实际战斗中由战斗系统更新)
	hp_bar.value = HP_BAR_MAX
