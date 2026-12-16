"""
custom_gesture_model.py — Expandable custom sign-language gesture training & inference.

Extends the existing SignBridgeAI backend without overwriting existing weights or datasets:
1. Image modality (static & dynamic):
   Reuses the pretrained Hugging Face ResNet18 sign-language backbone
   (`huzaifanasirrr/realtime-sign-language-translator`) loaded in `routes/fingerspell.py`
   and trains a dedicated PyTorch classification head (`custom_hf_model.pt`) using
   1024-d visual + motion embeddings ([mean_emb_512, delta_emb_512]).
2. Landmark modality (static & dynamic):
   Preserves the 63-float MediaPipe hand-landmark normalization format and trains a
   separate RandomForest pipeline (`custom_landmark_model.pkl`) on 126-d
   ([mean_vec_63, delta_vec_63]) features without touching `gesture_data/samples.json`
   or `gesture_data/model.pkl`.
"""

import io
import os
import re
import json
import uuid
import pickle
import logging
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from PIL import Image
from torchvision import transforms

logger = logging.getLogger(__name__)

# ── Persistence Paths (anchored to backend/, never depends on CWD) ─────────────
_BASE_DIR = Path(__file__).resolve().parent
CUSTOM_DATA_DIR = Path(
    os.getenv("CUSTOM_GESTURE_DATA_DIR", str(_BASE_DIR / "custom_gesture_data"))
)
CUSTOM_DATA_DIR.mkdir(parents=True, exist_ok=True)

IMAGE_SAMPLES_DIR = CUSTOM_DATA_DIR / "image_samples"
IMAGE_SAMPLES_DIR.mkdir(parents=True, exist_ok=True)

REGISTRY_FILE = CUSTOM_DATA_DIR / "registry.json"
IMAGE_MANIFEST_FILE = CUSTOM_DATA_DIR / "image_manifest.json"
LANDMARK_SAMPLES_FILE = CUSTOM_DATA_DIR / "landmark_samples.json"
CUSTOM_HF_MODEL_FILE = CUSTOM_DATA_DIR / "custom_hf_model.pt"
CUSTOM_LANDMARK_MODEL_FILE = CUSTOM_DATA_DIR / "custom_landmark_model.pkl"

MIN_SAMPLES_PER_CLASS = int(os.getenv("CUSTOM_GESTURE_MIN_SAMPLES", "5"))
CUSTOM_HF_CONFIDENCE_THRESHOLD = float(os.getenv("CUSTOM_HF_CONFIDENCE_THRESHOLD", "0.55"))
CUSTOM_LANDMARK_CONFIDENCE_THRESHOLD = float(os.getenv("CUSTOM_LANDMARK_CONFIDENCE_THRESHOLD", "0.50"))
MIN_DYNAMIC_FRAMES = 2
MAX_DYNAMIC_FRAMES = 60

_LABEL_PATTERN = re.compile(r"^[A-Z0-9][A-Z0-9 _\-]{0,47}$")

# Label-preserving training augmentations (no horizontal flip since handedness matters)
_TRAIN_AUGMENT = transforms.Compose([
    transforms.ColorJitter(brightness=0.15, contrast=0.15, saturation=0.10),
    transforms.RandomAffine(degrees=6, translate=(0.04, 0.04), scale=(0.95, 1.05)),
])

_lock = threading.Lock()


# ── Custom PyTorch Classification Head on HF ResNet18 Features ────────────────
class CustomHFGestureHead(nn.Module):
    """Lightweight neural head trained over frozen HF ResNet18 visual embeddings."""

    def __init__(self, input_dim: int = 1024, hidden_dim: int = 256, num_classes: int = 2):
        super().__init__()
        self.net = nn.Sequential(
            nn.Linear(input_dim, hidden_dim),
            nn.LayerNorm(hidden_dim),
            nn.ReLU(),
            nn.Dropout(0.30),
            nn.Linear(hidden_dim, num_classes),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.net(x)


# ── In-Memory State (loaded once at startup) ──────────────────────────────────
_registry: dict[str, dict] = {}
_image_manifest: dict[str, list[dict]] = {}
_landmark_samples: dict[str, list[dict]] = {}

_custom_hf_model: Optional[CustomHFGestureHead] = None
_custom_hf_meta: dict = {}

_custom_landmark_model = None
_custom_landmark_meta: dict = {}

_training_status: dict = {
    "state": "idle",  # idle | training | trained | failed
    "modality": None,
    "started_at": None,
    "finished_at": None,
    "error": None,
    "last_result": None,
}


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _normalize_label(raw: str) -> str:
    label = (raw or "").strip().upper()
    if not label or not _LABEL_PATTERN.match(label):
        raise ValueError(
            "Invalid gesture label. Use 1-48 uppercase letters, digits, spaces, '_' or '-'."
        )
    return label


def _safe_dir_name(label: str) -> str:
    return re.sub(r"[^A-Z0-9_\-]", "_", label)


def _atomic_write_json(path: Path, payload: dict):
    tmp = path.with_suffix(".tmp")
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2)
    tmp.replace(path)


def _load_state():
    """Load persisted registry, sample manifests, and trained custom models at startup."""
    global _registry, _image_manifest, _landmark_samples
    global _custom_hf_model, _custom_hf_meta
    global _custom_landmark_model, _custom_landmark_meta

    if REGISTRY_FILE.exists():
        try:
            with open(REGISTRY_FILE, encoding="utf-8") as f:
                _registry = json.load(f)
        except Exception as e:
            logger.warning(f"Failed to load custom gesture registry: {e}")

    if IMAGE_MANIFEST_FILE.exists():
        try:
            with open(IMAGE_MANIFEST_FILE, encoding="utf-8") as f:
                _image_manifest = json.load(f)
        except Exception as e:
            logger.warning(f"Failed to load custom image manifest: {e}")

    if LANDMARK_SAMPLES_FILE.exists():
        try:
            with open(LANDMARK_SAMPLES_FILE, encoding="utf-8") as f:
                _landmark_samples = json.load(f)
        except Exception as e:
            logger.warning(f"Failed to load custom landmark samples: {e}")

    if CUSTOM_HF_MODEL_FILE.exists():
        try:
            ckpt = torch.load(CUSTOM_HF_MODEL_FILE, map_location="cpu", weights_only=False)
            classes = ckpt["classes"]
            head = CustomHFGestureHead(
                input_dim=int(ckpt.get("input_dim", 1024)),
                hidden_dim=int(ckpt.get("hidden_dim", 256)),
                num_classes=len(classes),
            )
            head.load_state_dict(ckpt["state_dict"])
            head.eval()
            _custom_hf_model = head
            _custom_hf_meta = {
                "classes": classes,
                "gesture_types": ckpt.get("gesture_types", {}),
                "centroids": ckpt.get("centroids", {}),
                "centroid_thresholds": ckpt.get("centroid_thresholds", {}),
                "metrics": ckpt.get("metrics", {}),
                "confidence_threshold": float(
                    ckpt.get("confidence_threshold", CUSTOM_HF_CONFIDENCE_THRESHOLD)
                ),
                "trained_at": ckpt.get("trained_at"),
                "backbone_repo": ckpt.get(
                    "backbone_repo", "huzaifanasirrr/realtime-sign-language-translator"
                ),
            }
            _training_status["state"] = "trained"
            logger.info(f"Loaded custom HF gesture model covering classes: {classes}")
        except Exception as e:
            logger.warning(f"Failed to load custom HF gesture model: {e}")

    if CUSTOM_LANDMARK_MODEL_FILE.exists():
        try:
            with open(CUSTOM_LANDMARK_MODEL_FILE, "rb") as f:
                payload = pickle.load(f)
            _custom_landmark_model = payload["model"]
            _custom_landmark_meta = {
                "classes": payload["classes"],
                "gesture_types": payload.get("gesture_types", {}),
                "feature_dim": int(payload.get("feature_dim", getattr(_custom_landmark_model, "n_features_in_", 140))),
                "class_normed_samples": payload.get("class_normed_samples", {}),
                "nn_thresholds": payload.get("nn_thresholds", {}),
                "metrics": payload.get("metrics", {}),
                "confidence_threshold": float(
                    payload.get("confidence_threshold", CUSTOM_LANDMARK_CONFIDENCE_THRESHOLD)
                ),
                "trained_at": payload.get("trained_at"),
            }
            if _training_status["state"] == "idle":
                _training_status["state"] = "trained"
            logger.info(
                f"Loaded custom landmark gesture model covering classes: {payload['classes']}"
            )
        except Exception as e:
            logger.warning(f"Failed to load custom landmark model: {e}")


_load_state()


def reload_saved_models() -> dict:
    """Explicitly reload persisted models from disk (useful for startup/verification)."""
    with _lock:
        _load_state()
    return get_training_status()


# ── Registry Management ───────────────────────────────────────────────────────
def add_gesture(
    label: str,
    gesture_type: str = "static",
    modality: str = "image",
    description: str = "",
) -> dict:
    """Register a new custom gesture label with its type and modality."""
    norm_label = _normalize_label(label)
    g_type = (gesture_type or "static").strip().lower()
    mod = (modality or "image").strip().lower()

    if g_type not in ("static", "dynamic"):
        raise ValueError("gesture_type must be 'static' or 'dynamic'.")
    if mod not in ("image", "landmark"):
        raise ValueError("modality must be 'image' or 'landmark'.")

    with _lock:
        if norm_label in _registry:
            raise ValueError(f"Gesture '{norm_label}' is already registered.")

        entry = {
            "label": norm_label,
            "gesture_type": g_type,
            "modality": mod,
            "description": (description or "").strip(),
            "created_at": _now_iso(),
        }
        _registry[norm_label] = entry
        _atomic_write_json(REGISTRY_FILE, _registry)

    return entry


# ── Sample Ingestion & Preprocessing Validation ───────────────────────────────
def _decode_and_validate_image(image_bytes: bytes) -> Image.Image:
    if not image_bytes:
        raise ValueError("Empty image payload.")
    try:
        img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    except Exception as e:
        raise ValueError(f"Invalid or corrupted image data: {e}") from e

    w, h = img.size
    if w < 16 or h < 16:
        raise ValueError(f"Image resolution too small ({w}x{h}); minimum is 16x16.")
    return img


def add_image_sample(
    label: str,
    frames_bytes: list[bytes],
    split: str = "auto",
) -> dict:
    """Validate, preprocess, and store one static or dynamic image sample for a registered label."""
    norm_label = _normalize_label(label)
    norm_split = (split or "auto").strip().lower()
    if norm_split not in ("auto", "train", "val"):
        raise ValueError("split must be 'auto', 'train', or 'val'.")

    with _lock:
        reg = _registry.get(norm_label)
        if not reg:
            raise KeyError(
                f"Gesture '{norm_label}' is not registered. Register it first via POST /custom-gestures."
            )
        if reg["modality"] != "image":
            raise ValueError(
                f"Gesture '{norm_label}' uses modality '{reg['modality']}', not 'image'."
            )

        g_type = reg["gesture_type"]
        if g_type == "static" and len(frames_bytes) != 1:
            raise ValueError(
                f"Static gesture '{norm_label}' requires exactly 1 image frame, got {len(frames_bytes)}."
            )
        if g_type == "dynamic" and not (MIN_DYNAMIC_FRAMES <= len(frames_bytes) <= MAX_DYNAMIC_FRAMES):
            raise ValueError(
                f"Dynamic gesture '{norm_label}' requires {MIN_DYNAMIC_FRAMES}-{MAX_DYNAMIC_FRAMES} frames, "
                f"got {len(frames_bytes)}."
            )

    decoded_imgs = [_decode_and_validate_image(b) for b in frames_bytes]

    sample_id = uuid.uuid4().hex[:12]
    label_dir = IMAGE_SAMPLES_DIR / _safe_dir_name(norm_label)
    label_dir.mkdir(parents=True, exist_ok=True)

    saved_paths: list[str] = []
    for idx, img in enumerate(decoded_imgs):
        frame_path = label_dir / f"{sample_id}_f{idx:02d}.jpg"
        # Standardize stored frame cleanly without distorting aspect ratio unnecessarily
        img.save(frame_path, format="JPEG", quality=92)
        saved_paths.append(str(frame_path.relative_to(CUSTOM_DATA_DIR)))

    record = {
        "id": sample_id,
        "paths": saved_paths,
        "gesture_type": g_type,
        "num_frames": len(saved_paths),
        "split": norm_split,
        "created_at": _now_iso(),
    }

    with _lock:
        _image_manifest.setdefault(norm_label, []).append(record)
        _atomic_write_json(IMAGE_MANIFEST_FILE, _image_manifest)
        count = len(_image_manifest[norm_label])

    return {
        "label": norm_label,
        "sample_id": sample_id,
        "modality": "image",
        "gesture_type": g_type,
        "num_frames": len(saved_paths),
        "split": norm_split,
        "total_samples_for_label": count,
    }


def _validate_landmark_frames(frames: list[list[float]]) -> list[list[float]]:
    validated: list[list[float]] = []
    for frame in frames:
        if not isinstance(frame, (list, tuple)) or len(frame) != 63:
            raise ValueError(
                f"Each landmark frame must be a list of 63 floats, got {len(frame) if isinstance(frame, (list, tuple)) else type(frame).__name__}."
            )
        arr = np.asarray(frame, dtype=np.float32)
        if not np.all(np.isfinite(arr)):
            raise ValueError("Landmark vector contains NaN or infinite values.")
        validated.append([float(x) for x in arr])
    return validated


def add_landmark_sample(
    label: str,
    frames: list[list[float]],
    split: str = "auto",
) -> dict:
    """Validate and store a static (1x63) or dynamic (Tx63) MediaPipe landmark sample."""
    norm_label = _normalize_label(label)
    norm_split = (split or "auto").strip().lower()
    if norm_split not in ("auto", "train", "val"):
        raise ValueError("split must be 'auto', 'train', or 'val'.")

    with _lock:
        reg = _registry.get(norm_label)
        if not reg:
            raise KeyError(
                f"Gesture '{norm_label}' is not registered. Register it first via POST /custom-gestures."
            )
        if reg["modality"] != "landmark":
            raise ValueError(
                f"Gesture '{norm_label}' uses modality '{reg['modality']}', not 'landmark'."
            )
        g_type = reg["gesture_type"]

    if g_type == "static" and len(frames) != 1:
        raise ValueError(
            f"Static landmark gesture '{norm_label}' requires 1 vector (63 floats), got {len(frames)}."
        )
    if g_type == "dynamic" and not (MIN_DYNAMIC_FRAMES <= len(frames) <= MAX_DYNAMIC_FRAMES):
        raise ValueError(
            f"Dynamic landmark gesture '{norm_label}' requires {MIN_DYNAMIC_FRAMES}-{MAX_DYNAMIC_FRAMES} frames, "
            f"got {len(frames)}."
        )

    clean_frames = _validate_landmark_frames(frames)
    sample_id = uuid.uuid4().hex[:12]
    record = {
        "id": sample_id,
        "frames": clean_frames,
        "gesture_type": g_type,
        "num_frames": len(clean_frames),
        "split": norm_split,
        "created_at": _now_iso(),
    }

    with _lock:
        _landmark_samples.setdefault(norm_label, []).append(record)
        _atomic_write_json(LANDMARK_SAMPLES_FILE, _landmark_samples)
        count = len(_landmark_samples[norm_label])

    return {
        "label": norm_label,
        "sample_id": sample_id,
        "modality": "landmark",
        "gesture_type": g_type,
        "num_frames": len(clean_frames),
        "split": norm_split,
        "total_samples_for_label": count,
    }


# ── Feature Extraction Helpers ────────────────────────────────────────────────
def _extract_hf_sequence_feature(
    pil_frames: list[Image.Image],
    augment: bool = False,
) -> tuple[torch.Tensor, torch.Tensor]:
    """
    Compute (1024-d combined feature, 512-d normalized mean embedding) using the
    shared pretrained ResNet18 backbone from `routes.fingerspell`.
    """
    from routes.fingerspell import extract_embedding_from_pil

    embs: list[torch.Tensor] = []
    for img in pil_frames:
        processed = _TRAIN_AUGMENT(img) if augment else img
        emb = extract_embedding_from_pil(processed).float()
        emb = F.normalize(emb, p=2, dim=0)
        embs.append(emb)

    stacked = torch.stack(embs, dim=0)  # (T, 512)
    mean_emb = F.normalize(stacked.mean(dim=0), p=2, dim=0)
    if len(embs) >= 2:
        delta_emb = embs[-1] - embs[0]
    else:
        delta_emb = torch.zeros_like(mean_emb)

    combined = torch.cat([mean_emb, delta_emb], dim=0)  # (1024,)
    return combined, mean_emb


def _extract_landmark_feature(frames: list[list[float]], feature_dim: int = 224) -> np.ndarray:
    """
    Extract deterministic landmark features for static & dynamic sequences:
    - 224-d (default): [mean_vec(63), mid_delta(63), full_delta(63), path_motion(21), geom_mean(14)]
      Captures round-trip trajectories (A->B->A) and per-joint motion energy.
    - 140-d (legacy fallback): [mean_vec(63), full_delta(63), geom_mean(14)]
    """
    from gesture_model import _featurize_63_to_77
    arr = np.asarray(frames, dtype=np.float32)  # (T, 63)
    mean_vec = arr.mean(axis=0)
    full_delta = arr[-1] - arr[0] if len(arr) >= 2 else np.zeros(63, dtype=np.float32)
    geom_mean = _featurize_63_to_77(mean_vec)[0, 63:]  # 14 rotation/scale-invariant features
    if feature_dim == 140:
        return np.concatenate([mean_vec, full_delta, geom_mean], axis=0)
    if len(arr) >= 2:
        mid_delta = arr[len(arr) // 2] - arr[0]
        diffs = np.diff(arr, axis=0).reshape(-1, 21, 3)
        path_motion = np.linalg.norm(diffs, axis=2).mean(axis=0).astype(np.float32)
    else:
        mid_delta = np.zeros(63, dtype=np.float32)
        path_motion = np.zeros(21, dtype=np.float32)
    return np.concatenate([mean_vec, mid_delta, full_delta, path_motion, geom_mean], axis=0)  # (224,)


def _stratified_split(records: list[dict], val_split: float, seed: int = 42) -> tuple[list[dict], list[dict]]:
    """Split records respecting explicit train/val labels while guaranteeing >=1 val sample when possible."""
    train_recs = [r for r in records if r.get("split") == "train"]
    val_recs = [r for r in records if r.get("split") == "val"]
    auto_recs = [r for r in records if r.get("split", "auto") == "auto"]

    if auto_recs:
        rng = np.random.default_rng(seed)
        indices = rng.permutation(len(auto_recs))
        n_val_needed = max(0, round(len(records) * val_split) - len(val_recs))
        if len(val_recs) == 0 and len(auto_recs) >= 2:
            n_val_needed = max(1, n_val_needed)
        n_val_needed = min(n_val_needed, max(0, len(auto_recs) - 1))

        val_idx = set(indices[:n_val_needed].tolist())
        for i, rec in enumerate(auto_recs):
            if i in val_idx:
                val_recs.append(rec)
            else:
                train_recs.append(rec)

    if not train_recs and val_recs:
        train_recs.append(val_recs.pop())
    if not val_recs and len(train_recs) >= 2:
        val_recs.append(train_recs.pop())

    return train_recs, val_recs


# ── Training Procedures ───────────────────────────────────────────────────────
def _train_hf_image_model(
    epochs: int = 35,
    learning_rate: float = 1e-3,
    val_split: float = 0.2,
    augment_copies: int = 2,
) -> dict:
    global _custom_hf_model, _custom_hf_meta

    with _lock:
        registered_image_labels = sorted(
            lbl for lbl, info in _registry.items() if info["modality"] == "image"
        )
        manifest_snapshot = {
            lbl: list(_image_manifest.get(lbl, [])) for lbl in registered_image_labels
        }
        gesture_types = {lbl: _registry[lbl]["gesture_type"] for lbl in registered_image_labels}

    # Only include labels that have samples, or validate all registered image labels
    labels_with_samples = [lbl for lbl, recs in manifest_snapshot.items() if len(recs) > 0]
    if len(labels_with_samples) < 2:
        raise ValueError(
            f"Need at least 2 distinct image gestures with samples to train. "
            f"Currently have: {labels_with_samples or 'none'}"
        )

    thin = {
        lbl: len(manifest_snapshot[lbl])
        for lbl in labels_with_samples
        if len(manifest_snapshot[lbl]) < MIN_SAMPLES_PER_CLASS
    }
    if thin:
        raise ValueError(
            f"Each gesture needs at least {MIN_SAMPLES_PER_CLASS} samples before training: {thin}"
        )

    classes = sorted(labels_with_samples)
    class_to_idx = {c: i for i, c in enumerate(classes)}
    id_to_class = {i: c for c, i in class_to_idx.items()}

    train_X_list, train_y_list = [], []
    val_X_list, val_y_list = [], []
    per_class_clean_embs: dict[str, list[torch.Tensor]] = {c: [] for c in classes}
    split_counts: dict[str, dict[str, int]] = {}

    for lbl in classes:
        c_idx = class_to_idx[lbl]
        train_recs, val_recs = _stratified_split(manifest_snapshot[lbl], val_split=val_split)
        split_counts[lbl] = {"train": len(train_recs), "val": len(val_recs)}

        for rec in train_recs:
            imgs = [Image.open(CUSTOM_DATA_DIR / p).convert("RGB") for p in rec["paths"]]
            feat, mean_emb = _extract_hf_sequence_feature(imgs, augment=False)
            train_X_list.append(feat)
            train_y_list.append(c_idx)
            per_class_clean_embs[lbl].append(mean_emb)

            for _ in range(max(0, augment_copies)):
                aug_feat, _ = _extract_hf_sequence_feature(imgs, augment=True)
                train_X_list.append(aug_feat)
                train_y_list.append(c_idx)

        for rec in val_recs:
            imgs = [Image.open(CUSTOM_DATA_DIR / p).convert("RGB") for p in rec["paths"]]
            feat, _ = _extract_hf_sequence_feature(imgs, augment=False)
            val_X_list.append(feat)
            val_y_list.append(c_idx)

    X_train = torch.stack(train_X_list, dim=0)
    y_train = torch.tensor(train_y_list, dtype=torch.long)
    X_val = torch.stack(val_X_list, dim=0)
    y_val = torch.tensor(val_y_list, dtype=torch.long)

    # Deterministic initialization
    torch.manual_seed(42)
    head = CustomHFGestureHead(input_dim=X_train.shape[1], hidden_dim=256, num_classes=len(classes))
    optimizer = torch.optim.AdamW(head.parameters(), lr=learning_rate, weight_decay=1e-4)
    criterion = nn.CrossEntropyLoss()

    best_state = None
    best_score = (-1.0, float("inf"))  # (val_acc, -val_loss)
    best_val_loss = 0.0
    best_val_acc = 0.0
    best_train_acc = 0.0

    for _epoch in range(max(5, epochs)):
        head.train()
        perm = torch.randperm(X_train.size(0))
        xb = X_train[perm]
        yb = y_train[perm]

        optimizer.zero_grad()
        logits = head(xb)
        loss = criterion(logits, yb)
        loss.backward()
        optimizer.step()

        head.eval()
        with torch.no_grad():
            tr_preds = head(X_train).argmax(dim=1)
            tr_acc = float((tr_preds == y_train).float().mean().item())

            val_logits = head(X_val)
            val_loss = float(criterion(val_logits, y_val).item())
            val_preds = val_logits.argmax(dim=1)
            val_acc = float((val_preds == y_val).float().mean().item())

        score = (val_acc, -val_loss)
        if score > best_score:
            best_score = score
            best_state = {k: v.detach().cpu().clone() for k, v in head.state_dict().items()}
            best_val_loss = val_loss
            best_val_acc = val_acc
            best_train_acc = tr_acc

    assert best_state is not None
    head.load_state_dict(best_state)
    head.eval()

    # Compute per-class validation accuracy & normalized embedding centroids for unknown gating
    with torch.no_grad():
        final_val_preds = head(X_val).argmax(dim=1).numpy()
    y_val_np = y_val.numpy()

    per_class_metrics: dict[str, dict] = {}
    centroids: dict[str, list[float]] = {}
    centroid_thresholds: dict[str, float] = {}

    for lbl in classes:
        idx = class_to_idx[lbl]
        mask = y_val_np == idx
        val_total = int(mask.sum())
        val_correct = int((final_val_preds[mask] == idx).sum()) if val_total > 0 else 0
        per_class_metrics[lbl] = {
            "train_samples": split_counts[lbl]["train"],
            "val_samples": split_counts[lbl]["val"],
            "val_correct": val_correct,
            "val_accuracy": round(val_correct / val_total, 4) if val_total > 0 else None,
        }

        stacked_embs = torch.stack(per_class_clean_embs[lbl], dim=0)
        centroid = F.normalize(stacked_embs.mean(dim=0), p=2, dim=0)
        sims = torch.mv(stacked_embs, centroid)
        min_sim = float(sims.min().item())
        centroids[lbl] = [round(float(x), 6) for x in centroid.tolist()]
        centroid_thresholds[lbl] = round(max(0.35, min_sim - 0.15), 4)

    metrics = {
        "train_samples_raw": sum(split_counts[c]["train"] for c in classes),
        "train_samples_augmented": int(X_train.size(0)),
        "val_samples": int(X_val.size(0)),
        "train_accuracy": round(best_train_acc, 4),
        "val_accuracy": round(best_val_acc, 4),
        "val_loss": round(best_val_loss, 4),
        "epochs": epochs,
        "per_class": per_class_metrics,
    }

    trained_at = _now_iso()
    ckpt_payload = {
        "state_dict": best_state,
        "classes": classes,
        "class_to_id": class_to_idx,
        "id_to_class": id_to_class,
        "gesture_types": {c: gesture_types[c] for c in classes},
        "centroids": centroids,
        "centroid_thresholds": centroid_thresholds,
        "input_dim": int(X_train.shape[1]),
        "hidden_dim": 256,
        "metrics": metrics,
        "confidence_threshold": CUSTOM_HF_CONFIDENCE_THRESHOLD,
        "trained_at": trained_at,
        "backbone_repo": "huzaifanasirrr/realtime-sign-language-translator",
    }

    tmp_model_path = CUSTOM_HF_MODEL_FILE.with_suffix(".pt.tmp")
    torch.save(ckpt_payload, tmp_model_path)
    tmp_model_path.replace(CUSTOM_HF_MODEL_FILE)

    _atomic_write_json(
        CUSTOM_DATA_DIR / "hf_metadata.json",
        {
            "classes": classes,
            "class_to_id": class_to_idx,
            "gesture_types": ckpt_payload["gesture_types"],
            "metrics": metrics,
            "centroid_thresholds": centroid_thresholds,
            "trained_at": trained_at,
            "backbone_repo": ckpt_payload["backbone_repo"],
        },
    )

    with _lock:
        _custom_hf_model = head
        _custom_hf_meta = {
            "classes": classes,
            "gesture_types": ckpt_payload["gesture_types"],
            "centroids": centroids,
            "centroid_thresholds": centroid_thresholds,
            "metrics": metrics,
            "confidence_threshold": CUSTOM_HF_CONFIDENCE_THRESHOLD,
            "trained_at": trained_at,
            "backbone_repo": ckpt_payload["backbone_repo"],
        }

    logger.info(
        f"Custom HF gesture model trained: classes={classes}, "
        f"val_acc={metrics['val_accuracy']}, val_loss={metrics['val_loss']}"
    )

    return {
        "status": "trained",
        "modality": "image",
        "backbone": "huzaifanasirrr/realtime-sign-language-translator (ResNet18)",
        "model_path": str(CUSTOM_HF_MODEL_FILE),
        "classes": classes,
        "gesture_types": ckpt_payload["gesture_types"],
        "metrics": metrics,
        "trained_at": trained_at,
    }


def _train_landmark_model(val_split: float = 0.2) -> dict:
    global _custom_landmark_model, _custom_landmark_meta

    with _lock:
        registered_lm_labels = sorted(
            lbl for lbl, info in _registry.items() if info["modality"] == "landmark"
        )
        samples_snapshot = {
            lbl: list(_landmark_samples.get(lbl, [])) for lbl in registered_lm_labels
        }
        gesture_types = {lbl: _registry[lbl]["gesture_type"] for lbl in registered_lm_labels}

    labels_with_samples = [lbl for lbl, recs in samples_snapshot.items() if len(recs) > 0]
    if len(labels_with_samples) < 2:
        raise ValueError(
            f"Need at least 2 distinct landmark gestures with samples to train. "
            f"Currently have: {labels_with_samples or 'none'}"
        )

    thin = {
        lbl: len(samples_snapshot[lbl])
        for lbl in labels_with_samples
        if len(samples_snapshot[lbl]) < MIN_SAMPLES_PER_CLASS
    }
    if thin:
        raise ValueError(
            f"Each landmark gesture needs at least {MIN_SAMPLES_PER_CLASS} samples: {thin}"
        )

    classes = sorted(labels_with_samples)
    X_train_list, y_train_list = [], []
    X_val_list, y_val_list = [], []
    split_counts: dict[str, dict[str, int]] = {}

    for lbl in classes:
        train_recs, val_recs = _stratified_split(samples_snapshot[lbl], val_split=val_split)
        split_counts[lbl] = {"train": len(train_recs), "val": len(val_recs)}
        for rec in train_recs:
            X_train_list.append(_extract_landmark_feature(rec["frames"]))
            y_train_list.append(lbl)
        for rec in val_recs:
            X_val_list.append(_extract_landmark_feature(rec["frames"]))
            y_val_list.append(lbl)

    X_train = np.asarray(X_train_list, dtype=np.float32)
    y_train = np.asarray(y_train_list)
    X_val = np.asarray(X_val_list, dtype=np.float32)
    y_val = np.asarray(y_val_list)

    from sklearn.ensemble import ExtraTreesClassifier
    from sklearn.pipeline import Pipeline
    from sklearn.preprocessing import StandardScaler

    pipeline = Pipeline([
        ("scaler", StandardScaler()),
        ("clf", ExtraTreesClassifier(
            n_estimators=300,
            min_samples_leaf=1,
            class_weight="balanced",
            n_jobs=-1,
            random_state=42,
        )),
    ])
    pipeline.fit(X_train, y_train)

    tr_preds = pipeline.predict(X_train)
    val_preds = pipeline.predict(X_val)
    train_acc = float(np.mean(tr_preds == y_train))
    val_acc = float(np.mean(val_preds == y_val))

    per_class_metrics: dict[str, dict] = {}
    for lbl in classes:
        mask = y_val == lbl
        val_total = int(mask.sum())
        val_correct = int((val_preds[mask] == lbl).sum()) if val_total > 0 else 0
        per_class_metrics[lbl] = {
            "train_samples": split_counts[lbl]["train"],
            "val_samples": split_counts[lbl]["val"],
            "val_correct": val_correct,
            "val_accuracy": round(val_correct / val_total, 4) if val_total > 0 else None,
        }

    metrics = {
        "train_samples": int(len(X_train)),
        "val_samples": int(len(X_val)),
        "train_accuracy": round(train_acc, 4),
        "val_accuracy": round(val_acc, 4),
        "per_class": per_class_metrics,
    }

    # Fit deployed model on all custom samples after held-out evaluation
    full_X_list, full_y_list = [], []
    class_normed_samples: dict[str, np.ndarray] = {}
    nn_thresholds: dict[str, float] = {}
    for lbl in classes:
        cls_feats = []
        for rec in samples_snapshot[lbl]:
            fvec = _extract_landmark_feature(rec["frames"])
            full_X_list.append(fvec)
            full_y_list.append(lbl)
            cls_feats.append(fvec)
        mat = np.asarray(cls_feats, dtype=np.float32)
        norms = np.linalg.norm(mat, axis=1, keepdims=True)
        normed = (mat / np.maximum(norms, 1e-8)).astype(np.float32)
        class_normed_samples[lbl] = normed
        if len(normed) >= 2:
            sim_mat = normed @ normed.T
            np.fill_diagonal(sim_mat, -1.0)
            min_nn = float(sim_mat.max(axis=1).min())
        else:
            min_nn = 0.50
        nn_thresholds[lbl] = round(max(0.28, min_nn - 0.14), 4)

    deployed_pipe = Pipeline([
        ("scaler", StandardScaler()),
        ("clf", ExtraTreesClassifier(
            n_estimators=300,
            min_samples_leaf=1,
            class_weight="balanced",
            n_jobs=-1,
            random_state=42,
        )),
    ])
    deployed_pipe.fit(np.asarray(full_X_list, dtype=np.float32), np.asarray(full_y_list))

    trained_at = _now_iso()
    payload = {
        "model": deployed_pipe,
        "classes": classes,
        "gesture_types": {c: gesture_types[c] for c in classes},
        "feature_dim": 224,
        "class_normed_samples": class_normed_samples,
        "nn_thresholds": nn_thresholds,
        "metrics": metrics,
        "confidence_threshold": CUSTOM_LANDMARK_CONFIDENCE_THRESHOLD,
        "trained_at": trained_at,
    }

    tmp_path = CUSTOM_LANDMARK_MODEL_FILE.with_suffix(".pkl.tmp")
    with open(tmp_path, "wb") as f:
        pickle.dump(payload, f)
    tmp_path.replace(CUSTOM_LANDMARK_MODEL_FILE)

    with _lock:
        _custom_landmark_model = deployed_pipe
        _custom_landmark_meta = {
            "classes": classes,
            "gesture_types": payload["gesture_types"],
            "feature_dim": 224,
            "class_normed_samples": class_normed_samples,
            "nn_thresholds": nn_thresholds,
            "metrics": metrics,
            "confidence_threshold": CUSTOM_LANDMARK_CONFIDENCE_THRESHOLD,
            "trained_at": trained_at,
        }

    return {
        "status": "trained",
        "modality": "landmark",
        "model_path": str(CUSTOM_LANDMARK_MODEL_FILE),
        "classes": classes,
        "gesture_types": payload["gesture_types"],
        "metrics": metrics,
        "trained_at": trained_at,
    }


def train_custom_models(
    modality: str = "image",
    epochs: int = 35,
    learning_rate: float = 1e-3,
    val_split: float = 0.2,
    run_async: bool = False,
) -> dict:
    """Train custom image (HF ResNet18) and/or landmark gesture models."""
    mod = (modality or "image").strip().lower()
    if mod not in ("image", "landmark", "all"):
        raise ValueError("modality must be 'image', 'landmark', or 'all'.")

    def _execute() -> dict:
        with _lock:
            _training_status["state"] = "training"
            _training_status["modality"] = mod
            _training_status["started_at"] = _now_iso()
            _training_status["finished_at"] = None
            _training_status["error"] = None

        try:
            if mod == "image":
                res = _train_hf_image_model(epochs=epochs, learning_rate=learning_rate, val_split=val_split)
            elif mod == "landmark":
                res = _train_landmark_model(val_split=val_split)
            else:
                results = {}
                has_img = any(info["modality"] == "image" for info in _registry.values())
                has_lm = any(info["modality"] == "landmark" for info in _registry.values())
                if not has_img and not has_lm:
                    raise ValueError("No custom gestures registered yet.")
                if has_img:
                    results["image"] = _train_hf_image_model(
                        epochs=epochs, learning_rate=learning_rate, val_split=val_split
                    )
                if has_lm:
                    results["landmark"] = _train_landmark_model(val_split=val_split)
                res = {"status": "trained", "modality": "all", "results": results}

            with _lock:
                _training_status["state"] = "trained"
                _training_status["finished_at"] = _now_iso()
                _training_status["last_result"] = res
            return res
        except Exception as exc:
            with _lock:
                _training_status["state"] = "failed"
                _training_status["finished_at"] = _now_iso()
                _training_status["error"] = str(exc)
            raise

    if run_async:
        def _bg():
            try:
                _execute()
            except Exception as e:
                logger.warning(f"Async custom training failed: {e}")

        t = threading.Thread(target=_bg, daemon=True)
        t.start()
        return {
            "status": "training",
            "modality": mod,
            "message": "Custom gesture training started in background. Poll GET /custom-gestures/status.",
        }

    return _execute()


# ── Prediction & Integrated Pipeline ──────────────────────────────────────────
def has_trained_hf_model() -> bool:
    return _custom_hf_model is not None


def has_trained_landmark_model() -> bool:
    return _custom_landmark_model is not None


def predict_hf_from_embedding(emb_512: torch.Tensor) -> dict:
    """Predict a custom static HF gesture directly from a cached 512-d ResNet18 embedding (zero double forward pass)."""
    with _lock:
        head = _custom_hf_model
        meta = dict(_custom_hf_meta)

    if head is None:
        raise RuntimeError("No custom Hugging Face gesture model trained yet.")

    mean_emb = F.normalize(emb_512.detach().cpu().float(), p=2, dim=0)
    feat = torch.cat([mean_emb, torch.zeros_like(mean_emb)], dim=0)
    classes: list[str] = meta["classes"]
    threshold: float = meta["confidence_threshold"]
    centroids: dict = meta.get("centroids", {})
    centroid_thresholds: dict = meta.get("centroid_thresholds", {})

    with torch.no_grad():
        logits = head(feat.unsqueeze(0))
        probs = torch.softmax(logits, dim=1)[0]

    k = min(3, len(classes))
    top_vals, top_idxs = probs.topk(k)
    top3 = [[classes[i.item()], round(v.item(), 4)] for v, i in zip(top_vals, top_idxs)]

    best_idx = int(top_idxs[0].item())
    best_label = classes[best_idx]
    best_conf = round(float(top_vals[0].item()), 4)

    centroid_sim = None
    centroid_ok = True
    if best_label in centroids:
        c_vec = torch.tensor(centroids[best_label], dtype=torch.float32)
        centroid_sim = round(float(torch.dot(mean_emb, c_vec).item()), 4)
        min_sim = float(centroid_thresholds.get(best_label, 0.40))
        centroid_ok = centroid_sim >= min_sim

    conf_ok = best_conf >= threshold
    is_unknown = not (conf_ok and centroid_ok)
    predicted = None if is_unknown else best_label

    return {
        "label": predicted,
        "best_match": best_label,
        "confidence": best_conf,
        "threshold": threshold,
        "centroid_similarity": centroid_sim,
        "is_unknown": is_unknown,
        "gesture_type": meta.get("gesture_types", {}).get(best_label),
        "top3": top3,
        "source": "custom_hf",
    }


def predict_hf_from_pil_frames(pil_frames: list[Image.Image]) -> dict:
    """Predict a custom gesture from 1 (static) or N (dynamic) RGB PIL images using cached HF ResNet18."""
    with _lock:
        head = _custom_hf_model
        meta = dict(_custom_hf_meta)

    if head is None:
        raise RuntimeError("No custom Hugging Face gesture model trained yet.")

    feat, mean_emb = _extract_hf_sequence_feature(pil_frames, augment=False)
    classes: list[str] = meta["classes"]
    threshold: float = meta["confidence_threshold"]
    centroids: dict = meta.get("centroids", {})
    centroid_thresholds: dict = meta.get("centroid_thresholds", {})

    with torch.no_grad():
        logits = head(feat.unsqueeze(0))
        probs = torch.softmax(logits, dim=1)[0]

    k = min(3, len(classes))
    top_vals, top_idxs = probs.topk(k)
    top3 = [[classes[i.item()], round(v.item(), 4)] for v, i in zip(top_vals, top_idxs)]

    best_idx = int(top_idxs[0].item())
    best_label = classes[best_idx]
    best_conf = round(float(top_vals[0].item()), 4)

    # Out-of-distribution / unknown-gesture cosine similarity check
    centroid_sim = None
    centroid_ok = True
    if best_label in centroids:
        c_vec = torch.tensor(centroids[best_label], dtype=torch.float32)
        centroid_sim = round(float(torch.dot(mean_emb, c_vec).item()), 4)
        min_sim = float(centroid_thresholds.get(best_label, 0.40))
        centroid_ok = centroid_sim >= min_sim

    conf_ok = best_conf >= threshold
    is_unknown = not (conf_ok and centroid_ok)
    predicted = None if is_unknown else best_label

    return {
        "label": predicted,
        "best_match": best_label,
        "confidence": best_conf,
        "threshold": threshold,
        "centroid_similarity": centroid_sim,
        "is_unknown": is_unknown,
        "gesture_type": meta.get("gesture_types", {}).get(best_label),
        "top3": top3,
        "source": "custom_hf",
    }


def predict_hf_from_bytes(image_bytes: bytes) -> dict:
    img = _decode_and_validate_image(image_bytes)
    return predict_hf_from_pil_frames([img])


def predict_integrated_images(frames_bytes: list[bytes], mode: str = "integrated") -> dict:
    """
    Integrated image prediction combining the custom HF model and the original
    pretrained 26-class HF ResNet18 model without modifying or overwriting it.
    """
    from routes.fingerspell import _predict as predict_pretrained_az

    if not frames_bytes:
        raise ValueError("At least one image frame is required.")

    pil_frames = [_decode_and_validate_image(b) for b in frames_bytes]
    # Representative frame for single-frame pretrained A-Z evaluation
    rep_bytes = frames_bytes[len(frames_bytes) // 2]

    mode = (mode or "integrated").strip().lower()
    if mode not in ("integrated", "custom_only", "pretrained_only"):
        raise ValueError("mode must be 'integrated', 'custom_only', or 'pretrained_only'.")

    custom_res = None
    pretrained_res = None

    if mode in ("integrated", "custom_only") and has_trained_hf_model():
        custom_res = predict_hf_from_pil_frames(pil_frames)
    elif mode == "custom_only":
        raise RuntimeError("No custom Hugging Face gesture model trained yet.")

    if mode in ("integrated", "pretrained_only"):
        pretrained_res = predict_pretrained_az(rep_bytes)

    if mode == "custom_only":
        return {
            "label": custom_res["label"],
            "confidence": custom_res["confidence"],
            "is_unknown": custom_res["is_unknown"],
            "source": "custom_hf",
            "custom_prediction": custom_res,
        }

    if mode == "pretrained_only":
        is_unk = pretrained_res["letter"] is None
        return {
            "label": pretrained_res["letter"],
            "confidence": pretrained_res["confidence"],
            "is_unknown": is_unk,
            "source": "pretrained_hf",
            "pretrained_prediction": pretrained_res,
        }

    # Integrated mode: prefer confident custom gesture, otherwise confident pretrained A-Z
    if custom_res and not custom_res["is_unknown"]:
        if (
            pretrained_res
            and pretrained_res["letter"] is not None
            and len(pil_frames) == 1
            and pretrained_res["confidence"] > custom_res["confidence"] + 0.15
        ):
            chosen_label = pretrained_res["letter"]
            chosen_conf = pretrained_res["confidence"]
            chosen_source = "pretrained_hf"
        else:
            chosen_label = custom_res["label"]
            chosen_conf = custom_res["confidence"]
            chosen_source = "custom_hf"
    elif pretrained_res and pretrained_res["letter"] is not None:
        chosen_label = pretrained_res["letter"]
        chosen_conf = pretrained_res["confidence"]
        chosen_source = "pretrained_hf"
    else:
        chosen_label = None
        chosen_conf = max(
            custom_res["confidence"] if custom_res else 0.0,
            pretrained_res["confidence"] if pretrained_res else 0.0,
        )
        chosen_source = "unknown"

    return {
        "label": chosen_label,
        "confidence": chosen_conf,
        "is_unknown": chosen_label is None,
        "source": chosen_source,
        "custom_prediction": custom_res,
        "pretrained_prediction": pretrained_res,
    }


def predict_landmark_frames(frames: list[list[float]], mode: str = "integrated") -> dict:
    """Predict static or dynamic MediaPipe landmark gestures using custom and/or base landmark models."""
    clean_frames = _validate_landmark_frames(frames)
    mode = (mode or "integrated").strip().lower()
    if mode not in ("integrated", "custom_only", "pretrained_only"):
        raise ValueError("mode must be 'integrated', 'custom_only', or 'pretrained_only'.")

    custom_res = None
    base_res = None

    with _lock:
        lm_model = _custom_landmark_model
        lm_meta = dict(_custom_landmark_meta)

    if mode in ("integrated", "custom_only") and lm_model is not None:
        expected_dim = int(lm_meta.get("feature_dim", 140))
        feat = _extract_landmark_feature(clean_frames, feature_dim=expected_dim).reshape(1, -1)
        proba = lm_model.predict_proba(feat)[0]
        classes = [str(c) for c in lm_model.classes_]
        order = np.argsort(proba)[::-1]
        best_idx = int(order[0])
        best_conf = round(float(proba[best_idx]), 4)
        thresh = float(lm_meta.get("confidence_threshold", CUSTOM_LANDMARK_CONFIDENCE_THRESHOLD))
        best_match = classes[best_idx]

        # OOD nearest-neighbor check in feature space when available
        ood_ok = True
        nn_sim = None
        cls_normed = lm_meta.get("class_normed_samples", {})
        if best_match in cls_normed and len(cls_normed[best_match]) > 0:
            f_norm = float(np.linalg.norm(feat[0]))
            if f_norm > 1e-8:
                f_unit = (feat[0] / f_norm).astype(np.float32)
                nn_sim = round(float((cls_normed[best_match] @ f_unit).max()), 4)
                min_nn = float(lm_meta.get("nn_thresholds", {}).get(best_match, 0.30))
                ood_ok = nn_sim >= min_nn

        predicted = best_match if (best_conf >= thresh and ood_ok) else None
        custom_res = {
            "label": predicted,
            "best_match": best_match,
            "confidence": best_conf,
            "nn_similarity": nn_sim,
            "threshold": thresh,
            "is_unknown": predicted is None,
            "gesture_type": lm_meta.get("gesture_types", {}).get(best_match),
            "top3": [[classes[i], round(float(proba[i]), 4)] for i in order[:3]],
            "source": "custom_landmark",
        }
    elif mode == "custom_only":
        raise RuntimeError("No custom landmark gesture model trained yet.")

    if mode in ("integrated", "pretrained_only") and len(clean_frames) == 1:
        import gesture_model as base_gm
        try:
            base_res = base_gm.classify_vector(clean_frames[0])
            base_res["source"] = "base_landmark"
        except RuntimeError:
            base_res = None

    if mode == "custom_only":
        return {
            "label": custom_res["label"],
            "confidence": custom_res["confidence"],
            "is_unknown": custom_res["is_unknown"],
            "source": "custom_landmark",
            "custom_prediction": custom_res,
        }

    if custom_res and not custom_res["is_unknown"]:
        chosen_label = custom_res["label"]
        chosen_conf = custom_res["confidence"]
        chosen_source = "custom_landmark"
    elif base_res and base_res.get("label") is not None:
        chosen_label = base_res["label"]
        chosen_conf = base_res["confidence"]
        chosen_source = "base_landmark"
    else:
        chosen_label = None
        chosen_conf = max(
            custom_res["confidence"] if custom_res else 0.0,
            base_res["confidence"] if base_res else 0.0,
        )
        chosen_source = "unknown"

    return {
        "label": chosen_label,
        "confidence": chosen_conf,
        "is_unknown": chosen_label is None,
        "source": chosen_source,
        "custom_prediction": custom_res,
        "base_prediction": base_res,
    }


# ── Status & Labels Inspection ────────────────────────────────────────────────
def get_training_status() -> dict:
    with _lock:
        sample_counts = {}
        for lbl, info in sorted(_registry.items()):
            if info["modality"] == "image":
                recs = _image_manifest.get(lbl, [])
            else:
                recs = _landmark_samples.get(lbl, [])
            sample_counts[lbl] = {
                "modality": info["modality"],
                "gesture_type": info["gesture_type"],
                "total": len(recs),
                "train_annotated": sum(1 for r in recs if r.get("split") == "train"),
                "val_annotated": sum(1 for r in recs if r.get("split") == "val"),
                "auto_split": sum(1 for r in recs if r.get("split", "auto") == "auto"),
                "ready_for_training": len(recs) >= MIN_SAMPLES_PER_CLASS,
            }

        status_copy = dict(_training_status)
        hf_loaded = _custom_hf_model is not None
        hf_meta_copy = dict(_custom_hf_meta)
        lm_loaded = _custom_landmark_model is not None
        lm_meta_copy = dict(_custom_landmark_meta)

    return {
        "training": status_copy,
        "custom_hf_model": {
            "loaded": hf_loaded,
            "classes": hf_meta_copy.get("classes", []),
            "gesture_types": hf_meta_copy.get("gesture_types", {}),
            "confidence_threshold": hf_meta_copy.get(
                "confidence_threshold", CUSTOM_HF_CONFIDENCE_THRESHOLD
            ),
            "metrics": hf_meta_copy.get("metrics", {}),
            "trained_at": hf_meta_copy.get("trained_at"),
            "model_file_exists": CUSTOM_HF_MODEL_FILE.exists(),
        },
        "custom_landmark_model": {
            "loaded": lm_loaded,
            "classes": lm_meta_copy.get("classes", []),
            "gesture_types": lm_meta_copy.get("gesture_types", {}),
            "confidence_threshold": lm_meta_copy.get(
                "confidence_threshold", CUSTOM_LANDMARK_CONFIDENCE_THRESHOLD
            ),
            "metrics": lm_meta_copy.get("metrics", {}),
            "trained_at": lm_meta_copy.get("trained_at"),
            "model_file_exists": CUSTOM_LANDMARK_MODEL_FILE.exists(),
        },
        "pretrained_hf_model": {
            "repo_id": "huzaifanasirrr/realtime-sign-language-translator",
            "num_classes": 26,
            "labels": [chr(65 + i) for i in range(26)],
        },
        "min_samples_per_class": MIN_SAMPLES_PER_CLASS,
        "registered_gestures_count": len(sample_counts),
        "samples_per_gesture": sample_counts,
    }


def get_supported_labels() -> dict:
    import gesture_model as base_gm
    from routes.fingerspell import LABELS as PRETRAINED_LABELS

    base_status = base_gm.get_status()
    base_classes = list(base_status.get("classes", []))

    with _lock:
        custom_hf_classes = list(_custom_hf_meta.get("classes", []))
        custom_lm_classes = list(_custom_landmark_meta.get("classes", []))
        registered = []
        for lbl, info in sorted(_registry.items()):
            recs = (
                _image_manifest.get(lbl, [])
                if info["modality"] == "image"
                else _landmark_samples.get(lbl, [])
            )
            registered.append({
                "label": lbl,
                "gesture_type": info["gesture_type"],
                "modality": info["modality"],
                "description": info.get("description", ""),
                "sample_count": len(recs),
                "trained": (
                    lbl in custom_hf_classes
                    if info["modality"] == "image"
                    else lbl in custom_lm_classes
                ),
            })

    all_supported = sorted(
        set(PRETRAINED_LABELS) | set(base_classes) | set(custom_hf_classes) | set(custom_lm_classes)
    )

    return {
        "pretrained_hf_labels": list(PRETRAINED_LABELS),
        "existing_landmark_labels": base_classes,
        "custom_hf_labels": custom_hf_classes,
        "custom_landmark_labels": custom_lm_classes,
        "registered_gestures": registered,
        "all_supported_labels": all_supported,
    }
