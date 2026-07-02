extends Node
## 战斗管理器(全局单例)
## 负责:双模式战斗调度 + C/B/A/S 动态评分 + 战斗奖励结算
## 评分规则(参考鬼泣):
##   - 0.5s 内高频操作 → 评分 +1(可升到 S)
##   - 被击中 / 漏接技能 → 评分 -1
##   - 0.5s 内无操作 → 评分不变
## 战斗模式:挂机(自动释放)/ 手动(玩家按键)
## 奖励:¥100 × 倍率(C=1/B=1.5/A=2/S=3) + 经验(评分越高越多)

# === 信号 ===
signal combat_started(enemy: Node3D, mode: int)
signal combat_ended(victory: bool, final_score: int, currency: int, xp: int)
signal score_changed(new_score: int)
signal mode_changed(new_mode: int)

# === 枚举 ===
enum CombatMode { AFK, MANUAL }
enum Score { C, B, A, S }

# === 配置常量 ===
const BASE_REWARD := 100  # 基础人民币奖励(分)
const REWARD_MULTIPLIER := [1.0, 1.5, 2.0, 3.0]
const XP_MULTIPLIER := [1.0, 1.5, 2.0, 3.0]
const HIGH_FREQ_THRESHOLD := 3  # 0.5s 内 ≥ 3 次操作 → 评分 +1
const IDLE_WINDOW := 0.5  # 评分统计窗口(秒)

# === 状态 ===
var is_in_combat: bool = false
var current_mode: int = CombatMode.AFK
var current_score: int = Score.C
var current_enemy: Node3D = null
var _operation_timestamps: Array[float] = []  # 滑动窗口记录操作时间
var _last_hit_taken_time: float = -1.0
var _combat_start_time: float = 0.0


func _ready() -> void:
	Engine.register_singleton("CombatManager", self)
	# 即使暂停也能接收信号结算
	process_mode = Node.PROCESS_MODE_ALWAYS
	print("[CombatManager] 已就绪")


func _process(delta: float) -> void:
	if not is_in_combat:
		return
	# 清理滑动窗口外的旧记录
	_prune_old_operations()


## 开始战斗
func start_combat(enemy: Node3D, mode: int) -> void:
	if is_in_combat:
		push_warning("[CombatManager] 已在战斗中,忽略新的 start_combat")
		return
	if enemy == null:
		push_error("[CombatManager] enemy 为 null,无法开始战斗")
		return

	is_in_combat = true
	current_mode = mode
	current_enemy = enemy
	current_score = Score.C
	_operation_timestamps.clear()
	_last_hit_taken_time = -1.0
	_combat_start_time = Time.get_ticks_msec()

	combat_started.emit(enemy, mode)
	mode_changed.emit(mode)
	score_changed.emit(current_score)
	print("[CombatManager] 战斗开始: 模式=%s 敌人=%s" % [_mode_to_str(mode), enemy.name])


## 结束战斗(胜利 / 失败)
func end_combat(victory: bool) -> void:
	if not is_in_combat:
		return

	var final_score: int = current_score
	var reward_mult: float = REWARD_MULTIPLIER[final_score]
	var xp_mult: float = XP_MULTIPLIER[final_score]
	var currency: int = int(BASE_REWARD * reward_mult)
	var xp: int = int(50 * xp_mult)

	is_in_combat = false
	current_enemy = null
	_operation_timestamps.clear()

	combat_ended.emit(victory, final_score, currency, xp)
	print("[CombatManager] 战斗结束: 胜利=%s 评分=%s 奖励=¥%d 经验=%d" % [victory, _score_to_str(final_score), currency, xp])


## 切换战斗模式(战斗中可调,非战斗时无效)
## 由 CombatHUD 按钮调用,UI 触发 → 改 state → 发信号给所有监听者
func switch_mode(new_mode: int) -> void:
	if not is_in_combat:
		push_warning("[CombatManager] 非战斗中,无法切换模式")
		return
	if new_mode == current_mode:
		return  # 无变化,避免重复 emit
	current_mode = new_mode
	mode_changed.emit(new_mode)
	print("[CombatManager] 战斗模式切换 → %s" % _mode_to_str(new_mode))


## 注册一次玩家技能释放(手动/挂机都走这里)
func register_skill_use(skill_id: String) -> void:
	if not is_in_combat:
		return
	var now: float = Time.get_ticks_msec() / 1000.0
	_operation_timestamps.append(now)
	_evaluate_score_upgrade()


## 注册玩家被击中
func register_hit_taken() -> void:
	if not is_in_combat:
		return
	current_score = max(Score.C, current_score - 1)
	score_changed.emit(current_score)
	print("[CombatManager] 玩家被击中 → 评分 %s" % _score_to_str(current_score))


## 获取当前评分(0=C, 1=B, 2=A, 3=S)
func get_current_score() -> int:
	return current_score


## 获取当前战斗模式
func get_current_mode() -> int:
	return current_mode


## 是否处于战斗中
func is_combat_active() -> bool:
	return is_in_combat


## 获取当前战斗中的敌人(供玩家伤害敌人用)
func get_current_enemy() -> Node3D:
	if not is_in_combat:
		return null
	if not is_instance_valid(current_enemy):
		current_enemy = null
		is_in_combat = false
		return null
	return current_enemy


# === 内部 ===

# 检查操作频率,高频 → 评分 +1
func _evaluate_score_upgrade() -> void:
	_prune_old_operations()
	if _operation_timestamps.size() >= HIGH_FREQ_THRESHOLD and current_score < Score.S:
		current_score += 1
		score_changed.emit(current_score)
		# 清空窗口,避免一次操作触发多次升级
		_operation_timestamps.clear()
		print("[CombatManager] 高频操作 → 评分 %s" % _score_to_str(current_score))


# 清理超出 IDLE_WINDOW 的旧记录
func _prune_old_operations() -> void:
	if _operation_timestamps.is_empty():
		return
	var now: float = Time.get_ticks_msec() / 1000.0
	while not _operation_timestamps.is_empty():
		var first: float = _operation_timestamps[0]
		if now - first > IDLE_WINDOW:
			_operation_timestamps.pop_front()
		else:
			break


func _mode_to_str(mode: int) -> String:
	match mode:
		CombatMode.AFK:
			return "挂机"
		CombatMode.MANUAL:
			return "手动"
		_:
			return "未知"


func _score_to_str(score: int) -> String:
	match score:
		Score.C:
			return "C"
		Score.B:
			return "B"
		Score.A:
			return "A"
		Score.S:
			return "S"
		_:
			return "?"