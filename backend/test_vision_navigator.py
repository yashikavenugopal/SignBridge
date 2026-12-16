"""
Verification suite for SignBridgeAI Vision Assistant obstacle detection,
walkable free-space estimation, directional navigation, uncertainty handling,
and backend API endpoints.
"""

import base64
import io
import os
import sys
import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(__file__))

import vision_navigator as vn
from app import app


HERO_IMAGE_PATH = (
    "/Users/yashika/.gemini/antigravity/brain/"
    "b406ad6b-b4af-4df5-b049-3c95752537fd/hero_sign_vision_1797002076382.jpg"
)


def _img_to_jpeg_bytes(img: Image.Image) -> bytes:
    buf = io.BytesIO()
    img.convert("RGB").save(buf, format="JPEG", quality=88)
    return buf.getvalue()


def _make_textured_corridor(width: int = 320, height: int = 240) -> Image.Image:
    """Create a bright, sharp, low-clutter walkable corridor scene for deterministic CV tests."""
    rng = np.random.default_rng(42)
    arr = np.zeros((height, width, 3), dtype=np.uint8)
    # Upper wall / background (moderate warm tone)
    arr[: int(height * 0.45), :, :] = np.array([210, 198, 182], dtype=np.uint8)
    # Walkable floor with subtle grain (enough sharpness & contrast to pass uncertainty gate, low edge clutter)
    floor = np.full((height - int(height * 0.45), width, 3), [185, 165, 140], dtype=np.int16)
    noise = rng.integers(-14, 15, size=floor.shape, dtype=np.int16)
    arr[int(height * 0.45) :, :, :] = np.clip(floor + noise, 0, 255).astype(np.uint8)
    img = Image.fromarray(arr, mode="RGB")
    draw = ImageDraw.Draw(img)
    # Subtle perspective lane guide lines (sharpness without clutter)
    draw.line([(0, height - 1), (int(width * 0.35), int(height * 0.45))], fill=(155, 138, 118), width=2)
    draw.line([(width - 1, height - 1), (int(width * 0.65), int(height * 0.45))], fill=(155, 138, 118), width=2)
    return img


def _paste_real_person_in_lane(lane: str, width: int = 320, height: int = 240) -> Image.Image:
    """Composite the local real person image into left, centre, or right lane of a clean corridor."""
    canvas = _make_textured_corridor(width, height)
    person_src = Image.open(HERO_IMAGE_PATH).convert("RGB")
    # Crop person torso/head region and resize to sit in lower corridor of target lane
    pw, ph = person_src.size
    crop = person_src.crop((int(pw * 0.12), int(ph * 0.05), int(pw * 0.88), int(ph * 0.95)))
    target_w = int(width * 0.28)
    target_h = int(height * 0.72)
    crop = crop.resize((target_w, target_h), Image.Resampling.BILINEAR)

    if lane == "left":
        x0 = 4
    elif lane == "centre":
        x0 = (width - target_w) // 2
    elif lane == "right":
        x0 = width - target_w - 4
    else:
        raise ValueError(lane)

    y0 = int(height * 0.22)
    canvas.paste(crop, (x0, y0))
    return canvas


def run_tests():
    results = []

    def record(name: str, passed: bool, detail: str):
        status = "PASS" if passed else "FAIL"
        print(f"[{status}] {name}: {detail}")
        results.append((name, passed, detail))
        if not passed:
            raise AssertionError(f"{name} failed: {detail}")

    # 1. Real person photo detection with SSDLite320
    assert os.path.exists(HERO_IMAGE_PATH), f"Missing test photo {HERO_IMAGE_PATH}"
    with open(HERO_IMAGE_PATH, "rb") as f:
        hero_res = vn.analyze_navigation_frame(f.read())
    person_dets = [d for d in hero_res["detections"] if d["label"] == "person"]
    record(
        "1. Real COCO person detection",
        len(person_dets) >= 1 and vn.is_detector_ready(),
        f"detected {len(person_dets)} person(s), top conf={person_dets[0]['confidence'] if person_dets else None}, "
        f"pos={person_dets[0]['position'] if person_dets else None}, "
        f"prox={person_dets[0]['proximity'] if person_dets else None}, "
        f"ms={hero_res['frame_quality']['inference_ms']}",
    )

    # 2. Qualitative proximity check (never invents metric units)
    allowed_prox = {"immediate", "nearby", "ahead", "farther away"}
    all_prox_ok = all(d["proximity"] in allowed_prox for d in hero_res["detections"])
    record(
        "2. Qualitative proximity & no fabricated metric distance",
        all_prox_ok and "meter" not in hero_res["navigation"]["instruction"].lower(),
        f"proximities={[d['proximity'] for d in hero_res['detections']]}",
    )

    # 3. Left / Centre / Right obstacle classification + directional advice
    left_res = vn.analyze_navigation_frame(_img_to_jpeg_bytes(_paste_real_person_in_lane("left")))
    left_persons = [d for d in left_res["detections"] if d["label"] == "person"]
    record(
        "3a. Left-lane person classification",
        any(d["position"] == "left" for d in left_persons) and left_res["lanes"]["centre"]["status"] == "clear",
        f"detections={[(d['label'], d['position'], d['confidence']) for d in left_persons]}, "
        f"instruction='{left_res['navigation']['instruction']}'",
    )

    right_res = vn.analyze_navigation_frame(_img_to_jpeg_bytes(_paste_real_person_in_lane("right")))
    right_persons = [d for d in right_res["detections"] if d["label"] == "person"]
    record(
        "3b. Right-lane person classification",
        any(d["position"] == "right" for d in right_persons) and right_res["lanes"]["centre"]["status"] == "clear",
        f"detections={[(d['label'], d['position'], d['confidence']) for d in right_persons]}, "
        f"instruction='{right_res['navigation']['instruction']}'",
    )

    centre_res = vn.analyze_navigation_frame(_img_to_jpeg_bytes(_paste_real_person_in_lane("centre")))
    centre_persons = [d for d in centre_res["detections"] if d["label"] == "person"]
    record(
        "3c. Centre obstruction + visible free-space guidance",
        any(d["position"] == "centre" for d in centre_persons)
        and centre_res["lanes"]["centre"]["status"] == "blocked"
        and centre_res["navigation"]["action"] in ("move_left", "move_right", "stop"),
        f"centre_status={centre_res['lanes']['centre']['status']}, "
        f"action={centre_res['navigation']['action']}, "
        f"instruction='{centre_res['navigation']['instruction']}'",
    )

    # 4. Directional logic unit verification: left clear vs right clear vs both blocked
    clear_lane = {"status": "clear", "free_space_score": 0.88, "has_close_obstacle": False, "blocked_by": []}
    blocked_lane = {"status": "blocked", "free_space_score": 0.12, "has_close_obstacle": True, "blocked_by": ["chair"]}
    caution_lane = {"status": "caution", "free_space_score": 0.50, "has_close_obstacle": False, "blocked_by": []}
    ok_quality = {"scene_uncertain": False, "uncertainty_reason": None}
    centre_chair = [{"label": "chair", "position": "centre", "proximity": "nearby", "confidence": 0.85}]

    nav_go_left = vn._generate_navigation_instruction(
        centre_chair, {"left": clear_lane, "centre": blocked_lane, "right": caution_lane}, ok_quality
    )
    nav_go_right = vn._generate_navigation_instruction(
        centre_chair, {"left": caution_lane, "centre": blocked_lane, "right": clear_lane}, ok_quality
    )
    nav_stop_both = vn._generate_navigation_instruction(
        centre_chair, {"left": blocked_lane, "centre": blocked_lane, "right": blocked_lane}, ok_quality
    )
    record(
        "4. Left vs Right vs Stop decision safety",
        nav_go_left["action"] == "move_left"
        and nav_go_right["action"] == "move_right"
        and nav_stop_both["action"] == "stop"
        and nav_stop_both["urgency"] == "critical",
        f"left='{nav_go_left['instruction']}' | right='{nav_go_right['instruction']}' | stop='{nav_stop_both['instruction']}'",
    )

    # 5. Structural narrow vertical barrier/pole detection on textured corridor
    pole_img = _make_textured_corridor()
    draw = ImageDraw.Draw(pole_img)
    draw.rectangle([152, 20, 168, 220], fill=(35, 30, 28))  # dark narrow vertical pole in centre
    pole_res = vn.analyze_navigation_frame(_img_to_jpeg_bytes(pole_img))
    has_pole = any(d["source"] == "structural_cv" and d["position"] == "centre" for d in pole_res["detections"])
    record(
        "5. Structural barrier / pole detection",
        has_pole and pole_res["lanes"]["centre"]["status"] in ("blocked", "caution"),
        f"structural_dets={[d for d in pole_res['detections'] if d['source'] == 'structural_cv']}, "
        f"instruction='{pole_res['navigation']['instruction']}'",
    )

    # 6. Clear walkable corridor estimation
    clear_img = _make_textured_corridor()
    clear_res = vn.analyze_navigation_frame(_img_to_jpeg_bytes(clear_img))
    record(
        "6. Clear visible corridor handling",
        not clear_res["navigation"]["scene_uncertain"]
        and clear_res["lanes"]["centre"]["status"] == "clear"
        and clear_res["navigation"]["action"] == "proceed",
        f"lanes={{k: v['status'] for k, v in clear_res['lanes'].items()}}, "
        f"instruction='{clear_res['navigation']['instruction']}'",
    )

    # 7. Uncertain-scene handling (dark covered camera + washed-out white frame + featureless flat frame)
    dark_img = Image.new("RGB", (320, 240), (4, 4, 4))
    white_img = Image.new("RGB", (320, 240), (252, 252, 252))
    flat_img = Image.new("RGB", (320, 240), (128, 128, 128))
    dark_res = vn.analyze_navigation_frame(_img_to_jpeg_bytes(dark_img))
    white_res = vn.analyze_navigation_frame(_img_to_jpeg_bytes(white_img))
    flat_res = vn.analyze_navigation_frame(_img_to_jpeg_bytes(flat_img))
    uncertain_ok = all(
        r["navigation"]["scene_uncertain"]
        and r["navigation"]["urgency"] == "critical"
        and r["navigation"]["action"] == "stop"
        and r["lanes"]["centre"]["status"] == "uncertain"
        for r in (dark_res, white_res, flat_res)
    )
    record(
        "7. Uncertain-scene rejection (never claims clear when visibility fails)",
        uncertain_ok,
        f"dark='{dark_res['navigation']['uncertainty_reason']}', "
        f"white='{white_res['navigation']['uncertainty_reason']}', "
        f"flat='{flat_res['navigation']['uncertainty_reason']}'",
    )

    # 8. Flask API endpoints (/health, /vision/status, /vision/navigate, /describe, invalid inputs)
    client = app.test_client()
    health = client.get("/health")
    health_json = health.get_json()
    status_resp = client.get("/vision/status")
    status_json = status_resp.get_json()

    hero_b64 = base64.b64encode(_img_to_jpeg_bytes(_make_textured_corridor())).decode("ascii")
    nav_json_resp = client.post("/vision/navigate", json={"image": f"data:image/jpeg;base64,{hero_b64}"})
    nav_multi_resp = client.post(
        "/vision/navigate",
        data={"file": (io.BytesIO(_img_to_jpeg_bytes(_paste_real_person_in_lane("centre"))), "frame.jpg")},
        content_type="multipart/form-data",
    )
    bad_empty = client.post("/vision/navigate", json={})
    bad_corrupt = client.post("/vision/navigate", json={"image": "not_an_image_!!!"})
    tiny_img_b64 = base64.b64encode(_img_to_jpeg_bytes(Image.new("RGB", (10, 10), (100, 100, 100)))).decode("ascii")
    bad_tiny = client.post("/vision/navigate", json={"image": tiny_img_b64})

    desc_empty = client.post("/describe", json={})
    desc_ok = client.post("/describe", json={"image": hero_b64})
    desc_json = desc_ok.get_json()

    api_ok = (
        health.status_code == 200
        and "POST /vision/navigate" in health_json.get("endpoints", [])
        and "GET  /vision/status" in health_json.get("endpoints", [])
        and status_resp.status_code == 200
        and status_json.get("detector_ready") is True
        and nav_json_resp.status_code == 200
        and nav_multi_resp.status_code == 200
        and any(d["label"] == "person" for d in nav_multi_resp.get_json().get("detections", []))
        and bad_empty.status_code == 400
        and bad_corrupt.status_code == 400
        and bad_tiny.status_code == 400
        and desc_empty.status_code == 400
        and desc_ok.status_code == 200
        and "caption" in desc_json
        and "description" in desc_json
    )
    record(
        "8. Backend API contracts & invalid input handling",
        api_ok,
        f"/status={status_resp.status_code}, /navigate json={nav_json_resp.status_code}, "
        f"/navigate multipart={nav_multi_resp.status_code}, 400 checks={[bad_empty.status_code, bad_corrupt.status_code, bad_tiny.status_code]}, "
        f"/describe={desc_ok.status_code}",
    )

    print(f"\nSUMMARY: {sum(1 for _, p, _ in results if p)}/{len(results)} Vision Assistant verification checks passed.")


if __name__ == "__main__":
    run_tests()
