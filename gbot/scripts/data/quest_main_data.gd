extends Node
## 主线任务数据(7 个,每国 1 个,链式接取)
## 由 quest_database.gd 引用
## 玩法定义:v0.3.2 §3.2

const MAIN_QUESTS := {
	"home_start": {
		"id": "home_start",
		"title": "第一站",
		"description": "离开故乡中土,前往紫晶王国开始环球旅行。",
		"country": "midrealm",
		"type": "main",
		"objectives": [
			{"type": "visit", "target_id": "verona_kingdom", "count": 1},
		],
		"rewards": {
			"currency": 100000,  # ¥1000
			"xp": 50,
			"items": ["cathedral_postcard"],
		},
		"prerequisites": [],
	},
	"verona_painter": {
		"id": "verona_painter",
		"title": "画家的请求",
		"description": "老画家 Verron 请你帮他找回三幅失散画作。",
		"country": "verona_kingdom",
		"type": "main",
		"objectives": [
			{"type": "collect", "target_id": "lost_painting_1", "count": 1},
			{"type": "collect", "target_id": "lost_painting_2", "count": 1},
			{"type": "collect", "target_id": "lost_painting_3", "count": 1},
		],
		"rewards": {
			"currency": 300000,
			"xp": 200,
			"items": ["eiffel_model", "beret"],
		},
		"prerequisites": ["home_start"],
	},
	"asahi_ronin": {
		"id": "asahi_ronin",
		"title": "朝雾的浪人",
		"description": "朝雾王国一位流浪武士请你帮他完成三场试炼。",
		"country": "asahi_kingdom",
		"type": "main",
		"objectives": [
			{"type": "defeat", "target_id": "street_thug", "count": 3},
			{"type": "defeat", "target_id": "ronin_apprentice", "count": 1},
		],
		"rewards": {
			"currency": 500000,
			"xp": 400,
			"items": ["wooden_kanji", "cherry_blossom_fan"],
		},
		"prerequisites": ["verona_painter"],
	},
	"atkar_horse": {
		"id": "atkar_horse",
		"title": "草原的骏马",
		"description": "在阿特卡尔大草原,帮牧民找回走失的三匹名马。",
		"country": "atkar_federation",
		"type": "main",
		"objectives": [
			{"type": "collect", "target_id": "wild_horse_1", "count": 1},
			{"type": "collect", "target_id": "wild_horse_2", "count": 1},
			{"type": "collect", "target_id": "wild_horse_3", "count": 1},
		],
		"rewards": {
			"currency": 400000,
			"xp": 300,
			"items": ["leather_belt", "horse_flute"],
		},
		"prerequisites": ["asahi_ronin"],
	},
	"frostfire_keeper": {
		"id": "frostfire_keeper",
		"title": "霜火的守望者",
		"description": "冰火共和国边境守望者请你巡视三座灯塔。",
		"country": "frostfire_republic",
		"type": "main",
		"objectives": [
			{"type": "visit", "target_id": "lighthouse_north", "count": 1},
			{"type": "visit", "target_id": "lighthouse_east", "count": 1},
			{"type": "visit", "target_id": "lighthouse_west", "count": 1},
		],
		"rewards": {
			"currency": 600000,
			"xp": 500,
			"items": ["ice_crystal", "frostfire_pin"],
		},
		"prerequisites": ["atkar_horse"],
	},
	"marigold_festival": {
		"id": "marigold_festival",
		"title": "万寿菊的庆典",
		"description": "参加金盏共和国的丰收节,完成三轮节日任务。",
		"country": "marigold_republic",
		"type": "main",
		"objectives": [
			{"type": "talk", "target_id": "festival_host", "count": 1},
			{"type": "collect", "target_id": "marigold_flower", "count": 5},
		],
		"rewards": {
			"currency": 700000,
			"xp": 600,
			"items": ["spice_set", "woven_blanket"],
		},
		"prerequisites": ["frostfire_keeper"],
	},
	"redsand_king": {
		"id": "redsand_king",
		"title": "红沙的王者",
		"description": "在红沙王国挑战沙漠王者,带回传说中的王者之证。",
		"country": "redsand_kingdom",
		"type": "main",
		"objectives": [
			{"type": "defeat", "target_id": "desert_lord", "count": 1},
			{"type": "collect", "target_id": "king_proof", "count": 1},
		],
		"rewards": {
			"currency": 1000000,
			"xp": 1000,
			"items": ["desert_compass", "red_scarf"],
		},
		"prerequisites": ["marigold_festival"],
	},
}
