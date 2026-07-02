extends ItemBase
## 纪念品(Souvenir)
## 在大本营展柜展示的独特物品
## 获取途径:任务奖励 / 隐藏地点 / NPC 赠送 / 商店购买

class_name Souvenir

## 出售 / 收购价格(人民币元)
@export var price: float = 0.0


func get_category() -> String:
	return "souvenir"
