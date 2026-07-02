extends Node
## 物品静态数据库
## 集中存放 4 类物品的配置数据
## 每个国家先放 3-4 个示例,后续可扩展
## 数量目标:纪念品 56 / 照片 28 / 食物 28 / 日记 49

## 分类名常量
const CATEGORY_SOUVENIR := "souvenir"
const CATEGORY_PHOTO := "photo"
const CATEGORY_FOOD := "food"
const CATEGORY_DIARY := "diary"

## 国家 id 常量
const COUNTRY_HOME := "midrealm"
const COUNTRY_VERONA := "verona_kingdom"
const COUNTRY_ASAHI := "asahi_kingdom"
const COUNTRY_ATKAR := "atkar_federation"
const COUNTRY_FROSTFIRE := "frostfire_republic"
const COUNTRY_MARIGOLD := "marigold_republic"
const COUNTRY_REDSAND := "redsand_kingdom"

## 7 国清单(供 UI 遍历)
const ALL_COUNTRIES: Array[String] = [
	COUNTRY_HOME,
	COUNTRY_VERONA,
	COUNTRY_ASAHI,
	COUNTRY_ATKAR,
	COUNTRY_FROSTFIRE,
	COUNTRY_MARIGOLD,
	COUNTRY_REDSAND,
]

## 纪念品数据库
## key = item id, value = Dictionary 字段:id / name / description / country / color / price
const SOUVENIRS := {
	# ===== 维罗纳王国(原型:欧风)=====
	"eiffel_model": {
		"id": "eiffel_model",
		"name": "紫晶塔模型",
		"description": "维罗纳王国紫晶塔的微缩金属模型,工艺精细",
		"country": COUNTRY_VERONA,
		"color": Color(0.55, 0.4, 0.75),
		"price": 280.0,
	},
	"beret": {
		"id": "beret",
		"name": "维罗纳贝雷帽",
		"description": "紫色羊毛贝雷帽,当地画家都爱戴",
		"country": COUNTRY_VERONA,
		"color": Color(0.6, 0.3, 0.7),
		"price": 120.0,
	},
	"perfume_small": {
		"id": "perfume_small",
		"name": "薰衣草香水",
		"description": "维罗纳薰衣草谷特产,留香一整天",
		"country": COUNTRY_VERONA,
		"color": Color(0.7, 0.6, 0.9),
		"price": 350.0,
	},
	"cathedral_postcard": {
		"id": "cathedral_postcard",
		"name": "紫晶大教堂明信片",
		"description": "夕阳下的大教堂,明信片画家亲笔签名",
		"country": COUNTRY_VERONA,
		"color": Color(0.8, 0.5, 0.4),
		"price": 25.0,
	},
	# ===== 朝雾王国(原型:东方岛国)=====
	"wooden_kanji": {
		"id": "wooden_kanji",
		"name": "朝雾木牌",
		"description": "鸟居上悬挂的木牌,刻有祝福语",
		"country": COUNTRY_ASAHI,
		"color": Color(0.7, 0.1, 0.1),
		"price": 80.0,
	},
	"cherry_blossom_fan": {
		"id": "cherry_blossom_fan",
		"name": "樱花折扇",
		"description": "千樱道老匠人手工绘制",
		"country": COUNTRY_ASAHI,
		"color": Color(0.95, 0.75, 0.85),
		"price": 150.0,
	},
	"onsen_towel": {
		"id": "onsen_towel",
		"name": "雾温泉毛巾",
		"description": "朝雾温泉专用,触感极柔软",
		"country": COUNTRY_ASAHI,
		"color": Color(0.9, 0.9, 1.0),
		"price": 60.0,
	},
	# ===== 阿特卡里联邦(原型:沙漠古文明)=====
	"scarab_amulet": {
		"id": "scarab_amulet",
		"name": "圣甲虫护符",
		"description": "阿特卡里神庙出土的复制品,据说带来好运",
		"country": COUNTRY_ATKAR,
		"color": Color(0.85, 0.7, 0.2),
		"price": 220.0,
	},
	"pyramid_paperweight": {
		"id": "pyramid_paperweight",
		"name": "黄沙金字塔镇纸",
		"description": "用黄沙大金字塔的沙子压制而成",
		"country": COUNTRY_ATKAR,
		"color": Color(0.9, 0.8, 0.4),
		"price": 180.0,
	},
	"spice_pouch": {
		"id": "spice_pouch",
		"name": "香料小袋",
		"description": "长河边的香料,气味浓烈",
		"country": COUNTRY_ATKAR,
		"color": Color(0.7, 0.5, 0.2),
		"price": 90.0,
	},
	# ===== 霜火共和国(原型:极地北欧)=====
	"rune_stone": {
		"id": "rune_stone",
		"name": "霜火符文石",
		"description": "刻有北欧符文的河石,冰凉",
		"country": COUNTRY_FROSTFIRE,
		"color": Color(0.4, 0.6, 0.85),
		"price": 200.0,
	},
	"wolf_tooth_necklace": {
		"id": "wolf_tooth_necklace",
		"name": "巨狼牙项链",
		"description": "猎人 Frost 赠送的项链,勇气象征",
		"country": COUNTRY_FROSTFIRE,
		"color": Color(0.8, 0.8, 0.85),
		"price": 320.0,
	},
	"aurora_photo_frame": {
		"id": "aurora_photo_frame",
		"name": "极光相框",
		"description": "极光观测台纪念品,内含极光图样",
		"country": COUNTRY_FROSTFIRE,
		"color": Color(0.3, 0.8, 0.7),
		"price": 260.0,
	},
	# ===== 万寿菊共和国(原型:中美洲彩色)=====
	"calavera_magnet": {
		"id": "calavera_magnet",
		"name": "彩色骷髅磁贴",
		"description": "菊花祭标志性彩绘,冰箱磁贴",
		"country": COUNTRY_MARIGOLD,
		"color": Color(0.95, 0.6, 0.2),
		"price": 35.0,
	},
	"marigold_bracelet": {
		"id": "marigold_bracelet",
		"name": "万寿菊手环",
		"description": "祭司 Reiros 编织,据说能驱邪",
		"country": COUNTRY_MARIGOLD,
		"color": Color(0.95, 0.75, 0.2),
		"price": 140.0,
	},
	"ancient_pottery": {
		"id": "ancient_pottery",
		"name": "古遗迹陶罐",
		"description": "万寿菊古遗迹中的彩绘陶罐复制品",
		"country": COUNTRY_MARIGOLD,
		"color": Color(0.8, 0.4, 0.3),
		"price": 380.0,
	},
	# ===== 红沙王国(原型:北非市集)=====
	"red_sand_bottle": {
		"id": "red_sand_bottle",
		"name": "红沙瓶",
		"description": "天青城艺人装的红沙,纹理独特",
		"country": COUNTRY_REDSAND,
		"color": Color(0.85, 0.3, 0.2),
		"price": 110.0,
	},
	"hassan_tea_set": {
		"id": "hassan_tea_set",
		"name": "哈桑茶具",
		"description": "红沙市集手工茶具,带薄荷纹饰",
		"country": COUNTRY_REDSAND,
		"color": Color(0.6, 0.4, 0.3),
		"price": 290.0,
	},
	"desert_scarf": {
		"id": "desert_scarf",
		"name": "红沙头巾",
		"description": "防风沙的红沙头巾,色彩鲜艳",
		"country": COUNTRY_REDSAND,
		"color": Color(0.9, 0.3, 0.25),
		"price": 70.0,
	},
	# ===== 中庭世界(故乡)=====
	"home_base_key": {
		"id": "home_base_key",
		"name": "小屋钥匙",
		"description": "中庭世界小家的钥匙,起点象征",
		"country": COUNTRY_HOME,
		"color": Color(0.7, 0.6, 0.3),
		"price": 0.0,
	},
	"passport_stamp": {
		"id": "passport_stamp",
		"name": "护照首页印章",
		"description": "出发前盖的第一个章",
		"country": COUNTRY_HOME,
		"color": Color(0.4, 0.5, 0.7),
		"price": 0.0,
	},
	"caixukun_basketball": {
		"id": "caixukun_basketball",
		"name": "金篮球",
		"description": "菜虚鲲声称这是他最珍贵的金篮球",
		"country": COUNTRY_REDSAND,
		"color": Color(1.0, 0.85, 0.3),
		"price": 350.0,
	},
}

## 照片数据库(scene_id 用于触发拍照验证)
const PHOTOS := {
	"verona_crystal_tower": {
		"id": "verona_crystal_tower",
		"name": "紫晶塔",
		"description": "夕阳下紫晶塔的剪影,浪漫至极",
		"country": COUNTRY_VERONA,
		"color": Color(0.55, 0.4, 0.75),
		"scene_id": "verona_crystal_tower",
		"photo_color": Color(0.7, 0.5, 0.3),
	},
	"verona_lavender_valley": {
		"id": "verona_lavender_valley",
		"name": "薰衣草谷",
		"description": "整片薰衣草田在微风中摇曳",
		"country": COUNTRY_VERONA,
		"color": Color(0.7, 0.6, 0.9),
		"scene_id": "verona_lavender_valley",
		"photo_color": Color(0.75, 0.65, 0.85),
	},
	"verona_cathedral": {
		"id": "verona_cathedral",
		"name": "紫晶大教堂",
		"description": "哥特式教堂顶部,繁复雕刻清晰可见",
		"country": COUNTRY_VERONA,
		"color": Color(0.8, 0.5, 0.4),
		"scene_id": "verona_cathedral",
		"photo_color": Color(0.85, 0.55, 0.4),
	},
	"asahi_cherry_path": {
		"id": "asahi_cherry_path",
		"name": "千樱道",
		"description": "漫天樱花雨,地面铺成粉色地毯",
		"country": COUNTRY_ASAHI,
		"color": Color(0.95, 0.75, 0.85),
		"scene_id": "asahi_cherry_path",
		"photo_color": Color(0.95, 0.8, 0.85),
	},
	"asahi_torii_forest": {
		"id": "asahi_torii_forest",
		"name": "朝雾鸟居林",
		"description": "层层叠叠的红色鸟居,雾气缭绕",
		"country": COUNTRY_ASAHI,
		"color": Color(0.7, 0.1, 0.1),
		"scene_id": "asahi_torii_forest",
		"photo_color": Color(0.8, 0.4, 0.4),
	},
	"atkar_pyramid": {
		"id": "atkar_pyramid",
		"name": "黄沙大金字塔",
		"description": "胡夫级别的金字塔在沙漠中矗立",
		"country": COUNTRY_ATKAR,
		"color": Color(0.9, 0.8, 0.4),
		"scene_id": "atkar_pyramid",
		"photo_color": Color(0.85, 0.75, 0.5),
	},
	"frostfire_aurora": {
		"id": "frostfire_aurora",
		"name": "极光观测台",
		"description": "绿色极光在夜空中舞动",
		"country": COUNTRY_FROSTFIRE,
		"color": Color(0.3, 0.8, 0.7),
		"scene_id": "frostfire_aurora_observatory",
		"photo_color": Color(0.4, 0.85, 0.7),
	},
	"marigold_pyramid": {
		"id": "marigold_pyramid",
		"name": "菊石金字塔",
		"description": "橙色菊花铺满石阶,古遗迹神秘",
		"country": COUNTRY_MARIGOLD,
		"color": Color(0.95, 0.6, 0.2),
		"scene_id": "marigold_pyramid",
		"photo_color": Color(0.95, 0.7, 0.3),
	},
	"redsand_market": {
		"id": "redsand_market",
		"name": "红沙市集",
		"description": "热闹的市集,商品琳琅满目",
		"country": COUNTRY_REDSAND,
		"color": Color(0.85, 0.3, 0.2),
		"scene_id": "redsand_market",
		"photo_color": Color(0.9, 0.4, 0.3),
	},
	"home_base_hut": {
		"id": "home_base_hut",
		"name": "出发前的小屋",
		"description": "故乡的小屋,旅途的起点",
		"country": COUNTRY_HOME,
		"color": Color(0.7, 0.6, 0.3),
		"scene_id": "home_base_hut",
		"photo_color": Color(0.75, 0.65, 0.4),
	},
}

## 食物数据库
const FOODS := {
	"croissant": {
		"id": "croissant",
		"name": "可颂面包",
		"description": "维罗纳王国的经典早餐,酥脆金黄",
		"country": COUNTRY_VERONA,
		"color": Color(0.95, 0.78, 0.4),
		"price": 8.0,
		"hunger_restore": 20,
		"mood_restore": 5,
	},
	"cheese_plate": {
		"id": "cheese_plate",
		"name": "奶酪拼盘",
		"description": "维罗纳本地手工奶酪,配葡萄酒绝佳",
		"country": COUNTRY_VERONA,
		"color": Color(0.95, 0.9, 0.7),
		"price": 45.0,
		"hunger_restore": 30,
		"mood_restore": 10,
	},
	"macaron": {
		"id": "macaron",
		"name": "马卡龙",
		"description": "维罗纳糕点师手工,五颜六色",
		"country": COUNTRY_VERONA,
		"color": Color(0.9, 0.7, 0.85),
		"price": 15.0,
		"hunger_restore": 15,
		"mood_restore": 12,
	},
	"sushi_set": {
		"id": "sushi_set",
		"name": "寿司套餐",
		"description": "朝雾王国新鲜海鱼寿司",
		"country": COUNTRY_ASAHI,
		"color": Color(0.95, 0.85, 0.7),
		"price": 30.0,
		"hunger_restore": 35,
		"mood_restore": 8,
	},
	"ramen": {
		"id": "ramen",
		"name": "拉面",
		"description": "朝雾经典豚骨拉面,汤浓面滑",
		"country": COUNTRY_ASAHI,
		"color": Color(0.85, 0.6, 0.3),
		"price": 45.0,
		"hunger_restore": 50,
		"mood_restore": 10,
	},
	"tempura": {
		"id": "tempura",
		"name": "天妇罗",
		"description": "朝雾天妇罗,炸衣轻薄",
		"country": COUNTRY_ASAHI,
		"color": Color(0.95, 0.85, 0.4),
		"price": 60.0,
		"hunger_restore": 40,
		"mood_restore": 12,
	},
	"koshari": {
		"id": "koshari",
		"name": "Koshari",
		"description": "阿特卡里街头米食,便宜顶饱",
		"country": COUNTRY_ATKAR,
		"color": Color(0.8, 0.6, 0.3),
		"price": 25.0,
		"hunger_restore": 45,
		"mood_restore": 5,
	},
	"kebab": {
		"id": "kebab",
		"name": "阿特卡里烤肉",
		"description": "长河边的炭烤羊肉串",
		"country": COUNTRY_ATKAR,
		"color": Color(0.7, 0.3, 0.2),
		"price": 35.0,
		"hunger_restore": 40,
		"mood_restore": 8,
	},
	"fermented_fish": {
		"id": "fermented_fish",
		"name": "霜火发酵鱼",
		"description": "极地特色发酵鱼,气味独特",
		"country": COUNTRY_FROSTFIRE,
		"color": Color(0.7, 0.7, 0.6),
		"price": 80.0,
		"hunger_restore": 50,
		"mood_restore": 5,
	},
	"lamb_hotdog": {
		"id": "lamb_hotdog",
		"name": "霜火羊肉热狗",
		"description": "极地牧场羊肉做馅的热狗",
		"country": COUNTRY_FROSTFIRE,
		"color": Color(0.8, 0.5, 0.4),
		"price": 45.0,
		"hunger_restore": 40,
		"mood_restore": 10,
	},
	"tacos": {
		"id": "tacos",
		"name": "Tacos",
		"description": "万寿菊经典玉米饼卷",
		"country": COUNTRY_MARIGOLD,
		"color": Color(0.9, 0.7, 0.3),
		"price": 15.0,
		"hunger_restore": 30,
		"mood_restore": 8,
	},
	"churros": {
		"id": "churros",
		"name": "Churros",
		"description": "万寿菊油条配巧克力酱",
		"country": COUNTRY_MARIGOLD,
		"color": Color(0.85, 0.6, 0.3),
		"price": 10.0,
		"hunger_restore": 20,
		"mood_restore": 15,
	},
	"tagine": {
		"id": "tagine",
		"name": "塔吉锅",
		"description": "红沙慢炖羊肉塔吉锅",
		"country": COUNTRY_REDSAND,
		"color": Color(0.75, 0.4, 0.3),
		"price": 50.0,
		"hunger_restore": 55,
		"mood_restore": 12,
	},
	"mint_tea": {
		"id": "mint_tea",
		"name": "红沙薄荷茶",
		"description": "红沙市集招牌薄荷茶,解腻",
		"country": COUNTRY_REDSAND,
		"color": Color(0.5, 0.75, 0.5),
		"price": 15.0,
		"hunger_restore": 5,
		"mood_restore": 20,
	},
	"home_stew": {
		"id": "home_stew",
		"name": "中庭家常炖菜",
		"description": "中庭世界普通家常菜,温暖",
		"country": COUNTRY_HOME,
		"color": Color(0.7, 0.55, 0.3),
		"price": 12.0,
		"hunger_restore": 35,
		"mood_restore": 8,
	},
}

## 日记数据库(content 2-4 句)
const DIARY_ENTRIES := {
	"verona_arrival": {
		"id": "verona_arrival",
		"name": "初到维罗纳",
		"description": "抵达维罗纳的第一天",
		"country": COUNTRY_VERONA,
		"color": Color(0.55, 0.4, 0.75),
		"content": "我终于到了维罗纳。空气里有面包的香味,长河在夕阳下泛着金光。街角的老人用本地话跟我打招呼,我虽然听不懂,但他的笑容让我觉得很温暖。",
		"trigger_type": "location",
	},
	"verona_lavender": {
		"id": "verona_lavender",
		"name": "薰衣草谷的下午",
		"description": "在薰衣草谷度过的下午",
		"country": COUNTRY_VERONA,
		"color": Color(0.7, 0.6, 0.9),
		"content": "整片薰衣草田在微风中摇曳,空气中充满香气。维罗纳的画家 Virel 在这里写生,她递给我一支画笔,我却只敢画了三个圈。她说没关系,旅行不是比赛。",
		"trigger_type": "npc",
	},
	"verona_cathedral_night": {
		"id": "verona_cathedral_night",
		"name": "大教堂之夜",
		"description": "夜晚的紫晶大教堂",
		"country": COUNTRY_VERONA,
		"color": Color(0.8, 0.5, 0.4),
		"content": "夜晚的紫晶大教堂在灯光下像一座宝石山。唱诗班的声音从内部传出,我坐在台阶上听了很久。维罗纳的夜,安静得让人想写诗。",
		"trigger_type": "quest",
	},
	"asahi_arrival": {
		"id": "asahi_arrival",
		"name": "朝雾第一印象",
		"description": "抵达朝雾王国的感受",
		"country": COUNTRY_ASAHI,
		"color": Color(0.7, 0.1, 0.1),
		"content": "朝雾王国雾气很重,空气潮湿但清新。鸟居红色在雾里显得特别鲜艳。明石老板娘在温泉旅馆门口等我,她笑着递来一杯热茶。",
		"trigger_type": "location",
	},
	"asahi_onsen": {
		"id": "asahi_onsen",
		"name": "雾温泉一晚",
		"description": "第一次泡温泉的体验",
		"country": COUNTRY_ASAHI,
		"color": Color(0.95, 0.75, 0.85),
		"content": "我第一次泡温泉,水温刚好,雾气从水面升起。抬头看见星星,远处樱花在夜风中飘落。这一刻,什么都不用想。",
		"trigger_type": "location",
	},
	"atkar_pyramid_dawn": {
		"id": "atkar_pyramid_dawn",
		"name": "金字塔的清晨",
		"description": "日出时分的金字塔",
		"country": COUNTRY_ATKAR,
		"color": Color(0.9, 0.8, 0.4),
		"content": "日出时分,黄沙大金字塔披上一层金光。导游 Atkar 指着远方说,古代人是怎么把石头垒上去的,至今仍是谜。我站在沙丘上,突然觉得世界很大。",
		"trigger_type": "location",
	},
	"atkar_temple_puzzle": {
		"id": "atkar_temple_puzzle",
		"name": "神庙谜题",
		"description": "解开神庙密室机关",
		"country": COUNTRY_ATKAR,
		"color": Color(0.85, 0.7, 0.2),
		"content": "阿特卡里神庙的机关需要按特定顺序敲击石板。我错了三次,第四次终于对了。通道缓缓打开,里面是一间金碧辉煌的圣甲虫厅。",
		"trigger_type": "quest",
	},
	"frostfire_aurora": {
		"id": "frostfire_aurora",
		"name": "第一次见极光",
		"description": "极光观测台的夜晚",
		"country": COUNTRY_FROSTFIRE,
		"color": Color(0.3, 0.8, 0.7),
		"content": "极光观测台的夜晚,我抬头看见绿色和紫色的光在天空舞动。Frost 站在旁边说,许个愿吧。我闭上眼睛,许了一个小小的愿望。",
		"trigger_type": "location",
	},
	"frostfire_wolf_hunt": {
		"id": "frostfire_wolf_hunt",
		"name": "巨狼踪迹",
		"description": "跟随猎人追踪巨狼",
		"country": COUNTRY_FROSTFIRE,
		"color": Color(0.4, 0.6, 0.85),
		"content": "我和 Frost 一起追踪巨狼的踪迹,雪地里的爪印很深。他说,真正的猎人不伤害生命,只是观察。我们最终没找到巨狼,但看到了更美的雪原。",
		"trigger_type": "quest",
	},
	"marigold_festival": {
		"id": "marigold_festival",
		"name": "菊花祭之夜",
		"description": "万寿菊菊花祭的夜晚",
		"country": COUNTRY_MARIGOLD,
		"color": Color(0.95, 0.6, 0.2),
		"content": "万寿菊圣城的夜晚,到处都是橙色菊花和彩色骷髅。Reiros 祭司告诉我,菊花祭不是悲伤的节日,而是庆祝生命的节日。",
		"trigger_type": "quest",
	},
	"redsand_market": {
		"id": "redsand_market",
		"name": "红沙市集",
		"description": "天青城的市集见闻",
		"country": COUNTRY_REDSAND,
		"color": Color(0.85, 0.3, 0.2),
		"content": "天青城的市集,商人 Hassan 叫卖声震天。我尝了塔吉锅和薄荷茶,他笑着说:这是我妈妈教的配方。市集的喧嚣,让人感到活着。",
		"trigger_type": "npc",
	},
	"home_departure": {
		"id": "home_departure",
		"name": "出发那天",
		"description": "从中庭世界出发的那一刻",
		"country": COUNTRY_HOME,
		"color": Color(0.7, 0.6, 0.3),
		"content": "我锁好小屋的门,把钥匙挂在脖子上。妈妈的红烧肉还剩一半,留到回来再吃。世界很大,但家永远在身后。",
		"trigger_type": "location",
	},
	"global_traveler": {
		"id": "global_traveler",
		"name": "我只想削削苹果",
		"description": "东北刀哥的金句",
		"country": COUNTRY_REDSAND,
		"color": Color(0.9, 0.3, 0.25),
		"content": "东北刀哥说,他的刀本来只想削苹果。年轻人摇摇头说,我不信。他笑得更开心了:那就对了,我在等你这句话。",
		"trigger_type": "npc",
	},
}


## 按 id 查找任意物品(返回 Dictionary 或 null)
func get_item(item_id: String) -> Variant:
	if SOUVENIRS.has(item_id):
		return SOUVENIRS[item_id]
	if PHOTOS.has(item_id):
		return PHOTOS[item_id]
	if FOODS.has(item_id):
		return FOODS[item_id]
	if DIARY_ENTRIES.has(item_id):
		return DIARY_ENTRIES[item_id]
	push_warning("[ItemDatabases] 未找到物品: %s" % item_id)
	return null


## 获取某分类所有物品数组
func get_items_by_type(type_name: String) -> Array:
	match type_name:
		CATEGORY_SOUVENIR:
			return SOUVENIRS.values()
		CATEGORY_PHOTO:
			return PHOTOS.values()
		CATEGORY_FOOD:
			return FOODS.values()
		CATEGORY_DIARY:
			return DIARY_ENTRIES.values()
		_:
			push_warning("[ItemDatabases] 未知分类: %s" % type_name)
			return []


## 获取某国家某分类的所有物品
func get_items_by_country(country_id: String, type_name: String = "") -> Array:
	var result: Array = []
	for item in get_items_by_type(type_name) if type_name != "" else (SOUVENIRS.values() + PHOTOS.values() + FOODS.values() + DIARY_ENTRIES.values()):
		if item.get("country", "") == country_id:
			result.append(item)
	return result


## 获取某国家某分类的物品数组(更精确)
func get_country_items(country_id: String, type_name: String) -> Array:
	var result: Array = []
	for item in get_items_by_type(type_name):
		if item.get("country", "") == country_id:
			result.append(item)
	return result


## 获取分类名(根据 item id 自动判断)
func get_category_by_id(item_id: String) -> String:
	if SOUVENIRS.has(item_id):
		return CATEGORY_SOUVENIR
	if PHOTOS.has(item_id):
		return CATEGORY_PHOTO
	if FOODS.has(item_id):
		return CATEGORY_FOOD
	if DIARY_ENTRIES.has(item_id):
		return CATEGORY_DIARY
	return ""


## 统计某分类的物品总数
func count_by_type(type_name: String) -> int:
	return get_items_by_type(type_name).size()


## 统计某国家的物品数(可选分类)
func count_by_country(country_id: String, type_name: String = "") -> int:
	if type_name == "":
		return get_items_by_country(country_id).size()
	return get_country_items(country_id, type_name).size()
