extends CanvasLayer
## 战斗 HUD
## 显示:敌人 HP + 玩家 HP + 当前评分 + 战斗计时 + 模式切换按钮
## 默认隐藏,CombatManager.combat_started → 显示;战斗模式可在 UI 内切换(AFK ↔ MANUAL)

signal hud_dismissed

# 战斗模式常量(不依赖 CombatManager.CombatMode,避免 import 失败)
const MODE_AFK: int = 0
const MODE_MANUAL: int = 1

# === 节点引用 ===
@onready var score_label: Label = $RootPanel/TopBar/ScoreLabel
@onready var timer_label: Label = $RootPanel/TopBar/TimerLabel
@onready var enemy_hp_bar: ProgressBar = $RootPanel/EnemyInfo/EnemyHpBar
@onready var enemy_name_label: Label = $RootPanel/EnemyInfo/EnemyNameLabel
@onready var player_hp_bar: ProgressBar = $RootPanel/PlayerInfo/PlayerHpBar
@onready var player_name_label: Label = $RootPanel/PlayerInfo/PlayerNameLabel
@onready var mode_label: Label = $RootPanel/BottomBar/ModeLabel
@onready var hint_label: Label = $RootPanel/BottomBar/HintLabel
@onready var mode_switch_button: Button = $RootPanel/BottomBar/ModeSwitchButton

# === 状态 ===
var _enemy: Node3D = null
var _player_max_hp: int = 100
var _player_hp: int = 100
var _enemy_max_hp: int = 0
var _enemy_hp: int = 0
var _start_time_ms: int = 0
var _combat_active: bool = false

const SCORE_TEXT := ["C", "B", "A", "S"]
const SCORE_COLORS := [Color(0.7, 0.7, 0.7), Color(0.3, 0.6, 1.0), Color(0.7, 0.3, 1.0), Color(1.0, 0.85, 0.2)]
# 模式 → (中文标签, 操作提示, 切换按钮文本)3 元组
const MODE_DATA := [
	["挂机", "自动攻击中,高频移动可升级评分", "切到手动"],
	["手动", "按 F 释放技能,0.5s 内多次操作可升级评分", "切到挂机"],
]


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	visible = false
	add_to_group(&"combat_hud")  # 供 player_movement 用 group 查找,避免 find_child 硬编码
	enemy_name_label.text = "敌人"
	player_name_label.text = "玩家"
	enemy_hp_bar.value = 100
	enemy_hp_bar.max_value = 100
	player_hp_bar.value = 100
	player_hp_bar.max_value = 100
	if Engine.has_singleton("CombatManager"):
		CombatManager.combat_started.connect(_on_combat_started)
		CombatManager.combat_ended.connect(_on_combat_ended)
		CombatManager.score_changed.connect(_on_score_changed)
		CombatManager.mode_changed.connect(_on_mode_changed)
		if mode_switch_button:
			mode_switch_button.pressed.connect(_on_mode_switch_pressed)
	else:
		push_warning("[CombatHUD] CombatManager 单例尚未注册")


func _process(_delta: float) -> void:
	if not _combat_active:
		return
	var elapsed: float = (Time.get_ticks_msec() - _start_time_ms) / 1000.0
	timer_label.text = "%02d:%02d" % [int(elapsed) / 60, int(elapsed) % 60]
	if is_instance_valid(_enemy) and _enemy.has_method("current_hp"):
		_enemy_hp = int(_enemy.current_hp)
		_enemy_max_hp = int(_enemy.max_hp)
		if _enemy_max_hp > 0:
			enemy_hp_bar.value = float(_enemy_hp) / float(_enemy_max_hp) * 100.0


# === 信号回调 ===

func _on_combat_started(enemy: Node3D, mode: int) -> void:
	_enemy = enemy
	if enemy != null:
		enemy_name_label.text = enemy.name
		if enemy.has_method("max_hp"):
			_enemy_max_hp = int(enemy.max_hp)
			_enemy_hp = _enemy_max_hp
			enemy_hp_bar.max_value = 100.0
			enemy_hp_bar.value = 100.0
	_start_time_ms = Time.get_ticks_msec()
	_combat_active = true
	_apply_mode(mode)
	score_label.text = "C"
	score_label.modulate = SCORE_COLORS[0]
	visible = true
	show_hud()


func _on_combat_ended(_victory: bool, final_score: int, _currency: int, _xp: int) -> void:
	_combat_active = false
	score_label.text = "%s!" % SCORE_TEXT[final_score]
	score_label.modulate = SCORE_COLORS[final_score]
	var tween: Tween = create_tween()
	tween.tween_interval(2.0)
	tween.tween_callback(_dismiss_hud)


func _on_score_changed(new_score: int) -> void:
	if new_score < 0 or new_score > 3:
		return
	score_label.text = SCORE_TEXT[new_score]
	score_label.modulate = SCORE_COLORS[new_score]


func _on_mode_changed(new_mode: int) -> void:
	_apply_mode(new_mode)


func _on_mode_switch_pressed() -> void:
	# AFK ↔ MANUAL 来回切(防御性:非战斗 / 单例缺失都跳过)
	if not Engine.has_singleton("CombatManager") or not CombatManager.is_combat_active():
		return
	var current: int = CombatManager.get_current_mode()
	CombatManager.switch_mode(MODE_MANUAL if current == MODE_AFK else MODE_AFK)


# === 内部辅助 ===

# 模式应用到 UI(标签 / 提示 / 按钮文本),MODE_DATA 表驱动
func _apply_mode(mode: int) -> void:
	var idx: int = mode if mode >= 0 and mode < MODE_DATA.size() else -1
	if idx < 0:
		return
	var data: Array = MODE_DATA[idx]
	mode_label.text = "模式:%s" % data[0]
	hint_label.text = data[1]
	if mode_switch_button:
		mode_switch_button.text = data[2]


# === API ===

func update_player_hp(current_hp: int, max_hp: int) -> void:
	_player_hp = current_hp
	_player_max_hp = max_hp
	if _player_max_hp > 0:
		player_hp_bar.max_value = 100.0
		player_hp_bar.value = float(_player_hp) / float(_player_max_hp) * 100.0

func show_hud() -> void: visible = true
func hide_hud() -> void: visible = false

func _dismiss_hud() -> void:
	_combat_active = false
	hide_hud()
	hud_dismissed.emit()