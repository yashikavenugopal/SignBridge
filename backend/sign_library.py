"""
sign_library.py — Authentic sign-language visual asset resolver for Speech-to-Sign.

Resolves sign-language glosses strictly against recorded visual assets in the project:
1. Recorded 21-point 3D MediaPipe hand poses in `backend/gesture_data/samples.json`
   (word signs + ASL A-Z fingerspelling poses).
2. Newly trained custom landmark gestures (static or dynamic sequences) in
   `backend/custom_gesture_data/landmark_samples.json`.

Strict honesty & dialect policy:
- Never invents random hand animations for unsupported words.
- Never silently substitutes ASL one-handed fingerspelling for ISL, BSL, or JSL.
- Explicitly marks unsupported signs with a clear reason.
"""

import json
import logging
import threading
from pathlib import Path
from typing import Optional

import numpy as np

import gesture_model as gm
import custom_gesture_model as cgm
import storage

logger = logging.getLogger(__name__)
_cache_lock = threading.Lock()

# In-memory medoid pose cache (rebuilt automatically when dataset mtimes change)
_cache_sig: tuple = ()
_word_poses: dict[str, dict] = {}
_asl_letter_poses: dict[str, dict] = {}


def _vector63_to_points21(vec: list[float]) -> list[list[float]]:
    arr = np.asarray(vec, dtype=np.float32).reshape(21, 3)
    return [[round(float(x), 5), round(float(y), 5), round(float(z), 5)] for x, y, z in arr]


def _compute_medoid_points(vectors: list[list[float]]) -> list[list[float]]:
    """Select the actual recorded sample closest to the cluster center (never synthetic)."""
    arr = np.asarray(vectors, dtype=np.float32)
    if len(arr) == 1:
        return _vector63_to_points21(arr[0].tolist())
    mean_vec = arr.mean(axis=0)
    dists = np.linalg.norm(arr - mean_vec, axis=1)
    best_idx = int(np.argmin(dists))
    return _vector63_to_points21(arr[best_idx].tolist())


def invalidate_cache():
    global _cache_sig
    with _cache_lock:
        _cache_sig = ()


def _refresh_cache():
    global _cache_sig, _word_poses, _asl_letter_poses

    with _cache_lock:
        s_mtime = gm.SAMPLES_FILE.stat().st_mtime if gm.SAMPLES_FILE.exists() else 0.0
        c_mtime = cgm.LANDMARK_SAMPLES_FILE.stat().st_mtime if cgm.LANDMARK_SAMPLES_FILE.exists() else 0.0
        verified_lm = storage.get_verified_samples(modality="landmark")
        v_count = sum(len(v) for v in verified_lm.values())
        sig = (s_mtime, c_mtime, v_count)
        if sig == _cache_sig:
            return

        word_poses: dict[str, dict] = {}
        asl_letters: dict[str, dict] = {}

        if gm.SAMPLES_FILE.exists():
            try:
                with open(gm.SAMPLES_FILE, encoding="utf-8") as f:
                    raw = json.load(f)
                for label, vecs in raw.items():
                    if not vecs:
                        continue
                    norm_lbl = label.strip().upper()
                    points = _compute_medoid_points(vecs)
                    entry = {
                        "label": norm_lbl,
                        "asset_type": "landmark_pose",
                        "gesture_type": "static",
                        "frames": [points],
                        "sample_count": len(vecs),
                        "source": "project_landmark_dataset",
                    }
                    if len(norm_lbl) == 1 and "A" <= norm_lbl <= "Z":
                        asl_letters[norm_lbl] = entry
                    else:
                        word_poses[norm_lbl] = entry
            except Exception as e:
                logger.warning(f"Failed loading base landmark poses for sign_library: {e}")

        for label, records in verified_lm.items():
            vecs = [r["vector"] for r in records if r.get("vector") and len(r["vector"]) == 63]
            if not vecs:
                continue
            norm_lbl = label.strip().upper()
            if norm_lbl not in word_poses and not (len(norm_lbl) == 1 and "A" <= norm_lbl <= "Z"):
                word_poses[norm_lbl] = {
                    "label": norm_lbl,
                    "asset_type": "landmark_pose",
                    "gesture_type": "static",
                    "frames": [_compute_medoid_points(vecs)],
                    "sample_count": len(vecs),
                    "source": "verified_correction_dataset",
                }

        # Merge custom trained landmark gestures (supports dynamic multi-frame sequences too)
        if cgm.LANDMARK_SAMPLES_FILE.exists():
            try:
                with open(cgm.LANDMARK_SAMPLES_FILE, encoding="utf-8") as f:
                    c_raw = json.load(f)
                for label, records in c_raw.items():
                    if not records:
                        continue
                    norm_lbl = label.strip().upper()
                    first_frames = records[0].get("frames", [])
                    if not first_frames:
                        continue
                    g_type = records[0].get("gesture_type", "static")
                    if g_type == "dynamic" and len(first_frames) >= 2:
                        frames_21 = [_vector63_to_points21(fr) for fr in first_frames]
                        asset_type = "landmark_sequence"
                    else:
                        all_single = [r["frames"][0] for r in records if r.get("frames")]
                        frames_21 = [_compute_medoid_points(all_single)]
                        asset_type = "landmark_pose"

                    entry = {
                        "label": norm_lbl,
                        "asset_type": asset_type,
                        "gesture_type": g_type,
                        "frames": frames_21,
                        "sample_count": len(records),
                        "source": "custom_landmark_dataset",
                    }
                    if len(norm_lbl) == 1 and "A" <= norm_lbl <= "Z":
                        asl_letters[norm_lbl] = entry
                    elif norm_lbl not in word_poses:
                        word_poses[norm_lbl] = entry
            except Exception as e:
                logger.warning(f"Failed loading custom landmark poses for sign_library: {e}")

        _word_poses = word_poses
        _asl_letter_poses = asl_letters
        _cache_sig = sig


def get_available_vocabulary(dialect: str = "Indian Sign Language (ISL)") -> dict:
    _refresh_cache()
    is_asl = "ASL" in dialect.upper() or "AMERICAN" in dialect.upper()
    return {
        "dialect": dialect,
        "word_signs": sorted(_word_poses.keys()),
        "asl_fingerspelling_letters": sorted(_asl_letter_poses.keys()) if is_asl else [],
        "fingerspelling_supported_in_dialect": is_asl,
        "notes": (
            "Word signs come from recorded 21-point MediaPipe hand poses in this project. "
            + (
                "Verified one-handed ASL A-Z fingerspelling is available for unsupported words."
                if is_asl
                else f"One-handed ASL fingerspelling is NOT substituted for {dialect}."
            )
        ),
    }


def resolve_gloss_sequence(
    glosses: list[str],
    dialect: str = "Indian Sign Language (ISL)",
    allow_fingerspelling: bool = True,
) -> list[dict]:
    """
    Map each linguistic gloss unit to an authentic visual sign asset or an
    explicit unsupported marker.
    """
    _refresh_cache()
    is_asl = "ASL" in dialect.upper() or "AMERICAN" in dialect.upper()
    sequence: list[dict] = []

    for raw_gloss in glosses:
        gloss = raw_gloss.strip().upper()
        if not gloss:
            continue

        # Direct recorded word sign match
        if gloss in _word_poses:
            asset = _word_poses[gloss]
            sequence.append({
                "gloss": gloss,
                "display_label": gloss,
                "status": "supported",
                "asset_type": asset["asset_type"],
                "gesture_type": asset["gesture_type"],
                "frames": asset["frames"],
                "source": asset["source"],
                "note": (
                    "Matched recorded project sign pose."
                    if is_asl
                    else f"Matched project-trained sign pose (local project vocabulary for {dialect})."
                ),
            })
            continue

        # Single-letter match (only valid as native fingerspelling in ASL)
        if len(gloss) == 1 and gloss in _asl_letter_poses:
            if is_asl:
                asset = _asl_letter_poses[gloss]
                sequence.append({
                    "gloss": gloss,
                    "display_label": gloss,
                    "status": "supported",
                    "asset_type": "landmark_pose",
                    "gesture_type": "static",
                    "frames": asset["frames"],
                    "source": asset["source"],
                    "note": "Verified ASL letter pose.",
                })
            else:
                sequence.append({
                    "gloss": gloss,
                    "display_label": gloss,
                    "status": "unsupported",
                    "asset_type": "none",
                    "frames": [],
                    "source": "none",
                    "note": f"No verified {dialect} sign asset for '{gloss}'; one-handed ASL letters are not substituted.",
                })
            continue

        # Fingerspelling fallback ONLY when dialect is ASL and allow_fingerspelling is enabled
        clean_letters = [ch for ch in gloss if "A" <= ch <= "Z"]
        if is_asl and allow_fingerspelling and clean_letters and all(ch in _asl_letter_poses for ch in clean_letters):
            letter_steps = []
            for ch in clean_letters:
                l_asset = _asl_letter_poses[ch]
                letter_steps.append({
                    "letter": ch,
                    "frames": l_asset["frames"],
                })
            sequence.append({
                "gloss": gloss,
                "display_label": f"{gloss} (Fingerspelled)",
                "status": "fingerspelled",
                "asset_type": "asl_fingerspelling",
                "gesture_type": "sequence",
                "letters": letter_steps,
                "frames": [step["frames"][0] for step in letter_steps],
                "source": "project_asl_letters",
                "note": f"No standalone word sign for '{gloss}'; fingerspelled letter-by-letter in ASL.",
            })
        else:
            reason = (
                f"No verified {dialect} visual sign asset for '{gloss}' in the project dataset."
                + (
                    " ASL one-handed fingerspelling is not substituted for this dialect."
                    if not is_asl
                    else ""
                )
            )
            sequence.append({
                "gloss": gloss,
                "display_label": gloss,
                "status": "unsupported",
                "asset_type": "none",
                "frames": [],
                "source": "none",
                "note": reason,
            })

    return sequence
