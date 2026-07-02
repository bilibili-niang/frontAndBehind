extends Node
## 支线任务数据(8 个,目标 35,后续 TODO 补)
## 由 quest_database.gd 引用
## 玩法定义:v0.3.2 §3.2

const SIDE_QUESTS := {
	"verona_collect_souvenirs": {
		"id": "verona_collect_souvenirs",
		"title": "紫晶纪念品收集",
		"description": "在紫晶王国买到 3 个本地纪念品。",
		"country": "verona_kingdom",
		"type": "side",
		"objectives": [
			{"type": "collect", "target_id": "eiffel_model", "count": 1},
			{"type": "collect", "target_id": "beret", "count": 1},
			{"type": "collect", "target_id": "perfume_small", "count": 1},
		],
		"rewards": {
			"currency": 50000,
			"xp": 80,
			"items": [],
		},
		"prerequisites": [],
	},
	"verona_photograph": {
		"id": "verona_photograph",
		"title": "紫色黄昏",
		"description": "在紫晶大教堂前拍一张照片。",
		"country": "verona_kingdom",
		"type": "side",
		"objectives": [
			{"type": "collect", "target_id": "photo_cathedral", "count": 1},
		],
		"rewards": {
			"currency": 30000,
			"xp": 40,
			"items": [],
		},
		"prerequisites": [],
	},
	"asahi_tea": {
		"id": "asahi_tea",
		"title": "朝雾茶道",
		"description": "向茶道大师学习茶道,获得一套茶具。",
		"country": "asahi_kingdom",
		"type": "side",
		"objectives": [
			{"type": "talk", "target_id": "tea_master", "count": 1},
		],
		"rewards": {
			"currency": 80000,
			"xp": 120,
			"items": ["tea_set_mini"],
		},
		"prerequisites": [],
	},
	"atkar_horse_race": {
		"id": "atkar_horse_race",
		"title": "草原赛马",
		"description": "参加阿特卡尔年度赛马大会,获得前 3 名。",
		"country": "atkar_federation",
		"type": "side",
		"objectives": [
			{"type": "talk", "target_id": "race_official", "count": 1},
		],
		"rewards": {
			"currency": 150000,
			"xp": 200,
			"items": ["horse_medal"],
		},
		"prerequisites": [],
	},
	"frostfire_fish": {
		"id": "frostfire_fish",
		"title": "冰海捕鱼",
		"description": "在冰火共和国近海捕到 3 条银鳕鱼。",
		"country": "frostfire_republic",
		"type": "side",
		"objectives": [
			{"type": "collect", "target_id": "silver_cod", "count": 3},
		],
		"rewards": {
			"currency": 60000,
			"xp": 100,
			"items": ["smoked_fish"],
		},
		"prerequisites": [],
	},
	"marigold_dance": {
		"id": "marigold_dance",
		"title": "金盏舞会",
		"description": "和当地姑娘学一段金盏舞。",
		"country": "marigold_republic",
		"type": "side",
		"objectives": [
			{"type": "talk", "target_id": "dance_teacher", "count": 1},
		],
		"rewards": {
			"currency": 50000,
			"xp": 80,
			"items": ["dance_bell"],
		},
		"prerequisites": [],
	},
	"redsand_oasis": {
		"id": "redsand_oasis",
		"title": "沙漠绿洲",
		"description": "在红沙沙漠中找到传说中的 3 处绿洲。",
		"country": "redsand_kingdom",
		"type": "side",
		"objectives": [
			{"type": "visit", "target_id": "oasis_north", "count": 1},
			{"type": "visit", "target_id": "oasis_central", "count": 1},
			{"type": "visit", "target_id": "oasis_south", "count": 1},
		],
		"rewards": {
			"currency": 120000,
			"xp": 200,
			"items": ["oasis_pearl"],
		},
		"prerequisites": [],
	},
	"home_return": {
		"id": "home_return",
		"title": "回乡的路",
		"description": "带着 5 件国外纪念品回到故乡。",
		"country": "midrealm",
		"type": "side",
		"objectives": [
			{"type": "collect", "target_id": "souvenir_any", "count": 5},
		],
		"rewards": {
			"currency": 200000,
			"xp": 300,
			"items": ["home_photo"],
		},
		"prerequisites": [],
	},
}
