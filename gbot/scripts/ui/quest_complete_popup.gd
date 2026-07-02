extends CanvasLayer
## 任务完成弹窗(屏幕中央)
## 任务完成时弹出,显示奖励 + 2s 后自动消失 / 点任意键关闭
## process_mode = PROCESS_MODE_ALWAYS:暂停时也能弹
## 单例化:任意脚本可调用 show_completion(quest_id, rewards) 触发

# === 节点引用 ===
@onready var _root: Control = $Root
@onready var _title_label: Label = $Root/Panel/MarginContainer/VBoxContainer/TitleLabel
@onready var _quest_label: Label = $Root/Panel/MarginContainer/VBoxContainer/QuestLabel
@onready var _reward_label: Label = $Root/Panel/MarginContainer/VBoxContainer/RewardLabel
@onready var _hint_label: Label = $Root/Panel/MarginContainer/VBoxContainer/HintLabel

# === 配置 ===
const AUTO_HIDE_SEC: float = 2.0
const FADE_DURATION: float = 0.3


func _ready() -> void:
	# 暂停时仍能弹
	process_mode = Node.PROCESS_MODE_ALWAYS
	# 默认隐藏
	_root.visible = false
	_root.modulate.a = 0.0
	# 等管理节点就绪
	await get_tree().process_frame
	if Engine.has_singleton("QuestManager"):
		QuestManager.quest_completed.connect(_on_quest_completed)


func _unhandled_input(event: InputEvent) -> void:
	# 显示中按任意键关闭
	if not _root.visible:
		return
	if event is InputEventKey and event.pressed:
		_hide()


# === 公共 API ===

## 显示完成弹窗
## quest_id:任务 id(可选,显示用)
## rewards:奖励字典 {currency, xp, items}
func show_completion(quest_id: String, rewards: Dictionary) -> void:
	if quest_id.is_empty():
		return
	var q: Quest = null
	if Engine.has_singleton("QuestManager"):
		q = QuestManager.get_database().get_quest(quest_id)
	if q == null:
		_quest_label.text = quest_id
	else:
		_quest_label.text = q.title
	_reward_label.text = _format_rewards(rewards)
	_hint_label.text = "点任意键关闭 (%ds)" % int(AUTO_HIDE_SEC)
	# 弹出
	_root.visible = true
	var tween := create_tween()
	tween.tween_property(_root, "modulate:a", 1.0, FADE_DURATION)
	# 定时关闭
	await get_tree().create_timer(AUTO_HIDE_SEC).timeout
	if _root.visible:
		_hide()


# === 内部 ===

func _hide() -> void:
	var tween := create_tween()
	tween.tween_property(_root, "modulate:a", 0.0, FADE_DURATION)
	await tween.finished
	_root.visible = false


func _format_rewards(rewards: Dictionary) -> String:
	var parts: Array[String] = []
	var currency: int = int(rewards.get("currency", 0))
	if currency > 0:
		parts.append("¥%d" % (currency / 100))
	var xp: int = int(rewards.get("xp", 0))
	if xp > 0:
		parts.append("经验 %d" % xp)
	var items: Array = rewards.get("items", [])
	if items.size() > 0:
		parts.append("物品 × %d" % items.size())
	if parts.is_empty():
		return "(无奖励)"
	return "  ".join(parts)


# === 信号回调 ===

func _on_quest_completed(quest_id: String, rewards: Dictionary) -> void:
	show_completion(quest_id, rewards)
