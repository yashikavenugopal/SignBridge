"""
vision_navigator.py — Local computer-vision obstacle detection, walkable free-space
analysis, and directional navigation guidance for Vision Assistant.

Uses:
1. Pretrained Torchvision SSDLite320 MobileNetV3-Large (COCO 91-class object detector)
   loaded once in memory (offline-ready once cached).
2. Ground-plane visual traversability & structural barrier analysis (NumPy + SciPy Sobel
   & Laplacian operators) across Left / Centre / Right corridors.
3. Conservative safety-first directional navigation with qualitative proximity estimation
   (never fabricates meter distances or claims safety on uncertain scenes).
"""

import io
import time
import logging
import threading
from typing import Optional

import numpy as np
import torch
from PIL import Image
from scipy import ndimage
from torchvision.models.detection import (
    ssdlite320_mobilenet_v3_large,
    SSDLite320_MobileNet_V3_Large_Weights,
)

logger = logging.getLogger(__name__)

_lock = threading.Lock()
_detector = None
_weights = None
_transforms = None
_categories: list[str] = []
_device = torch.device("cpu")  # SSDLite320 MobileNetV3 is fast on CPU and avoids MPS quirks

SAFETY_DISCLAIMER = (
    "Experimental camera-based navigation aid only. Do not use as a substitute "
    "for a white cane, guide dog, or established orientation and mobility aids."
)

# Obstacle classes relevant for pedestrian / indoor / outdoor path navigation
_OBSTACLE_CATEGORY_MAP = {
    "person": "person",
    "bicycle": "bicycle",
    "motorcycle": "motorcycle",
    "car": "vehicle",
    "bus": "vehicle",
    "truck": "vehicle",
    "train": "vehicle",
    "bench": "obstacle",
    "chair": "chair",
    "couch": "furniture",
    "bed": "furniture",
    "dining table": "table",
    "toilet": "obstacle",
    "potted plant": "obstacle",
    "tv": "obstacle",
    "refrigerator": "obstacle",
    "sink": "obstacle",
    "suitcase": "luggage",
    "backpack": "obstacle",
    "handbag": "obstacle",
    "umbrella": "obstacle",
    "dog": "animal",
    "cat": "animal",
    "fire hydrant": "pole_or_hydrant",
    "parking meter": "pole_or_hydrant",
    "stop sign": "pole_or_sign",
    "traffic light": "pole_or_sign",
    "skateboard": "obstacle",
    "sports ball": "obstacle",
    "bottle": "small_object",
    "cup": "small_object",
    "laptop": "object",
}

_MIN_CONFIDENCE = 0.35
_SMALL_OBJECT_MIN_CONF = 0.45

# Lane horizontal boundaries (normalized 0..1)
_LANES = {
    "left": (0.0, 0.35),
    "centre": (0.35, 0.65),
    "right": (0.65, 1.0),
}


def load_detector():
    """Load SSDLite320 MobileNetV3 once and cache in memory."""
    global _detector, _weights, _transforms, _categories
    if _detector is not None:
        return _detector, _weights, _categories

    with _lock:
        if _detector is not None:
            return _detector, _weights, _categories
        logger.info("Loading SSDLite320 MobileNetV3-Large obstacle detector...")
        _weights = SSDLite320_MobileNet_V3_Large_Weights.DEFAULT
        _transforms = _weights.transforms()
        _categories = list(_weights.meta.get("categories", []))
        model = ssdlite320_mobilenet_v3_large(weights=_weights)
        model.to(_device)
        model.eval()
        _detector = model
        logger.info("SSDLite320 obstacle detector ready.")
    return _detector, _weights, _categories


def is_detector_ready() -> bool:
    return _detector is not None


def _decode_image(image_bytes: bytes) -> Image.Image:
    if not image_bytes:
        raise ValueError("Empty image payload.")
    try:
        img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    except Exception as e:
        raise ValueError(f"Invalid or corrupted image: {e}") from e
    if img.width < 32 or img.height < 32:
        raise ValueError(f"Image too small ({img.width}x{img.height}); minimum 32x32.")
    return img


def _classify_zone(x1: float, x2: float) -> str:
    """Assign primary lane ('left', 'centre', 'right') using centre-overlap priority."""
    cx = (x1 + x2) * 0.5
    # Significant overlap with central corridor counts as centre obstruction
    centre_overlap = max(0.0, min(x2, 0.65) - max(x1, 0.35))
    if (0.35 <= cx <= 0.65) or (centre_overlap >= 0.10):
        return "centre"
    return "left" if cx < 0.35 else "right"


def _qualitative_proximity(x1: float, y1: float, x2: float, y2: float) -> str:
    """
    Monocular qualitative proximity based on ground-contact bottom edge y2 and apparent size.
    Never fabricates metric distances from uncalibrated RGB cameras.
    """
    h = max(0.0, y2 - y1)
    w = max(0.0, x2 - x1)
    area = w * h
    score = 0.60 * y2 + 0.40 * min(1.0, h * 1.35)
    if score >= 0.78 or y2 >= 0.88 or area >= 0.35:
        return "immediate"
    if score >= 0.56:
        return "nearby"
    if score >= 0.36:
        return "ahead"
    return "farther away"


def _analyze_ground_and_structures(
    rgb_img: Image.Image,
    detections: list[dict],
) -> tuple[dict, list[dict], dict]:
    """
    Analyze lower-frame ground traversability across left, centre, right lanes,
    check scene image quality for uncertainty, and detect strong structural barriers
    (walls, closed-door edges, or vertical poles) not covered by COCO labels.
    """
    small = rgb_img.resize((160, 120), Image.Resampling.BILINEAR)
    arr = np.asarray(small, dtype=np.float32)  # (120, 160, 3)
    gray = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]

    brightness = float(gray.mean())
    contrast = float(gray.std())
    lap = ndimage.laplace(gray)
    sharpness = float(lap.var())

    # Uncertainty / poor-visibility checks
    scene_uncertain = False
    uncertainty_reason = None
    if brightness < 20.0:
        scene_uncertain = True
        uncertainty_reason = "Camera view is too dark to verify a clear path."
    elif brightness > 242.0 and contrast < 12.0:
        scene_uncertain = True
        uncertainty_reason = "Camera view is overexposed or washed out."
    elif sharpness < 8.0 and contrast < 10.0:
        scene_uncertain = True
        uncertainty_reason = "Camera view lacks visual detail or appears covered."

    # Compute Sobel edges on normalized luminance
    gx = ndimage.sobel(gray, axis=1)
    gy = ndimage.sobel(gray, axis=0)
    grad_mag = np.hypot(gx, gy)

    # Corridor ROI: lower half of frame y in [52%, 96%] -> rows 62..115
    y0_row, y1_row = 62, 115
    # Bottom anchor floor patch: prefer a lane strip not overlapped by close detections
    # so a central obstacle does not distort surface comparison for clear side lanes.
    anchor_candidates: list[np.ndarray] = []
    for lane_name, (lx1, lx2) in (("centre", _LANES["centre"]), ("left", _LANES["left"]), ("right", _LANES["right"])):
        covered_by_det = any(
            d["bbox"][3] >= 0.72 and max(0.0, min(d["bbox"][2], lx2) - max(d["bbox"][0], lx1)) >= 0.10
            for d in detections
        )
        if not covered_by_det:
            c0_a = int(round(lx1 * 160))
            c1_a = int(round(lx2 * 160))
            anchor_candidates.append(arr[102:115, c0_a:c1_a, :])
    anchor_rgb = anchor_candidates[0] if anchor_candidates else arr[102:115, 56:104, :]
    anchor_mean_color = anchor_rgb.mean(axis=(0, 1))

    structural_obstacles: list[dict] = []

    # Detect strong narrow vertical pole/pillar structures in upper-to-lower mid-view
    col_vert_energy = np.abs(gx[18:102, :]).mean(axis=0)
    vert_baseline = float(np.median(col_vert_energy)) + 1e-5
    # Find contiguous column runs where vertical edge energy is > 3.2x median and strong
    high_cols = (col_vert_energy > max(55.0, vert_baseline * 3.2))
    labeled_cols, num_runs = ndimage.label(high_cols)
    for run_id in range(1, num_runs + 1):
        idxs = np.where(labeled_cols == run_id)[0]
        run_width = len(idxs)
        if 2 <= run_width <= 14:  # narrow vertical pole/edge (1.2% - 8.7% of frame width)
            px1 = max(0.0, float(idxs[0] - 2) / 160.0)
            px2 = min(1.0, float(idxs[-1] + 2) / 160.0)
            zone = _classify_zone(px1, px2)
            # Only add structural pole if not already covered by a COCO detection in that x-range
            overlaps_coco = any(
                max(0.0, min(d["bbox"][2], px2) - max(d["bbox"][0], px1)) > 0.03
                for d in detections
            )
            if not overlaps_coco and len(structural_obstacles) < 2:
                structural_obstacles.append({
                    "id": f"struct_pole_{run_id}",
                    "label": "vertical barrier / pole",
                    "category": "pole_or_barrier",
                    "confidence": 0.55,
                    "bbox": [round(px1, 4), 0.15, round(px2, 4), 0.86],
                    "position": zone,
                    "proximity": "nearby",
                    "source": "structural_cv",
                })

    lanes_out: dict[str, dict] = {}
    for lane_name, (lx1, lx2) in _LANES.items():
        c0 = int(round(lx1 * 160))
        c1 = int(round(lx2 * 160))
        lane_grad = grad_mag[y0_row:y1_row, c0:c1]
        lane_rgb = arr[y0_row:y1_row, c0:c1, :]

        # 1. Edge clutter penalty (smooth walkable floors have lower dense gradient clutter)
        clutter_ratio = float(np.mean(lane_grad > 70.0))
        edge_penalty = min(0.55, clutter_ratio * 1.15)

        # 2. Color deviation from bottom-centre anchor (detects wall/step/large surface shift)
        color_diff = float(np.linalg.norm(lane_rgb.mean(axis=(0, 1)) - anchor_mean_color)) / 180.0
        surface_penalty = min(0.30, max(0.0, color_diff - 0.18) * 0.65)

        # 3. Horizontal barrier line across mid-to-lower corridor (e.g., closed door/wall baseboard)
        row_horiz_energy = np.abs(gy[52:102, c0:c1]).mean(axis=1)
        horiz_barrier = float(row_horiz_energy.max()) if len(row_horiz_energy) else 0.0
        barrier_penalty = 0.25 if horiz_barrier > 75.0 else 0.0

        # 4. Bounding box coverage in lower corridor from COCO & structural detections
        all_obs = detections + structural_obstacles
        lane_obs = [d for d in all_obs if d["position"] == lane_name or (
            max(0.0, min(d["bbox"][2], lx2) - max(d["bbox"][0], lx1)) / max(1e-5, lx2 - lx1) >= 0.28
        )]

        box_penalty = 0.0
        has_close_obstacle = False
        blocked_by: list[str] = []

        for obs in lane_obs:
            bx1, by1, bx2, by2 = obs["bbox"]
            ix = max(0.0, min(bx2, lx2) - max(bx1, lx1))
            iy = max(0.0, min(by2, 0.98) - max(by1, 0.40))
            corridor_area = (lx2 - lx1) * 0.58
            cov = (ix * iy) / max(1e-5, corridor_area)
            prox_mult = (
                1.0 if obs["proximity"] == "immediate"
                else 0.75 if obs["proximity"] == "nearby"
                else 0.45 if obs["proximity"] == "ahead"
                else 0.20
            )
            box_penalty += cov * 1.45 * prox_mult
            if obs["proximity"] in ("immediate", "nearby"):
                has_close_obstacle = True
            blocked_by.append(obs["label"])

        box_penalty = min(0.95, box_penalty)

        if scene_uncertain:
            free_score = 0.0
            status = "uncertain"
        else:
            free_score = max(0.0, min(1.0, 1.0 - edge_penalty - surface_penalty - barrier_penalty - box_penalty))
            if has_close_obstacle or free_score < 0.38:
                status = "blocked"
            elif free_score < 0.62:
                status = "caution"
            else:
                status = "clear"

        lanes_out[lane_name] = {
            "status": status,
            "free_space_score": round(free_score, 3),
            "has_close_obstacle": has_close_obstacle,
            "blocked_by": list(dict.fromkeys(blocked_by)),
        }

    quality = {
        "width": rgb_img.width,
        "height": rgb_img.height,
        "brightness": round(brightness, 1),
        "contrast": round(contrast, 1),
        "sharpness": round(sharpness, 1),
        "scene_uncertain": scene_uncertain,
        "uncertainty_reason": uncertainty_reason,
    }
    return lanes_out, structural_obstacles, quality


def _format_obstacle_noun(label: str) -> str:
    if label == "person":
        return "Person"
    if label in ("car", "bus", "truck", "vehicle"):
        return "Vehicle"
    if label == "bicycle":
        return "Bicycle"
    if label == "motorcycle":
        return "Motorcycle"
    if label == "chair":
        return "Chair"
    if label == "dining table":
        return "Table"
    if label == "couch":
        return "Couch"
    if label == "vertical barrier / pole":
        return "Barrier or pole"
    return "Obstacle"


def _generate_navigation_instruction(
    detections: list[dict],
    lanes: dict[str, dict],
    quality: dict,
) -> dict:
    """
    Conservative safety-first directional decision logic.
    Only recommends moving left/right when visual free-space evidence supports it.
    """
    if quality["scene_uncertain"]:
        return {
            "instruction": "Please stop. Unable to determine a safe direction.",
            "action": "stop",
            "urgency": "critical",
            "recommended_direction": "stop",
            "scene_uncertain": True,
            "uncertainty_reason": quality["uncertainty_reason"],
        }

    centre = lanes["centre"]
    left = lanes["left"]
    right = lanes["right"]

    centre_obs = [d for d in detections if d["position"] == "centre"]
    left_obs = [d for d in detections if d["position"] == "left"]
    right_obs = [d for d in detections if d["position"] == "right"]

    def _top_noun(obs_list: list[dict]) -> str:
        if not obs_list:
            return "Obstacle"
        prio = {"immediate": 3, "nearby": 2, "ahead": 1, "farther away": 0}
        top = max(obs_list, key=lambda o: (prio.get(o["proximity"], 0), o["confidence"]))
        return _format_obstacle_noun(top["label"])

    # Case 1: Centre path is blocked or has an immediate/nearby obstacle
    if centre["status"] == "blocked" or centre["has_close_obstacle"]:
        noun = _top_noun(centre_obs)
        left_clear = left["status"] == "clear" and left["free_space_score"] >= 0.62 and not left["has_close_obstacle"]
        right_clear = right["status"] == "clear" and right["free_space_score"] >= 0.62 and not right["has_close_obstacle"]

        if left_clear and right_clear:
            if left["free_space_score"] >= right["free_space_score"]:
                return {
                    "instruction": f"{noun} ahead. The visible path appears clearer on the left.",
                    "action": "move_left",
                    "urgency": "warning",
                    "recommended_direction": "left",
                    "scene_uncertain": False,
                    "uncertainty_reason": None,
                }
            return {
                "instruction": f"{noun} ahead. The visible path appears clearer on the right.",
                "action": "move_right",
                "urgency": "warning",
                "recommended_direction": "right",
                "scene_uncertain": False,
                "uncertainty_reason": None,
            }
        if left_clear:
            return {
                "instruction": f"{noun} ahead. The visible path appears clearer on the left.",
                "action": "move_left",
                "urgency": "warning",
                "recommended_direction": "left",
                "scene_uncertain": False,
                "uncertainty_reason": None,
            }
        if right_clear:
            return {
                "instruction": f"{noun} ahead. The visible path appears clearer on the right.",
                "action": "move_right",
                "urgency": "warning",
                "recommended_direction": "right",
                "scene_uncertain": False,
                "uncertainty_reason": None,
            }

        return {
            "instruction": "Please stop. The path ahead is obstructed.",
            "action": "stop",
            "urgency": "critical",
            "recommended_direction": "stop",
            "scene_uncertain": False,
            "uncertainty_reason": None,
        }

    # Case 2: Centre is in caution state (partial clutter / low free space without single clear alternative)
    if centre["status"] == "caution":
        left_clear = left["status"] == "clear" and left["free_space_score"] >= 0.68
        right_clear = right["status"] == "clear" and right["free_space_score"] >= 0.68
        if left_clear and not right_clear:
            return {
                "instruction": "Path ahead looks congested. The visible path appears clearer on the left.",
                "action": "move_left",
                "urgency": "warning",
                "recommended_direction": "left",
                "scene_uncertain": False,
                "uncertainty_reason": None,
            }
        if right_clear and not left_clear:
            return {
                "instruction": "Path ahead looks congested. The visible path appears clearer on the right.",
                "action": "move_right",
                "urgency": "warning",
                "recommended_direction": "right",
                "scene_uncertain": False,
                "uncertainty_reason": None,
            }
        return {
            "instruction": "Unable to determine a safe direction. Proceed slowly with caution.",
            "action": "caution",
            "urgency": "warning",
            "recommended_direction": "caution",
            "scene_uncertain": False,
            "uncertainty_reason": None,
        }

    # Case 3: Centre path appears clear, check close side warnings
    close_left = [d for d in left_obs if d["proximity"] in ("immediate", "nearby")]
    close_right = [d for d in right_obs if d["proximity"] in ("immediate", "nearby")]

    if close_left and not close_right:
        noun = _top_noun(close_left)
        return {
            "instruction": f"{noun} detected on your left. Path appears clear ahead.",
            "action": "keep_centre",
            "urgency": "advisory",
            "recommended_direction": "ahead",
            "scene_uncertain": False,
            "uncertainty_reason": None,
        }
    if close_right and not close_left:
        noun = _top_noun(close_right)
        return {
            "instruction": f"{noun} detected on your right. Path appears clear ahead.",
            "action": "keep_centre",
            "urgency": "advisory",
            "recommended_direction": "ahead",
            "scene_uncertain": False,
            "uncertainty_reason": None,
        }
    if close_left and close_right:
        return {
            "instruction": "Obstacles detected on both sides. Path appears clear ahead.",
            "action": "keep_centre",
            "urgency": "advisory",
            "recommended_direction": "ahead",
            "scene_uncertain": False,
            "uncertainty_reason": None,
        }

    # Case 4: Verified clear path ahead
    return {
        "instruction": "Path appears clear ahead.",
        "action": "proceed",
        "urgency": "clear",
        "recommended_direction": "ahead",
        "scene_uncertain": False,
        "uncertainty_reason": None,
    }


def analyze_navigation_frame(image_bytes: bytes) -> dict:
    """
    Run local SSDLite320 obstacle detection + ground-plane traversability analysis
    on a camera frame and return bounding boxes, lane statuses, and guidance.
    """
    t0 = time.perf_counter()
    rgb_img = _decode_image(image_bytes)
    detector, weights, categories = load_detector()

    transform = _transforms or weights.transforms()
    tensor = transform(rgb_img).to(_device)

    with torch.no_grad():
        preds = detector([tensor])[0]

    w_px, h_px = rgb_img.size
    boxes = preds["boxes"].cpu().numpy()
    labels = preds["labels"].cpu().numpy()
    scores = preds["scores"].cpu().numpy()

    detections: list[dict] = []
    for idx, (box, lbl_id, score) in enumerate(zip(boxes, labels, scores)):
        score_f = float(score)
        if score_f < _MIN_CONFIDENCE:
            continue
        raw_name = categories[int(lbl_id)] if int(lbl_id) < len(categories) else str(lbl_id)
        if raw_name in ("__background__", "N/A"):
            continue
        mapped_cat = _OBSTACLE_CATEGORY_MAP.get(raw_name, "obstacle")
        if mapped_cat == "small_object" and score_f < _SMALL_OBJECT_MIN_CONF:
            continue

        x1 = max(0.0, min(1.0, float(box[0]) / w_px))
        y1 = max(0.0, min(1.0, float(box[1]) / h_px))
        x2 = max(0.0, min(1.0, float(box[2]) / w_px))
        y2 = max(0.0, min(1.0, float(box[3]) / h_px))
        if (x2 - x1) < 0.02 or (y2 - y1) < 0.02:
            continue

        detections.append({
            "id": f"det_{idx}",
            "label": raw_name,
            "category": mapped_cat,
            "confidence": round(score_f, 4),
            "bbox": [round(x1, 4), round(y1, 4), round(x2, 4), round(y2, 4)],
            "position": _classify_zone(x1, x2),
            "proximity": _qualitative_proximity(x1, y1, x2, y2),
            "source": "coco_ssd",
        })

    # Keep top 12 detections sorted by confidence
    detections.sort(key=lambda d: d["confidence"], reverse=True)
    detections = detections[:12]

    lanes, structural_obstacles, quality = _analyze_ground_and_structures(rgb_img, detections)
    all_detections = detections + structural_obstacles
    nav = _generate_navigation_instruction(all_detections, lanes, quality)

    inference_ms = round((time.perf_counter() - t0) * 1000.0, 1)
    quality["inference_ms"] = inference_ms

    return {
        "detections": all_detections,
        "lanes": lanes,
        "navigation": nav,
        "frame_quality": quality,
        "safety_disclaimer": SAFETY_DISCLAIMER,
    }
