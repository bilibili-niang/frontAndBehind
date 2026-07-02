extends CharacterBody3D
## 玩家移动控制 + 自由攀爬系统 + 战斗集成
## 战斗相关:近战范围内按 attack 键开始战斗;战斗时锁定攀爬

@export var speed := 5.0
@export var jump_force := 8.0
@export var mouse_sensitivity := 0.002
@export var gravity := 20.0

# 攀爬参数
@export var climb_speed := 2.0
@export var max_stamina := 100.0
@export var stamina_drain := 5.0
@export var stamina_recover := 10.0
@export var climb_ray_distance := 1.5
@export var climb_min_slope_dot := 0.5

# 战斗参数
@export var combat_search_radius: float = 2.5
@export var player_max_hp: int = 100

var stamina: float = max_stamina
var is_climbing: bool = false
var climb_normal: Vector3 = Vector3.ZERO
var player_hp: int = 100
var is_in_combat: bool = false
var _auto_skill_timer: float = 0.0
## 当前战斗中的敌人引用(_on_enemy_died 用它做 is_instance_valid 守门)
var _current_enemy: Node3D = null

@onready var camera_pivot: Node3D = $CameraPivot
@onready var camera: Camera3D = $CameraPivot/Camera3D

func _ready() -> void:
	Input.set_mouse_mode(Input.MOUSE_MODE_CAPTURED)
	player_hp = player_max_hp
	add_to_group("player")
	# 监听战斗结束,恢复正常控制
	if Engine.has_singleton("CombatManager"):
		CombatManager.combat_ended.connect(_on_combat_ended)
		CombatManager.combat_started.connect(_on_combat_started)

func _input(event: InputEvent) -> void:
	# 对话激活时锁定玩家输入(交给 DialogueBox 处理)
	if Engine.has_singleton("DialogueSystem") and DialogueSystem.is_dialogue_active():
		return

	# 鼠标视角旋转(只在 3D 模式 + 捕获鼠标时)
	if event is InputEventMouseMotion and Input.get_mouse_mode() == Input.MOUSE_MODE_CAPTURED:
		# 攀爬时不旋转角色(已朝向墙面);战斗中锁视角(战斗镜头锁 3D)
		if not is_climbing and not is_in_combat:
			rotate_y(-event.relative.x * mouse_sensitivity)
			camera_pivot.rotate_x(-event.relative.y * mouse_sensitivity)
			camera_pivot.rotation.x = clamp(camera_pivot.rotation.x, deg_to_rad(-80), deg_to_rad(80))

	if event.is_action_pressed("ui_cancel"):
		# ESC 触发暂停管理器(原神风格)
		PauseManager.toggle_pause()

	if event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_LEFT:
		Input.set_mouse_mode(Input.MOUSE_MODE_CAPTURED)

	# 攻击键(F 或鼠标右键):战斗中=释放技能,战外=开始战斗
	if event.is_action_pressed("attack"):
		if is_in_combat:
			# 战斗中按 attack:作为"释放技能"(手动模式才触发,挂机模式忽略)
			if Engine.has_singleton("CombatManager"):
				if CombatManager.get_current_mode() == CombatManager.CombatMode.MANUAL:
					CombatManager.register_skill_use("player_skill")
					_damage_enemy()
		else:
			# 战外按 attack:尝试开始战斗
			_try_start_combat()


func _physics_process(delta: float) -> void:
	# 体力恢复(只在地面 + 不在攀爬 + 不在战斗)
	if is_on_floor() and not is_climbing and not is_in_combat:
		stamina = min(max_stamina, stamina + stamina_recover * delta)

	# 战斗时锁攀爬 + 自动对最近敌人释放技能
	if is_in_combat:
		_handle_combat_tick(delta)
		move_and_slide()
		return

	if is_climbing:
		_handle_climbing(delta)
	else:
		_handle_normal_movement(delta)
		# 检查能否进入攀爬(战斗时不允许)
		if not is_in_combat and _can_start_climb() and Input.is_action_pressed("climb_up"):
			_start_climbing()

	move_and_slide()


# === 战斗集成 ===

# 查找范围内最近敌人,若存在则开始战斗
func _try_start_combat() -> void:
	if not Engine.has_singleton("CombatManager"):
		return
	if CombatManager.is_combat_active():
		return
	var nearest: Node3D = _find_nearest_enemy()
	if nearest == null:
		return
	# 缓存当前敌人引用(_on_enemy_died 用它做 is_instance_valid 守门)
	_current_enemy = nearest
	# 监听敌人死亡 → 自动结束战斗(胜利)
	if nearest.has_signal("died"):
		# 防重复连接
		if not nearest.died.is_connected(_on_enemy_died):
			nearest.died.connect(_on_enemy_died)
	# 按当前出战角色的 archetype 决定战斗模式(挂机 / 半自动 / 手动)
	# 半自动本期按挂机处理(自动普攻 + 技能),等后续接技能系统再分离
	CombatManager.start_combat(nearest, _resolve_combat_mode())


# 读当前出战角色的 archetype,映射为 CombatMode
# auto / semi → AFK(本期半自动 = 挂机,TODO:加手动技能按钮后改 semi → 独立模式)
# manual → MANUAL(玩家按 attack 键释放技能)
func _resolve_combat_mode() -> int:
	if not Engine.has_singleton("CombatManager"):
		return 0  # fallback:AFK(枚举值)
	if not Engine.has_singleton("CharacterManager"):
		return CombatManager.CombatMode.AFK
	var ch: Resource = CharacterManager.get_current()
	if ch == null:
		return CombatManager.CombatMode.AFK
	var archetype: String = String(ch.get("archetype", "auto"))
	match archetype:
		"manual":
			return CombatManager.CombatMode.MANUAL
		"auto", "semi":
			return CombatManager.CombatMode.AFK
		_:
			return CombatManager.CombatMode.AFK


# 玩家伤害当前敌人(从 _handle_combat_tick 抽出,被 attack 输入和 tick 复用)
func _damage_enemy() -> void:
	if not Engine.has_singleton("CombatManager"):
		return
	var enemy: Node3D = CombatManager.get_current_enemy()
	if enemy == null:
		return
	if not is_instance_valid(enemy):
		return
	if enemy.has_method("is_alive") and not enemy.is_alive():
		return
	var damage: int = _get_player_attack()
	if enemy.has_method("take_damage"):
		enemy.take_damage(damage)


# 战斗开始回调:同步初始 HP 给 HUD + 重置自动攻击计时
func _on_combat_started(enemy: Node3D, _mode: int) -> void:
	is_in_combat = true
	_auto_skill_timer = 0.0
	# 缓存当前敌人引用(start_combat 也会赋值,这里再确认一次)
	if enemy != null and is_instance_valid(enemy):
		_current_enemy = enemy
	# 通知 HUD 同步玩家 HP
	var hud: Node = _find_combat_hud()
	if hud and hud.has_method("update_player_hp"):
		hud.update_player_hp(player_hp, player_max_hp)


# 找到 CombatHUD 节点(优先用 group 查找,fallback 到 find_child)
# 缓存到 _combat_hud_cache 避免每帧查询
var _combat_hud_cache: Node = null

func _find_combat_hud() -> Node:
	if _combat_hud_cache != null and is_instance_valid(_combat_hud_cache):
		return _combat_hud_cache
	if get_tree() == null:
		return null
	# 优先 group(combat_hud)查找
	var nodes: Array = get_tree().get_nodes_in_group(&"combat_hud")
	if not nodes.is_empty():
		_combat_hud_cache = nodes[0]
		return _combat_hud_cache
	# fallback:按节点名
	_combat_hud_cache = get_tree().root.find_child("CombatHud", true, false)
	return _combat_hud_cache


# 敌人死亡回调:自动结束战斗(胜利)
# 用 _current_enemy 做 is_instance_valid 守门,避免敌人 queue_free 后误触发
func _on_enemy_died() -> void:
	# 敌人可能在 emit 后 1.5s 才真销毁(tween 延迟),先做有效性检查
	if _current_enemy != null and not is_instance_valid(_current_enemy):
		_current_enemy = null
	if not Engine.has_singleton("CombatManager"):
		return
	if not CombatManager.is_combat_active():
		return
	CombatManager.end_combat(true)
	# 战斗已结束,断开信号连接(防止后续误触发) + 清空引用
	_disconnect_enemy_signal()


## 断开当前敌人 died 信号(战斗结束 / 玩家死亡 / 敌人死亡时调用)
func _disconnect_enemy_signal() -> void:
	if _current_enemy != null and is_instance_valid(_current_enemy):
		if _current_enemy.has_signal("died"):
			if _current_enemy.died.is_connected(_on_enemy_died):
				_current_enemy.died.disconnect(_on_enemy_died)
	_current_enemy = null


# 玩家受到伤害(敌人调过来)
func take_damage(amount: int) -> void:
	if amount <= 0:
		return
	if is_climbing:
		_stop_climbing(false)
	player_hp = max(0, player_hp - amount)
	print("[PlayerMovement] 受到 %d 伤害,剩余 HP: %d/%d" % [amount, player_hp, player_max_hp])
	# 同步 HUD
	var hud: Node = _find_combat_hud()
	if hud and hud.has_method("update_player_hp"):
		hud.update_player_hp(player_hp, player_max_hp)
	# 通知战斗管理器扣分
	if Engine.has_singleton("CombatManager"):
		CombatManager.register_hit_taken()
	# 死亡判定
	if player_hp <= 0:
		if Engine.has_singleton("CombatManager") and CombatManager.is_combat_active():
			CombatManager.end_combat(false)
		# 简化:原地复活(避免卡死)
		player_hp = player_max_hp
		print("[PlayerMovement] 玩家死亡,自动复活")


# 自动技能释放:每 0.8s 自动 register_skill_use + 对当前敌人造成伤害
# 模式分支:
#   AFK(auto/semi):纯自动,普攻 + 技能都由 tick 触发
#   MANUAL:普攻不自动(0.8s tick 不触发),等玩家按 attack 键在 _input 里手动释放
# 注:手动模式下 0.8s tick 不调 register_skill_use,避免自动行为污染评分
func _handle_combat_tick(_delta: float) -> void:
	if not Engine.has_singleton("CombatManager"):
		return
	if not CombatManager.is_combat_active():
		return
	var mode: int = CombatManager.get_current_mode()
	# 手动模式:tick 不做任何事,等玩家按 attack 释放技能(在 _input 里)
	if mode == CombatManager.CombatMode.MANUAL:
		return
	# 挂机 / 半自动:每 0.8s 自动普攻
	_auto_skill_timer += _delta
	if _auto_skill_timer >= 0.8:
		_auto_skill_timer = 0.0
		CombatManager.register_skill_use("auto_basic_attack")
		_damage_enemy()


# 读取当前出战角色的攻击力(base + 等级加成),没角色返回基础 10
func _get_player_attack() -> int:
	if not Engine.has_singleton("CharacterManager"):
		return 10
	var c: Resource = CharacterManager.get_current()
	if c != null and c.has_method("get_attack"):
		return int(c.get_attack())
	return 10


# 查找范围内最近敌人
func _find_nearest_enemy() -> Node3D:
	var enemies: Array = get_tree().get_nodes_in_group("enemies")
	if enemies.is_empty():
		return null
	var best: Node3D = null
	var best_dist: float = combat_search_radius
	for e in enemies:
		if not is_instance_valid(e):
			continue
		if e.has_method("is_alive") and not e.is_alive():
			continue
		var d: float = global_position.distance_to(e.global_position)
		if d <= best_dist:
			best_dist = d
			best = e
	return best


# 战斗结束回调
func _on_combat_ended(victory: bool, _score: int, _currency: int, _xp: int) -> void:
	is_in_combat = false
	_auto_skill_timer = 0.0
	# 任何形式的战斗结束(胜利 / 失败 / 玩家逃跑)都断开敌人 died 信号
	_disconnect_enemy_signal()
	print("[PlayerMovement] 战斗结束,胜利=%s,恢复自由移动" % victory)


func _handle_normal_movement(delta: float) -> void:
	# 重力
	if not is_on_floor():
		velocity.y -= gravity * delta

	# 跳跃
	if Input.is_action_just_pressed("jump") and is_on_floor():
		velocity.y = jump_force

	# 移动输入
	var input_dir: Vector2 = Input.get_vector("move_left", "move_right", "move_forward", "move_backward")
	var direction: Vector3 = (transform.basis * Vector3(input_dir.x, 0, input_dir.y)).normalized()

	if direction:
		velocity.x = direction.x * speed
		velocity.z = direction.z * speed
	else:
		velocity.x = move_toward(velocity.x, 0, speed * delta * 10)
		velocity.z = move_toward(velocity.z, 0, speed * delta * 10)


func _can_start_climb() -> bool:
	if stamina < 5.0:
		return false
	var space: PhysicsDirectSpaceState3D = get_world_3d().direct_space_state
	var query: PhysicsRayQueryParameters3D = PhysicsRayQueryParameters3D.create(
		global_position,
		global_position - transform.basis.z * climb_ray_distance
	)
	query.exclude = [self]
	var result: Dictionary = space.intersect_ray(query)
	if result.is_empty():
		return false
	var normal: Vector3 = result.normal
	# 墙面法线与 Y 轴夹角 > 60°(即 dot < 0.5)
	return normal.dot(Vector3.UP) < climb_min_slope_dot


func _start_climbing() -> void:
	var space: PhysicsDirectSpaceState3D = get_world_3d().direct_space_state
	var query: PhysicsRayQueryParameters3D = PhysicsRayQueryParameters3D.create(
		global_position,
		global_position - transform.basis.z * climb_ray_distance
	)
	query.exclude = [self]
	var result: Dictionary = space.intersect_ray(query)
	if result.is_empty():
		return

	is_climbing = true
	climb_normal = result.normal
	velocity = Vector3.ZERO


func _handle_climbing(delta: float) -> void:
	# 体力消耗
	stamina -= stamina_drain * delta
	if stamina <= 0.0:
		_stop_climbing(true)
		return

	# 攀爬方向
	var input: Vector3 = Vector3.ZERO
	if Input.is_action_pressed("climb_up"):
		input.y += 1.0
	if Input.is_action_pressed("climb_down"):
		input.y -= 1.0
	if Input.is_action_pressed("move_left"):
		input.x -= 1.0
	if Input.is_action_pressed("move_right"):
		input.x += 1.0

	if input.length() > 0.01:
		# 沿墙面移动:climb_normal * 垂直 + transform.basis.x * 水平
		var climb_dir: Vector3 = climb_normal * input.y + transform.basis.x * input.x
		global_position += climb_dir.normalized() * climb_speed * delta

	# 朝向墙面
	var look_target: Vector3 = global_position - climb_normal
	look_at(look_target, Vector3.UP)

	# 跳出
	if Input.is_action_just_pressed("jump"):
		velocity = climb_normal * 5.0 + Vector3.UP * 3.0
		_stop_climbing(false)

func _stop_climbing(apply_gravity: bool) -> void:
	is_climbing = false
	climb_normal = Vector3.ZERO
	if apply_gravity:
		velocity.y = 0.0