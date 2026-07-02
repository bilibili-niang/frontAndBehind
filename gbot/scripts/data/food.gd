extends ItemBase
## 食物(Food)
## 当地必吃,在大本营食谱本展示(已确认:仅消费,不可制作)

class_name Food

## 售价(人民币元)
@export var price: float = 0.0
## 食用后恢复的饱腹值
@export var hunger_restore: int = 0
## 食用后恢复的心情值
@export var mood_restore: int = 0


func get_category() -> String:
	return "food"
