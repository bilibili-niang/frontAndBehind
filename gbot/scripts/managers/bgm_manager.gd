extends Node
## 战斗 BGM 管理器(全局单例)
## 负责:根据评分切换战斗曲目 + 0.5s 淡入淡出
## 占位说明:目前没有真音频文件,使用空 AudioStreamPlayer
##   真实音频接入时,把 _create_player 里的 stream 替换为 preload 即可

signal track_changed(score: int)

# === 配置 ===
const FADE_DURATION := 0.5  # 秒
const TARGET_VOLUME := 1.0

# === 内部 ===
# 每个评分一个独立 player,便于交叉淡入淡出
var _players: Dictionary = {}  # score -> AudioStreamPlayer
var _active_score: int = -1
var _tweens: Array[Tween] = []


## 设置主音量(dB,只影响当前 active 评分)
## 已知遗留:跨评分切换时,新 active 会用 play_for_score 重新 fade 到 0dB,
## 此时音量设置会失效,玩家需再调一次。完整解决需要让 play_for_score
## 读 SettingsManager(等真音频接入后再优化)。
func set_volume_db(volume_db: float) -> void:
	if _active_score < 0 or not _players.has(_active_score):
		return
	var p: AudioStreamPlayer = _players[_active_score]
	if p != null:
		p.volume_db = volume_db


func _ready() -> void:
	Engine.register_singleton("BGMManager", self)
	process_mode = Node.PROCESS_MODE_ALWAYS
	# 预创建 4 个 player(对应 C/B/A/S)
	for score in range(4):
		var p: AudioStreamPlayer = AudioStreamPlayer.new()
		p.bus = "Master"
		p.volume_db = -80.0  # 静音状态
		p.autoplay = false
		add_child(p)
		_players[score] = p
	print("[BGMManager] 已就绪(BGM 占位,无真实音频)")


## 根据评分切换曲目(0=C, 1=B, 2=A, 3=S)
func play_for_score(score: int) -> void:
	if score < 0 or score > 3:
		push_warning("[BGMManager] 无效评分 %d" % score)
		return
	if score == _active_score:
		return  # 已经在播放同一曲目

	# 1. 旧的淡出
	if _active_score >= 0 and _players.has(_active_score):
		var old_player: AudioStreamPlayer = _players[_active_score]
		_fade_to(old_player, -80.0)

	# 2. 新的淡入
	var new_player: AudioStreamPlayer = _players[score]
	if not new_player.playing:
		new_player.play()
	_fade_to(new_player, linear_to_db(TARGET_VOLUME))

	_active_score = score
	track_changed.emit(score)
	print("[BGMManager] 切换评分 BGM → %s" % _score_label(score))


## 停止所有 BGM
func stop() -> void:
	for score in _players.keys():
		var p: AudioStreamPlayer = _players[score]
		_fade_to(p, -80.0)
		if p.playing:
			p.stop()
	_active_score = -1
	print("[BGMManager] BGM 已停止")


# === 内部 ===

# 用 Tween 把 player 的 volume_db 平滑过渡到目标
func _fade_to(player: AudioStreamPlayer, target_db: float) -> void:
	var tween: Tween = create_tween()
	tween.tween_property(player, "volume_db", target_db, FADE_DURATION)
	_tweens.append(tween)


func _score_label(score: int) -> String:
	match score:
		0:
			return "C(平静)"
		1:
			return "B(动感)"
		2:
			return "A(激昂)"
		3:
			return "S(史诗)"
		_:
			return "?"