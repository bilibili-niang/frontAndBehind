extends CharacterBody3D
## 敌人基类
## 状态机:IDLE / CHASE / ATTACK / DEAD
## AI 简化版:看到玩家 → 追击 → 进攻击范围 → 攻击
## 子类需设置 _setup_stats() 在 _ready 里调用

class_name EnemyBase

# === 信号 ===
signal died(enemy: Node3D)
signal attacked_player(enemy: Node3D, damage: int)

# === 状态枚举 ===
enum State { IDLE, CHASE, ATTACK, DEAD }

# === 属性(子类在 _ready 前赋值) ===
var max_hp: int = 100
var current_hp: int = 100
var attack_power: int = 10
var defense: int = 0
var xp_reward: int = 20
var currency_reward: int = 100

# === 行为参数 ===
@export var detection_range: float = 12.0
@export var attack_range: float = 2.0
@export var move_speed: float = 3.0
@export var attack_cooldown: float = 1.5
@export var rotation_speed: float = 8.0

# === 内部状态 ===
var _state: int = State.IDLE
var _player: Node3D = null
var _attack_timer: float = 0.0
var _gravity: float = 20.0


func _ready() -> void:
	_setup_stats()
	# 默认有重力 + 地面检测
	add_to_group("enemies")
	# 查找玩家(放到 Enemies 同级或子节点都行)
	_player = get_tree().get_first_node_in_group("player")
	# 默认 IDLE
	_state = State.IDLE


func _physics_process(delta: float) -> void:
	if _state == State.DEAD:
		return

	# 计时器推进
	if _attack_timer > 0.0:
		_attack_timer -= delta

	# 重力(简单)
	if not is_on_floor():
		velocity.y -= _gravity * delta

	# 状态机
	match _state:
		State.IDLE:
			_state_idle(delta)
		State.CHASE:
			_state_chase(delta)
		State.ATTACK:
			_state_attack(delta)

	move_and_slide()


# 子类重写,设置 max_hp / attack_power 等
func _setup_stats() -> void:
	pass


# === 战斗 API ===

# 敌人受到伤害(damage 已减防御)
func take_damage(amount: int) -> void:
	if _state == State.DEAD:
		return
	current_hp -= max(0, amount - defense)
	print("[%s] 受伤 %d, 剩余 HP %d/%d" % [name, amount, current_hp, max_hp])
	if current_hp <= 0:
		_die()


## 查询敌人是否还活着
func is_alive() -> bool:
	return _state != State.DEAD


# 敌人死亡
func _die() -> void:
	_state = State.DEAD
	died.emit(self)
	print("[%s] 死亡" % name)
	# 1.5s 后彻底销毁
	var tween: Tween = create_tween()
	tween.tween_interval(1.5)
	tween.tween_callback(queue_free)


# === 状态机 ===

# IDLE: 静止,检测玩家
func _state_idle(_delta: float) -> void:
	velocity.x = 0.0
	velocity.z = 0.0
	if _player == null:
		_player = get_tree().get_first_node_in_group("player")
		return
	if _distance_to_player() <= detection_range:
		_state = State.CHASE


# CHASE: 朝玩家移动
func _state_chase(delta: float) -> void:
	if _player == null:
		_state = State.IDLE
		return
	var dist: float = _distance_to_player()
	if dist > detection_range * 1.5:
		_state = State.IDLE
		return
	if dist <= attack_range:
		_state = State.ATTACK
		_attack_timer = attack_cooldown
		return
	# 朝玩家移动
	var dir: Vector3 = (_player.global_position - global_position)
	dir.y = 0
	if dir.length() > 0.01:
		dir = dir.normalized()
		velocity.x = dir.x * move_speed
		velocity.z = dir.z * move_speed
		# 平滑旋转朝向玩家
		var look_target: Vector3 = global_position + dir
		var target_yaw: float = atan2(-dir.x, -dir.z)
		rotation.y = lerp_angle(rotation.y, target_yaw, rotation_speed * delta)


# ATTACK: 攻击玩家
func _state_attack(_delta: float) -> void:
	velocity.x = 0.0
	velocity.z = 0.0
	if _player == null:
		_state = State.IDLE
		return
	var dist: float = _distance_to_player()
	# 离开攻击范围 → 继续追击
	if dist > attack_range * 1.2:
		_state = State.CHASE
		return
	if _attack_timer <= 0.0:
		_perform_attack()
		_attack_timer = attack_cooldown


# 执行一次攻击(子类可重写)
func _perform_attack() -> void:
	attacked_player.emit(self, attack_power)
	print("[%s] 攻击玩家 伤害 %d" % [name, attack_power])
	# === 关键: 直接对玩家造成伤害(若玩家没监听 signal 就走这条路) ===
	if _player == null:
		_player = get_tree().get_first_node_in_group("player")
	if _player != null and is_instance_valid(_player):
		if _player.has_method("take_damage"):
			_player.take_damage(attack_power)


# === 工具 ===

# 与玩家的水平距离
func _distance_to_player() -> float:
	if _player == null:
		return INF
	var d: Vector3 = _player.global_position - global_position
	return Vector2(d.x, d.z).length()