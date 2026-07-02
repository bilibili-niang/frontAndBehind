extends Node
## 设置管理器(全局单例)
## 负责:玩家偏好(音量 / 分辨率 / 键位)的内存存储 + 持久化
## 文件:user://settings.cfg(用 ConfigFile 格式,人手可读)
## 写入触发:玩家关闭设置菜单时(避免 _process 内 IO)
## 注册为 autoload:SettingsManager

# === 信号 ===
signal setting_changed(key: String, value: Variant)
signal settings_loaded
signal settings_saved

# === 配置 ===
const SETTINGS_PATH := "user://settings.cfg"
const SETTINGS_VERSION := "0.1.0"

# === 默认值(第一次运行时使用)===
const DEFAULTS := {
	# [audio]
	"audio.master_volume": 1.0,
	"audio.bgm_volume": 0.8,
	"audio.sfx_volume": 1.0,
	# [input]
	"input.mouse_sensitivity": 0.002,
}

## 内存中的设置(key 用 "section.key" 格式)
var _settings: Dictionary = {}

## 是否有未保存的改动
var _dirty: bool = false


func _ready() -> void:
	Engine.register_singleton("SettingsManager", self)
	_load_defaults()
	load_settings()  # 尝试从文件读,失败用默认值
	print("[SettingsManager] 已就绪,当前设置数: %d" % _settings.size())


# === 加载 / 保存 ===

## 加载默认值(私有,只在 _ready 中调)
func _load_defaults() -> void:
	for key in DEFAULTS:
		_settings[key] = DEFAULTS[key]


## 从 settings.cfg 读取
## 成功返回 true,失败(文件不存在或损坏)返回 false
func load_settings() -> bool:
	var cfg := ConfigFile.new()
	var err := cfg.load(SETTINGS_PATH)
	if err != OK:
		push_warning("[SettingsManager] settings.cfg 不存在或损坏,使用默认值")
		return false
	var count: int = 0
	for section in cfg.get_sections():
		if section == "meta":
			continue  # 元数据,跳过
		for key in cfg.get_section_keys(section):
			var full_key: String = "%s.%s" % [section, key]
			if DEFAULTS.has(full_key):
				_settings[full_key] = cfg.get_value(section, key, DEFAULTS[full_key])
				count += 1
			else:
				push_warning("[SettingsManager] 未知设置: %s(已忽略)" % full_key)
	print("[SettingsManager] 从文件加载 %d 个设置" % count)
	settings_loaded.emit()
	# 加载完成后立即应用(音量等)
	_apply_all_settings()
	return true


## 保存到 settings.cfg
func save_settings() -> bool:
	var cfg := ConfigFile.new()
	cfg.set_value("meta", "version", SETTINGS_VERSION)
	for full_key in _settings:
		var parts: PackedStringArray = full_key.split(".")
		if parts.size() != 2:
			push_warning("[SettingsManager] 跳过非法 key: %s" % full_key)
			continue
		cfg.set_value(parts[0], parts[1], _settings[full_key])
	var err := cfg.save(SETTINGS_PATH)
	if err != OK:
		push_error("[SettingsManager] 保存失败: %s" % error_string(err))
		return false
	_dirty = false
	print("[SettingsManager] 已保存到 %s" % SETTINGS_PATH)
	settings_saved.emit()
	return true


# === API:读取 / 修改设置 ===

## 读取设置(找不到返回 default)
func get_setting(key: String, default: Variant = null) -> Variant:
	if _settings.has(key):
		return _settings[key]
	return default


## 修改设置(立即生效 + 标记 dirty)
func set_setting(key: String, value: Variant) -> void:
	if _settings.get(key) == value:
		return  # 无变化
	_settings[key] = value
	_dirty = true
	setting_changed.emit(key, value)
	_apply_setting(key, value)


## 重置为默认值(不自动保存,需玩家点"恢复默认"按钮)
func reset_to_defaults() -> void:
	_load_defaults()
	_dirty = true
	_apply_all_settings()
	print("[SettingsManager] 已重置为默认值")


## 是否有未保存的改动
func is_dirty() -> bool:
	return _dirty


# === 内部:应用设置到对应 manager ===

## 加载完成后 / 重置后,把所有设置应用到对应 manager
func _apply_all_settings() -> void:
	for key in _settings:
		_apply_setting(key, _settings[key])


## 立即应用单个设置(调对应 manager 的 API)
func _apply_setting(key: String, value: Variant) -> void:
	match key:
		"audio.master_volume", "audio.bgm_volume", "audio.sfx_volume":
			if Engine.has_singleton("BGMManager"):
				BGMManager.set_volume_db(linear_to_db(_get_audio_total()))
		"input.mouse_sensitivity":
			# ⚠️ 已知边界:player_movement.gd.mouse_sensitivity 是 @export,
			# 只在 _ready() 读一次。运行时改 SettingsManager 后,player 不会自动应用。
			# MVP 行为:玩家保存设置 → 看到提示"重启生效"
			# 后续改进:player 暴露 set_mouse_sensitivity(new_value) API
			push_warning("[SettingsManager] input.mouse_sensitivity 需重启生效(known issue)")


## 计算 master * bgm 的总音量(0-1 linear)
func _get_audio_total() -> float:
	return float(_settings.get("audio.master_volume", 1.0)) * float(_settings.get("audio.bgm_volume", 0.8))