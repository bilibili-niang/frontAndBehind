import urllib.request, json

base = "http://127.0.0.1:8188"
blueprint_path = "ComfyUI/blueprints/Image to Video (LTX-2.3).json"

with open(blueprint_path, "r", encoding="utf-8") as f:
    blueprint = json.load(f)

subgraphs = blueprint.get("definitions", {}).get("subgraphs", [])
sg = subgraphs[0]

link_map = {}
for link in sg.get("links", []):
    link_id = link.get("id")
    origin_id = link.get("origin_id")
    origin_slot = link.get("origin_slot")
    if origin_id is not None and origin_id > 0:
        link_map[link_id] = (str(origin_id), origin_slot)

prompt = {}

prompt["269"] = {
    "class_type": "LoadImage",
    "inputs": {
        "image": "awaken.png"
    }
}

widget_map = {
    276: {"noise_seed": 123456789},
    277: {"noise_seed": 987654321},
    279: {"ckpt_name": "ltx-2.3-22b-dev-fp8.safetensors"},
    280: {"sampler_name": "euler_ancestral_cfg_pp"},
    281: {"sigmas": "0.85, 0.7250, 0.4219, 0.0"},
    282: {"cfg": 3.0},
    285: {"lora_name": "ltx_2.3_22b_distilled_1.1_lora_dynamic_fro09_avg_rank_111_bf16.safetensors", "strength_model": 1.0, "strength_clip": 1.0},
    286: {"longer_edge": 1536},
    287: {},
    288: {"strength": 1.0, "bypass": False},
    289: {"img_compression": 18},
    290: {"resize_type": "scale dimensions", "resize_type.width": 960, "resize_type.height": 540, "resize_type.crop": "center", "scale_method": "lanczos"},
    291: {"sampler_name": "euler_ancestral_cfg_pp"},
    292: {"expression": "a/2"},
    294: {"expression": "a/2"},
    295: {"length": 20, "batch_size": 1},
    296: {"strength": 0.7, "bypass": False},
    297: {},
    298: {"expression": "a"},
    299: {"value": 288},
    300: {"value": 2},
    301: {"value": 5},
    302: {"value": False},
    303: {"text": "Egyptian royal in blue-and-gold headdress and high collar, white dress with golden embroidery and armbands, desert, robot soldiers in formation left and right. She walks steadily forward, head held level and gaze fixed ahead—no dipping or lowering of the head. The camera performs a single, smooth push-in only: starting in a wider shot of her, the robots, and the desert, it moves steadily forward until she is in a medium or medium-close frame, then holds. She stops, posture and head still upright, and says: \"The old gods are silent. I am not.\" Robot soldiers shift or march in place; sand and fabric move with the wind. No pull-back; the only camera move is the continuous push-in.", "clip": ["317", 0]},
    304: {},
    305: {"length": 12000, "batch_size": 1},
    306: {"sigmas": "1.0, 0.99375, 0.9875, 0.98125, 0.975, 0.909375, 0.725, 0.421875, 0.0"},
    307: {},
    308: {},
    309: {},
    311: {"model_name": "ltx-2.3-spatial-upscaler-x2-1.1.safetensors"},
    312: {"value": 512},
    313: {"text": "", "clip": ["317", 0]},
    314: {"cfg": 1.0},
    315: {"tile_size": 768, "overlap": 64, "temporal_size": 4096, "temporal_overlap": 4},
    316: {"ckpt_name": "ltx-2.3-22b-dev-fp8.safetensors"},
    317: {"text_encoder": "gemma_3_12B_it_fp4_mixed.safetensors", "ckpt_name": "ltx-2.3-22b-dev-fp8.safetensors", "device": "default"},
    318: {},
    319: {"value": "Egyptian royal in blue-and-gold headdress and high collar, white dress with golden embroidery and armbands, desert, robot soldiers in formation left and right. She walks steadily forward, head held level and gaze fixed ahead—no dipping or lowering of the head. The camera performs a single, smooth push-in only: starting in a wider shot of her, the robots, and the desert, it moves steadily forward until she is in a medium or medium-close frame, then holds. She stops, posture and head still upright, and says: \"The old gods are silent. I am not.\" Robot soldiers shift or march in place; sand and fabric move with the wind. No pull-back; the only camera move is the continuous push-in."},
    320: {"value": 1, "ckpt_name": "ltx-2.3-22b-dev-fp8.safetensors", "lora_name": "ltx_2.3_22b_distilled_1.1_lora_dynamic_fro09_avg_rank_111_bf16.safetensors", "text_encoder": "gemma_3_12B_it_fp4_mixed.safetensors", "model_name": "ltx-2.3-spatial-upscaler-x2-1.1.safetensors", "value_5": 25},
    323: {"expression": "a * b + 1"}
}

# Skip only the heavy audio decode node
audio_nodes = {"297"}

for node in sg.get("nodes", []):
    node_id = str(node.get("id"))
    node_type = node.get("type")

    if node_type == "Reroute" or node_id in audio_nodes:
        continue

    inputs = {}

    for inp in node.get("inputs", []):
        inp_name = inp.get("name")
        link = inp.get("link")

        if link is not None:
            if link in link_map:
                origin_node, origin_slot = link_map[link]
                if origin_node == "293":
                    for l in sg.get("links", []):
                        if l.get("target_id") == 293:
                            reroute_origin = l.get("origin_id")
                            reroute_slot = l.get("origin_slot")
                            if reroute_origin and reroute_origin > 0:
                                inputs[inp_name] = [str(reroute_origin), reroute_slot]
                                break
                elif origin_node in audio_nodes:
                    continue
                else:
                    inputs[inp_name] = [origin_node, origin_slot]
            elif link == 535:
                inputs[inp_name] = ["269", 0]

    node_id_int = node.get("id")
    if node_id_int in widget_map:
        inputs.update(widget_map[node_id_int])

    prompt[node_id] = {
        "class_type": node_type,
        "inputs": inputs
    }

prompt["310"] = {
    "class_type": "CreateVideo",
    "inputs": {
        "images": ["315", 0],
        "fps": 2
    }
}

prompt["324"] = {
    "class_type": "SaveVideo",
    "inputs": {
        "video": ["310", 0],
        "filename_prefix": "ComfyUI",
        "format": "mp4",
        "codec": "auto"
    }
}

payload = json.dumps({
    "prompt": prompt,
    "outputs": [324]
}).encode()

req = urllib.request.Request(
    f"{base}/prompt",
    data=payload,
    headers={"Content-Type": "application/json"},
    method="POST"
)

with urllib.request.urlopen(req, timeout=30) as resp:
    result = json.loads(resp.read().decode())
    print(json.dumps(result, indent=2, ensure_ascii=False))
