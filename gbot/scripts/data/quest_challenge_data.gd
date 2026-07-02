extends Node
## 挑战任务数据(4 个,目标 14,后续 TODO 补)
## 由 quest_database.gd 引用
## 玩法定义:v0.3.2 §3.2

const CHALLENGE_QUESTS := {
	"verona_no_hit": {
		"id": "verona_no_hit",
		"title": "无伤通关:紫晶街巷",
		"description": "在紫晶王国街巷战斗中全程无伤,获得 S 评价。",
		"country": "verona_kingdom",
		"type": "challenge",
		"objectives": [
			{"type": "defeat", "target_id": "street_thug", "count": 5},
		],
		"rewards": {
			"currency": 200000,
			"xp": 500,
			"items": ["purple_crown"],
		},
		"prerequisites": [],
	},
	"asahi_quick": {
		"id": "asahi_quick",
		"title": "速通:朝雾试炼",
		"description": "30 秒内击败朝雾试炼 3 名敌人。",
		"country": "asahi_kingdom",
		"type": "challenge",
		"objectives": [
			{"type": "defeat", "target_id": "ronin_apprentice", "count": 3},
		],
		"rewards": {
			"currency": 300000,
			"xp": 600,
			"items": ["katana_replica"],
		},
		"prerequisites": [],
	},
	"frostfire_survive": {
		"id": "frostfire_survive",
		"title": "极寒生存",
		"description": "在冰火共和国冰原连续击败 5 个敌人不掉血。",
		"country": "frostfire_republic",
		"type": "challenge",
		"objectives": [
			{"type": "defeat", "target_id": "frost_warrior", "count": 5},
		],
		"rewards": {
			"currency": 400000,
			"xp": 800,
			"items": ["frost_amulet"],
		},
		"prerequisites": [],
	},
	"redsand_duel": {
		"id": "redsand_duel",
		"title": "沙漠决斗",
		"description": "在红沙王国与沙漠剑客 1v1 决斗并获胜。",
		"country": "redsand_kingdom",
		"type": "challenge",
		"objectives": [
			{"type": "defeat", "target_id": "desert_blade", "count": 1},
		],
		"rewards": {
			"currency": 500000,
			"xp": 1000,
			"items": ["desert_blade_replica"],
		},
		"prerequisites": [],
	},
}
