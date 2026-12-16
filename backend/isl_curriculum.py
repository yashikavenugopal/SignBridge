"""
isl_curriculum.py — Personal ISL Learning Curriculum & Geometric Practice Evaluator.

Strict honesty policy:
- Organizes signs into standard learning categories (Greetings, Numbers, Alphabets &
  Fingerspelling, Daily Needs, Food and Drink, Family, Emotions, Emergency Communication).
- Only exposes signs for which verified recorded reference pose data exists in the project.
- Evaluates user webcam attempts using BOTH classifier prediction AND direct geometric
  21-point pose alignment + finger-extension comparison (never raw confidence alone).
"""

import json
import logging
import threading
from typing import Optional

import numpy as np

import gesture_model as gm
import custom_gesture_model as cgm
import sign_library
import storage

logger = logging.getLogger(__name__)
_ref_lock = threading.Lock()
_ref_cache_sig: tuple = ()
_ref_vectors_cache: dict[str, list[np.ndarray]] = {}

# Metadata for signs that have verified recorded 21-point landmark reference poses
_SIGN_CATALOG_METADATA: dict[str, dict] = {
    "HELLO": {
        "category": "Greetings",
        "meaning": "Polite greeting or welcome.",
        "usage": "Used when meeting someone or starting a conversation.",
        "guide": "Raise your open dominant hand near shoulder/temple height with fingers relaxed and extended outward.",
    },
    "THANK YOU": {
        "category": "Greetings",
        "meaning": "Expressing gratitude.",
        "usage": "Used after receiving help, information, or service.",
        "guide": "Hold fingers gently extended together near chin level and move outward toward the listener.",
    },
    "PLEASE": {
        "category": "Greetings",
        "meaning": "Polite request marker.",
        "usage": "Added at the end of a request in ISL sentences.",
        "guide": "Keep your palm flat and fingers together in front of your chest in a gentle polite posture.",
    },
    "SORRY": {
        "category": "Greetings",
        "meaning": "Apology or polite pardon.",
        "usage": "Used to apologize or politely get attention.",
        "guide": "Form a closed fist with your thumb resting neatly across the curled fingers near chest level.",
    },
    "YES": {
        "category": "Daily Needs",
        "meaning": "Affirmation or agreement.",
        "usage": "Used to confirm understanding or answer affirmatively.",
        "guide": "Hold a compact closed fist upright and steady in front of the camera.",
    },
    "NO": {
        "category": "Daily Needs",
        "meaning": "Negation or refusal.",
        "usage": "Placed at the end of ISL clauses to negate an action or express 'no'.",
        "guide": "Extend index and middle fingers toward the thumb in a crisp pinching/closing shape.",
    },
    "MY": {
        "category": "Daily Needs",
        "meaning": "First-person possessive pronoun ('my / mine').",
        "usage": "Used before nouns such as 'MY NAME'.",
        "guide": "Hold an open flat palm facing inward toward your chest.",
    },
    "NAME": {
        "category": "Daily Needs",
        "meaning": "Refers to a person's name or identity.",
        "usage": "Commonly signed in 'MY NAME ...' or 'YOUR NAME WHAT?'.",
        "guide": "Extend index and middle fingers together while curling ring and pinky fingers cleanly.",
    },
    "IS": {
        "category": "Daily Needs",
        "meaning": "Project-trained link token ('is').",
        "usage": "Recorded in the local project dataset for simple identification sentences.",
        "guide": "Extend the pinky finger upright while keeping the remaining fingers curled softly into the palm.",
    },
    "WATER": {
        "category": "Food and Drink",
        "meaning": "Drinking water.",
        "usage": "Used for hydration requests such as 'ME WATER PLEASE'.",
        "guide": "Extend index, middle, and ring fingers upright in a clean three-finger shape while thumb holds pinky.",
    },
    "EAT": {
        "category": "Food and Drink",
        "meaning": "Food or the act of eating.",
        "usage": "Used when asking about meals or expressing hunger.",
        "guide": "Bring all fingertips together toward your thumb tip in a bunched 'O' shape oriented toward the mouth.",
    },
    "HELP": {
        "category": "Emergency Communication",
        "meaning": "Requesting assistance or urgent aid.",
        "usage": "Used in both everyday requests and emergency situations.",
        "guide": "Keep a firm thumbs-up / closed-hand posture clearly visible at chest height.",
    },
}

_CATEGORY_ORDER = [
    {
        "id": "Greetings",
        "title": "Greetings",
        "description": "Essential polite openings, gratitude, and apologies.",
        "verified_note": None,
    },
    {
        "id": "Daily Needs",
        "title": "Daily Needs",
        "description": "Everyday responses and personal identification signs.",
        "verified_note": None,
    },
    {
        "id": "Food and Drink",
        "title": "Food and Drink",
        "description": "Essential meal and hydration signs.",
        "verified_note": None,
    },
    {
        "id": "Emergency Communication",
        "title": "Emergency Communication",
        "description": "High-priority assistance and safety signs.",
        "verified_note": None,
    },
    {
        "id": "Numbers",
        "title": "Numbers",
        "description": "Numerical counting signs in ISL.",
        "verified_note": "No verified ISL number reference assets are stored in the dataset yet. You can record custom ISL numbers in Sign Trainer.",
    },
    {
        "id": "Alphabets and Fingerspelling",
        "title": "Alphabets and Fingerspelling",
        "description": "Two-handed Indian Sign Language (ISL) fingerspelling.",
        "verified_note": "Standard ISL uses two-handed fingerspelling. Existing A–Z samples in the dataset are one-handed ASL shapes and are intentionally NOT substituted as ISL.",
    },
    {
        "id": "Family",
        "title": "Family",
        "description": "Family relationship signs.",
        "verified_note": "No verified ISL family reference signs are stored in the dataset yet.",
    },
    {
        "id": "Emotions",
        "title": "Emotions",
        "description": "Feelings and emotional expression signs.",
        "verified_note": "No verified ISL emotion reference signs are stored in the dataset yet.",
    },
]

_FINGER_GROUPS = [
    ("Thumb", 4, 1),
    ("Index", 8, 5),
    ("Middle", 12, 9),
    ("Ring", 16, 13),
    ("Pinky", 20, 17),
]


def _finger_extension_ratios(vec63: np.ndarray) -> dict[str, float]:
    pts = vec63.reshape(21, 3)
    wrist = pts[0]
    ratios = {}
    for name, tip_idx, mcp_idx in _FINGER_GROUPS:
        tip_d = float(np.linalg.norm(pts[tip_idx] - wrist))
        mcp_d = float(np.linalg.norm(pts[mcp_idx] - wrist)) + 1e-6
        ratios[name] = tip_d / mcp_d
    return ratios


def invalidate_cache():
    global _ref_cache_sig
    with _ref_lock:
        _ref_cache_sig = ()
    sign_library.invalidate_cache()


def _refresh_reference_cache():
    global _ref_cache_sig, _ref_vectors_cache

    with _ref_lock:
        s_mtime = gm.SAMPLES_FILE.stat().st_mtime if gm.SAMPLES_FILE.exists() else 0.0
        c_mtime = cgm.LANDMARK_SAMPLES_FILE.stat().st_mtime if cgm.LANDMARK_SAMPLES_FILE.exists() else 0.0
        verified_lm = storage.get_verified_samples(modality="landmark")
        v_count = sum(len(v) for v in verified_lm.values())
        sig = (s_mtime, c_mtime, v_count)
        if sig == _ref_cache_sig:
            return

        cache: dict[str, list[np.ndarray]] = {}
        if gm.SAMPLES_FILE.exists():
            try:
                with open(gm.SAMPLES_FILE, encoding="utf-8") as f:
                    raw = json.load(f)
                for lbl, vec_list in raw.items():
                    norm_lbl = lbl.strip().upper()
                    for v in vec_list:
                        if len(v) == 63:
                            cache.setdefault(norm_lbl, []).append(np.asarray(v, dtype=np.float32))
            except Exception as e:
                logger.warning(f"Failed caching samples.json references: {e}")

        for lbl, records in verified_lm.items():
            norm_lbl = lbl.strip().upper()
            for r in records:
                vec = r.get("vector")
                if vec and len(vec) == 63:
                    cache.setdefault(norm_lbl, []).append(np.asarray(vec, dtype=np.float32))

        if cgm.LANDMARK_SAMPLES_FILE.exists():
            try:
                with open(cgm.LANDMARK_SAMPLES_FILE, encoding="utf-8") as f:
                    c_raw = json.load(f)
                for lbl, records in c_raw.items():
                    norm_lbl = lbl.strip().upper()
                    for r in records:
                        frames = r.get("frames") or []
                        if frames and len(frames[0]) == 63:
                            cache.setdefault(norm_lbl, []).append(np.asarray(frames[0], dtype=np.float32))
            except Exception as e:
                logger.warning(f"Failed caching custom landmark references: {e}")

        _ref_vectors_cache = cache
        _ref_cache_sig = sig


def _load_target_reference_vectors(target_sign: str) -> list[np.ndarray]:
    _refresh_reference_cache()
    with _ref_lock:
        return list(_ref_vectors_cache.get(target_sign.strip().upper(), []))


def get_curriculum() -> dict:
    """Return all categories populated strictly with signs that have verified reference poses."""
    sign_library._refresh_cache()
    word_poses = sign_library._word_poses

    categories_out = []
    used_signs = set()

    for cat_def in _CATEGORY_ORDER:
        cat_id = cat_def["id"]
        signs_in_cat = []

        for sign_label, meta in _SIGN_CATALOG_METADATA.items():
            if meta["category"] == cat_id and sign_label in word_poses:
                asset = word_poses[sign_label]
                signs_in_cat.append({
                    "label": sign_label,
                    "category": cat_id,
                    "meaning": meta["meaning"],
                    "usage": meta["usage"],
                    "guide": meta["guide"],
                    "frames": asset["frames"],
                    "gesture_type": asset["gesture_type"],
                    "sample_count": asset["sample_count"],
                    "source": asset["source"],
                })
                used_signs.add(sign_label)

        categories_out.append({
            "id": cat_id,
            "title": cat_def["title"],
            "description": cat_def["description"],
            "verified_available": len(signs_in_cat) > 0,
            "verified_note": cat_def["verified_note"],
            "signs": signs_in_cat,
        })

    # Include any newly trained custom ISL word signs outside the base 12-word catalog
    custom_signs = []
    for sign_label, asset in sorted(word_poses.items()):
        if sign_label not in used_signs:
            custom_signs.append({
                "label": sign_label,
                "category": "Custom Trained",
                "meaning": f"User-trained ISL sign '{sign_label}'.",
                "usage": "Available from your personal trained sign vocabulary.",
                "guide": "Reproduce the hand posture you recorded when training this custom sign.",
                "frames": asset["frames"],
                "gesture_type": asset["gesture_type"],
                "sample_count": asset["sample_count"],
                "source": asset["source"],
            })

    if custom_signs:
        categories_out.append({
            "id": "Custom Trained",
            "title": "Custom Trained Signs",
            "description": "Additional ISL signs trained directly from your samples.",
            "verified_available": True,
            "verified_note": None,
            "signs": custom_signs,
        })

    return {
        "dialect": "Indian Sign Language (ISL)",
        "categories": categories_out,
        "total_verified_signs": sum(len(c["signs"]) for c in categories_out),
    }


def evaluate_practice_attempt(
    target_sign: str,
    vector: list[float],
    user_id: str = "default",
    category: Optional[str] = None,
) -> dict:
    """
    Evaluate a user's practice attempt using BOTH:
    1. Existing classifier prediction & confidence
    2. Direct geometric 21-point pose alignment + finger-extension feedback
    Persists attempt & progress to SQLite.
    """
    norm_target = (target_sign or "").strip().upper()
    if not norm_target:
        raise ValueError("target_sign must not be empty.")

    arr = gm._validate_vector(vector)
    resolved_category = category or _SIGN_CATALOG_METADATA.get(norm_target, {}).get("category", "Custom Trained")

    # 1. Classifier evaluation
    cls_res = gm.classify_vector(vector)
    predicted_label = cls_res.get("label")
    confidence = float(cls_res.get("confidence", 0.0))

    # 2. Geometric pose similarity against recorded reference exemplars of target_sign
    ref_vecs = _load_target_reference_vectors(norm_target)
    if ref_vecs:
        arr_norm = arr / max(float(np.linalg.norm(arr)), 1e-8)
        ref_arr = np.stack(ref_vecs, axis=0)
        ref_norms = np.linalg.norm(ref_arr, axis=1, keepdims=True)
        ref_normed = ref_arr / np.maximum(ref_norms, 1e-8)
        sims = ref_normed @ arr_norm
        best_idx = int(np.argmax(sims))
        pose_similarity = max(0.0, min(1.0, float(sims[best_idx])))

        # Finger-level extension posture comparison against closest reference exemplar
        user_ratios = _finger_extension_ratios(arr)
        ref_ratios = _finger_extension_ratios(ref_arr[best_idx])
        finger_hints: list[str] = []
        for f_name, _, _ in _FINGER_GROUPS:
            diff = user_ratios[f_name] - ref_ratios[f_name]
            if diff < -0.35:
                finger_hints.append(f"Extend {f_name.lower()} finger slightly more")
            elif diff > 0.35:
                finger_hints.append(f"Curl {f_name.lower()} finger closer to palm")
    else:
        pose_similarity = 0.0
        finger_hints = ["No reference landmark exemplars found for geometric comparison."]

    # Require classifier match AND reasonable geometric pose alignment
    matched = bool(
        predicted_label == norm_target
        and confidence >= gm.CONFIDENCE_THRESHOLD
        and pose_similarity >= 0.65
    )

    if matched:
        feedback = (
            f"Recognized '{norm_target}' accurately! "
            f"Pose alignment: {round(pose_similarity * 100)}%, model confidence: {round(confidence * 100)}%."
        )
    else:
        parts = []
        if predicted_label and predicted_label != norm_target:
            parts.append(f"Model detected '{predicted_label}' ({round(confidence * 100)}%) instead of '{norm_target}'.")
        elif predicted_label is None:
            parts.append("Hand pose did not match a confident known sign yet.")
        if pose_similarity < 0.65:
            parts.append(f"Geometric pose alignment is low ({round(pose_similarity * 100)}%).")
        if finger_hints:
            parts.append("; ".join(finger_hints[:2]) + ".")
        feedback = " ".join(parts) or "Adjust your hand posture to match the reference pose and retry."

    progress = storage.record_practice_attempt(
        user_id=user_id,
        sign_label=norm_target,
        category=resolved_category,
        predicted_label=predicted_label,
        confidence=confidence,
        pose_similarity=pose_similarity,
        matched=matched,
        feedback=feedback,
    )

    return {
        "target_sign": norm_target,
        "category": resolved_category,
        "matched": matched,
        "predicted_label": predicted_label,
        "best_match": cls_res.get("best_match"),
        "confidence": round(confidence, 4),
        "pose_similarity": round(pose_similarity, 4),
        "finger_hints": finger_hints,
        "feedback": feedback,
        "progress": progress,
    }
