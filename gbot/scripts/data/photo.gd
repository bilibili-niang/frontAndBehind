extends ItemBase
## 照片(Photo)
## 玩家在景点按 E 拍摄的照片,在大本营相册墙展示

class_name Photo

## 拍摄地点场景 id(用于触发拍照验证)
@export var scene_id: String = ""
## 照片色调(影响相册展示颜色)
@export var photo_color: Color = Color.WHITE


func get_category() -> String:
	return "photo"
