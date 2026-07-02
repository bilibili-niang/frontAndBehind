extends RefCounted
## 静态价格数据库(人民币联动,内部单位:分)
## 所有价格按玩法定义 §十一 货币系统 填充
## API: get_food_price / get_souvenir_price / get_equipment_price / get_transport_price / get_accommodation_price / get_home_upgrade_cost

class_name PriceDatabase

# 人民币:内部统一以"分"为单位,避免浮点精度问题
# 1 元 = 100 分;¥8.00 = 800 分

# === 食物价格(按国家分类) ===
const FOOD_PRICES := {
	"croissant": 800,        # 可颂(维罗纳)
	"cheese": 4500,          # 奶酪
	"macaron": 1500,         # 马卡龙
	"wine": 12000,           # 葡萄酒
	"sushi_set": 3000,       # 寿司(朝雾)
	"ramen": 4500,           # 拉面
	"tempura": 6000,         # 天妇罗
	"wagashi": 2000,         # 和果子
	"koshari": 2500,         # Koshari(阿特卡里)
	"ful_medames": 1800,     # Ful Medames
	"grilled_meat": 3500,    # 烤肉
	"fermented_fish": 8000,  # 发酵鱼(霜火)
	"lamb_hotdog": 4500,     # 羊肉热狗
	"snow_yogurt": 2000,     # 雪原酸奶
	"tacos": 1500,           # Tacos(万寿菊)
	"burritos": 2500,        # Burritos
	"guacamole": 3000,       # Guacamole
	"churros": 1000,         # Churros
	"tajine": 5000,          # 塔吉锅(红沙)
	"couscous": 4000,        # 古斯古斯
	"mint_tea": 1500,        # 薄荷茶
}

# === 纪念品价格 ===
const SOUVENIR_PRICES := {
	"fridge_magnet": 1500,   # 冰箱贴
	"keychain": 1200,        # 钥匙扣
	"beret": 8000,           # 贝雷帽
	"eiffel_model": 3500,    # 紫晶尖塔模型
	"perfume_small": 35000,  # 香水小瓶
	"porcelain": 50000,      # 瓷器
	"silk_scarf": 28000,     # 丝绸围巾
	"lacquerware": 45000,    # 漆器
	"wooden_craft": 8000,    # 木雕
	"spice_set": 6500,       # 香料套装
	"papyrus": 4000,         # 莎草纸
	"amber": 38000,          # 琥珀
	"wool_sweater": 45000,   # 毛衣
	"fur_small": 28000,      # 小皮草
	"viking_horn": 18000,    # 维京角杯
	"marigold_pot": 2200,    # 万寿菊盆栽
	"sugar_skull": 3500,     # 糖骷髅
	"tribal_mask": 25000,    # 部族面具
	"camel_figurine": 8500,  # 骆驼摆件
	"carpet_small": 32000,   # 小地毯
	"tea_set": 15000,        # 茶具
	"leather_bag": 18000,    # 皮包
}

# === 装备价格(按槽位) ===
# slot: weapon / accessory / outfit
const EQUIPMENT_PRICES := {
	"weapon": {
		"basketball": 8000,      # 篮球(菜虚鲲)
		"jiehua_fa_glove": 12000,  # 接化发手套(马老师)
		"big_knife": 8500,       # 大刀(东北刀哥)
		"ice_blade": 15000,      # 冰刀
		"throwing_knife": 6000,  # 飞刀
		"nunchaku": 18000,       # 双节棍
		"epic_sword": 50000,     # 史诗剑
		"legendary_blade": 120000,  # 传说之刃
	},
	"accessory": {
		"necklace_basic": 3000,   # 项链
		"bracelet_basic": 3500,   # 手环
		"ring_basic": 2500,       # 戒指
		"necklace_rare": 18000,   # 稀有项链
		"bracelet_rare": 22000,   # 稀有手环
		"ring_rare": 15000,       # 稀有戒指
		"amulet_epic": 80000,     # 史诗护身符
		"crown_legendary": 300000,  # 传说王冠
	},
	"outfit": {
		"tshirt": 8000,           # T 恤
		"dress": 20000,           # 裙子
		"casual_outfit": 35000,   # 休闲装
		"formal_suit": 80000,     # 正装
		"brand_outfit": 200000,   # 品牌装
		"legendary_armor": 500000,  # 传说战甲
		"golden_stage": 350000,   # 金色舞台装(菜虚鲲)
		"taiji_robe": 80000,      # 太极服(马老师)
		"red_flower_jacket": 60000,  # 东北花袄(东北刀哥)
	},
}

# === 交通价格 ===
const TRANSPORT_PRICES := {
	"metro_ticket": 300,        # 地铁单程
	"bus_ticket": 200,          # 公交
	"taxi_ride": 3000,          # 出租车
	"taxi_long": 8000,          # 长途出租
	"train_ticket": 20000,      # 火车
	"train_hsr": 55000,         # 高铁
	"flight_domestic": 80000,   # 国内航班
	"flight_international": 350000,  # 国际航班
	"ferry": 5000,              # 渡轮
	"bike_rental": 1500,        # 自行车租赁
}

# === 住宿价格(每晚) ===
const ACCOMMODATION_PRICES := {
	"hostel_bed": 8000,         # 青旅床位
	"budget_hotel": 30000,      # 经济酒店
	"midrange_hotel": 68000,    # 中档酒店
	"luxury_hotel": 150000,     # 豪华酒店
	"resort": 350000,           # 度假村
	"ryokan": 120000,           # 日式旅馆
	"desert_camp": 90000,       # 沙漠营地
	"capsule_hotel": 5000,      # 胶囊旅馆
}

# === 大本营升级价格(按目标等级) ===
# key 为目标等级,value 为升级所需金额(分)
const HOME_UPGRADE_COST := {
	2: 500000,    # Lv2 = ¥5000
	3: 1500000,   # Lv3 = ¥15000
	4: 3500000,   # Lv4 = ¥35000
	5: 8000000,   # Lv5 = ¥80000
}


## 获取食物价格(分)
## food_id: FOOD_PRICES 中的 key
## 找不到时返回 0
func get_food_price(food_id: String) -> int:
	return FOOD_PRICES.get(food_id, 0)


## 获取纪念品价格(分)
func get_souvenir_price(souvenir_id: String) -> int:
	return SOUVENIR_PRICES.get(souvenir_id, 0)


## 获取装备价格(分)
## slot: weapon / accessory / outfit
func get_equipment_price(equipment_id: String, slot: String) -> int:
	var slot_data: Dictionary = EQUIPMENT_PRICES.get(slot, {})
	return slot_data.get(equipment_id, 0)


## 获取交通价格(分)
func get_transport_price(transport_id: String) -> int:
	return TRANSPORT_PRICES.get(transport_id, 0)


## 获取住宿价格(分)
func get_accommodation_price(accommodation_id: String) -> int:
	return ACCOMMODATION_PRICES.get(accommodation_id, 0)


## 获取大本营升级到目标等级的价格(分)
## level: 2-5,其他等级返回 0
func get_home_upgrade_cost(level: int) -> int:
	return HOME_UPGRADE_COST.get(level, 0)


## 元转分(¥1.50 -> 150)
## 内部用 int 避免浮点累积
static func yuan_to_cents(yuan: float) -> int:
	return int(round(yuan * 100.0))


## 分转元(150 -> 1.5)
static func cents_to_yuan(cents: int) -> float:
	return float(cents) / 100.0
