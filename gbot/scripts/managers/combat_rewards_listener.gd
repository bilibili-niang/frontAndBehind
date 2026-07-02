extends Node
## 战斗奖励监听器(autoload 单例)
## 职责:监听 CombatManager.combat_ended,自动入账
## 胜利:CurrencyManager.add(currency) + CharacterManager.gain_xp(current_id, xp)
## 失败:仅给 50% XP 安慰奖励,不给货币
## 注册为 autoload:CombatRewardsListener


func _ready() -> void:
	# 必须等 CombatManager 启动(autoload 顺序)
	if not Engine.has_singleton("CombatManager"):
		push_warning("[CombatRewardsListener] CombatManager 未注册,战斗奖励不会入账")
		return
	CombatManager.combat_ended.connect(_on_combat_ended)
	print("[CombatRewardsListener] 已就绪,监听 CombatManager.combat_ended")


# 战斗结束回调:胜利全奖;失败给 50% XP 安慰奖励,无货币
func _on_combat_ended(victory: bool, _final_score: int, currency: int, xp: int) -> void:
	# 失败分支:50% XP 安慰奖励,不给货币
	if not victory:
		if Engine.has_singleton("CharacterManager") and xp > 0:
			var comfort_xp: int = int(xp * 0.5)
			var char_id: String = CharacterManager.get_current_id()
			if char_id != "":
				CharacterManager.gain_xp(char_id, comfort_xp)
				print("[CombatRewardsListener] 战斗失败,安慰奖励 %s +%d XP (50%%)" % [char_id, comfort_xp])
			else:
				push_warning("[CombatRewardsListener] 当前角色为空,无法加安慰 XP")
		return

	# 入账货币
	if Engine.has_singleton("CurrencyManager") and currency > 0:
		CurrencyManager.add(currency)
		print("[CombatRewardsListener] +%d 分 (¥%.2f)" % [currency, float(currency) / 100.0])

	# 当前出战角色获得经验
	if Engine.has_singleton("CharacterManager") and xp > 0:
		var char_id: String = CharacterManager.get_current_id()
		if char_id != "":
			CharacterManager.gain_xp(char_id, xp)
			print("[CombatRewardsListener] %s +%d XP" % [char_id, xp])
		else:
			push_warning("[CombatRewardsListener] 当前角色为空,无法加 XP")
