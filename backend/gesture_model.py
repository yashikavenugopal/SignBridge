import os
import json
import pickle
import logging
import threading
from collections import deque
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

import numpy as np
from sklearn.ensemble import ExtraTreesClassifier
from sklearn.model_selection import StratifiedShuffleSplit
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

logger = logging.getLogger(__name__)

# ── Persistent paths anchored relative to backend/ (independent of CWD) ───────
_BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = Path(os.getenv("GESTURE_DATA_DIR", str(_BASE_DIR / "gesture_data")))
DATA_DIR.mkdir(parents=True, exist_ok=True)

SAMPLES_FILE = DATA_DIR / "samples.json"     # raw collected 63-dim landmark vectors
MODEL_FILE = DATA_DIR / "model.pkl"          # trained sklearn Pipeline + metadata
METADATA_FILE = DATA_DIR / "metadata.json"   # human-readable class_to_id & evaluation metrics

# ── Module-level state (loaded once at startup) ───────────────────────────────
_lock = threading.Lock()

_samples: dict[str, list[list[float]]] = {}   # { label: [[63 floats], ...] }
_model = None
_classes: list[str] = []
_class_to_id: dict[str, int] = {}
_id_to_class: dict[int, str] = {}
_centroids: dict[str, list[float]] = {}
_centroid_thresholds: dict[str, float] = {}
_class_normed_samples: dict[str, np.ndarray] = {}
_nn_thresholds: dict[str, float] = {}
_metrics: dict = {}
_trained_at: Optional[str] = None
_expected_feature_dim: int = 77

# Short sliding window for optional per-session temporal smoothing
_session_histories: dict[str, deque] = {}
SMOOTHING_WINDOW = int(os.getenv("GESTURE_SMOOTHING_WINDOW", "3"))

CONFIDENCE_THRESHOLD = float(os.getenv("GESTURE_CONFIDENCE_THRESHOLD", "0.45"))
MIN_SAMPLES_PER_CLASS = int(os.getenv("GESTURE_MIN_SAMPLES", "5"))


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _validate_vector(vector: list[float]) -> np.ndarray:
    if not isinstance(vector, (list, tuple)) or len(vector) != 63:
        raise ValueError(f"Expected 63-dim vector, got {len(vector) if isinstance(vector, (list, tuple)) else type(vector).__name__}")
    arr = np.asarray(vector, dtype=np.float32)
    if not np.all(np.isfinite(arr)):
        raise ValueError("Landmark vector contains NaN or infinite values.")
    if float(np.linalg.norm(arr)) < 1e-4:
        raise ValueError("Landmark vector norm is zero (empty hand landmarks).")
    return arr


def _featurize_63_to_77(X63: np.ndarray) -> np.ndarray:
    """
    Deterministic preprocessing pipeline shared identically by training and inference.
    Appends 14 rotation/scale-invariant geometric features (fingertip-wrist distances,
    adjacent fingertip spreads, and finger-extension ratios) to the 63 normalized coords.
    """
    X63 = np.asarray(X63, dtype=np.float32)
    if X63.ndim == 1:
        X63 = X63.reshape(1, -1)
    pts = X63.reshape(-1, 21, 3)
    wrist = pts[:, 0:1, :]
    tips = [4, 8, 12, 16, 20]
    mcps = [1, 5, 9, 13, 17]
    tip_wrist = np.linalg.norm(pts[:, tips, :] - wrist, axis=2)
    mcp_wrist = np.linalg.norm(pts[:, mcps, :] - wrist, axis=2) + 1e-6
    ext_ratio = tip_wrist / mcp_wrist
    adj = np.stack(
        [np.linalg.norm(pts[:, tips[i], :] - pts[:, tips[i + 1], :], axis=1) for i in range(4)],
        axis=1,
    )
    return np.hstack([X63, tip_wrist, adj, ext_ratio]).astype(np.float32)


def _l2_normalize(vec: np.ndarray) -> np.ndarray:
    norm = float(np.linalg.norm(vec))
    return vec / norm if norm > 1e-8 else vec


# ── Boot: load persisted samples and model ────────────────────────────────────
def _load_state():
    global _samples, _model, _classes, _class_to_id, _id_to_class
    global _centroids, _centroid_thresholds, _class_normed_samples, _nn_thresholds
    global _metrics, _trained_at, _expected_feature_dim

    if SAMPLES_FILE.exists():
        try:
            with open(SAMPLES_FILE, encoding="utf-8") as f:
                _samples = json.load(f)
            logger.info(
                f"Loaded {sum(len(v) for v in _samples.values())} samples "
                f"for {len(_samples)} classes from {SAMPLES_FILE}."
            )
        except Exception as e:
            logger.warning(f"Could not load samples file: {e}")

    if MODEL_FILE.exists():
        try:
            with open(MODEL_FILE, "rb") as f:
                payload = pickle.load(f)
            _model = payload["model"]
            _classes = list(payload.get("classes", []))
            _class_to_id = payload.get("class_to_id") or {c: i for i, c in enumerate(_classes)}
            _id_to_class = {int(v): k for k, v in _class_to_id.items()}
            _centroids = payload.get("centroids", {})
            _centroid_thresholds = payload.get("centroid_thresholds", {})
            _class_normed_samples = payload.get("class_normed_samples", {})
            _nn_thresholds = payload.get("nn_thresholds", {})
            _metrics = payload.get("metrics", {})
            _trained_at = payload.get("trained_at")
            _expected_feature_dim = int(
                payload.get("feature_dim", getattr(_model, "n_features_in_", 63))
            )
            logger.info(
                f"Loaded trained gesture model ({len(_classes)} classes, dim={_expected_feature_dim}) from {MODEL_FILE}"
            )
        except Exception as e:
            logger.warning(f"Could not load model file: {e}")


_load_state()


def reload_state() -> dict:
    """Reload persisted samples and model weights from disk."""
    with _lock:
        _load_state()
    return get_status()


# ── Public API ────────────────────────────────────────────────────────────────
def add_sample(label: str, vector: list[float]) -> dict:
    """Validate and persist one 63-dim normalized vector for the given label."""
    label = (label or "").strip().upper()
    if not label:
        raise ValueError("Gesture label must not be empty.")

    arr = _validate_vector(vector)
    clean_vec = [float(x) for x in arr]

    with _lock:
        if label not in _samples:
            _samples[label] = []
        _samples[label].append(clean_vec)
        count = len(_samples[label])
        _persist_samples()

    return {"label": label, "count": count}


def _build_pipeline() -> Pipeline:
    return Pipeline([
        ("scaler", StandardScaler()),
        ("clf", ExtraTreesClassifier(
            n_estimators=300,
            min_samples_leaf=1,
            class_weight="balanced",
            n_jobs=-1,
            random_state=42,
        )),
    ])


def train_model() -> dict:
    """
    Fit and evaluate the landmark classifier across all collected classes.
    Preserves all previously collected classes, records real held-out validation
    metrics, computes per-class OOD centroids, and saves weights + metadata.
    """
    global _model, _classes, _class_to_id, _id_to_class
    global _centroids, _centroid_thresholds, _class_normed_samples, _nn_thresholds
    global _metrics, _trained_at, _expected_feature_dim

    with _lock:
        if len(_samples) < 2:
            raise ValueError(
                f"Need at least 2 distinct signs to train. "
                f"Currently have: {list(_samples.keys()) or 'none'}"
            )

        thin = {k: len(v) for k, v in _samples.items() if len(v) < MIN_SAMPLES_PER_CLASS}
        if thin:
            raise ValueError(
                f"These signs need at least {MIN_SAMPLES_PER_CLASS} samples each: {thin}"
            )

        classes = sorted(_samples.keys())
        class_to_id = {c: i for i, c in enumerate(classes)}
        id_to_class = {i: c for c, i in class_to_id.items()}

        X_raw_list, y_list = [], []
        for label in classes:
            for vec in _samples[label]:
                arr = _validate_vector(vec)
                X_raw_list.append(arr)
                y_list.append(label)

        X_raw = np.asarray(X_raw_list, dtype=np.float32)
        X_feat = _featurize_63_to_77(X_raw)
        y_arr = np.asarray(y_list)

        # Stratified 80/20 held-out evaluation (real measured metrics)
        splitter = StratifiedShuffleSplit(n_splits=1, test_size=0.2, random_state=42)
        train_idx, val_idx = next(splitter.split(X_feat, y_arr))

        eval_pipe = _build_pipeline()
        eval_pipe.fit(X_feat[train_idx], y_arr[train_idx])
        val_preds = eval_pipe.predict(X_feat[val_idx])
        val_acc = float(np.mean(val_preds == y_arr[val_idx]))

        per_class_metrics: dict[str, dict] = {}
        for lbl in classes:
            mask = y_arr[val_idx] == lbl
            v_total = int(mask.sum())
            v_corr = int((val_preds[mask] == lbl).sum()) if v_total > 0 else 0
            per_class_metrics[lbl] = {
                "class_id": class_to_id[lbl],
                "total_samples": len(_samples[lbl]),
                "val_samples": v_total,
                "val_correct": v_corr,
                "val_accuracy": round(v_corr / v_total, 4) if v_total > 0 else None,
            }

        # Fit final deployed model on all collected samples
        final_pipe = _build_pipeline()
        final_pipe.fit(X_feat, y_arr)
        train_acc = float(np.mean(final_pipe.predict(X_feat) == y_arr))

        # Compute L2-normalized class prototypes (nearest-neighbor & centroids) for multimodal OOD gating
        centroids: dict[str, list[float]] = {}
        centroid_thresholds: dict[str, float] = {}
        class_normed_samples: dict[str, np.ndarray] = {}
        nn_thresholds: dict[str, float] = {}
        for lbl in classes:
            cls_vecs = np.asarray(_samples[lbl], dtype=np.float32)
            norms = np.linalg.norm(cls_vecs, axis=1, keepdims=True)
            normed = (cls_vecs / np.maximum(norms, 1e-8)).astype(np.float32)
            class_normed_samples[lbl] = normed
            if len(normed) >= 2:
                sim_mat = normed @ normed.T
                np.fill_diagonal(sim_mat, -1.0)
                min_nn = float(sim_mat.max(axis=1).min())
            else:
                min_nn = 0.50
            nn_thresholds[lbl] = round(max(0.30, min_nn - 0.12), 4)

            centroid = _l2_normalize(normed.mean(axis=0))
            sims = normed @ centroid
            min_sim = float(sims.min())
            centroids[lbl] = [round(float(x), 6) for x in centroid.tolist()]
            centroid_thresholds[lbl] = round(max(0.25, min_sim - 0.15), 4)

        trained_at = _now_iso()
        metrics = {
            "total_samples": int(len(X_raw)),
            "train_split_samples": int(len(train_idx)),
            "val_split_samples": int(len(val_idx)),
            "heldout_val_accuracy": round(val_acc, 4),
            "full_train_accuracy": round(train_acc, 4),
            "per_class": per_class_metrics,
        }

        payload = {
            "model": final_pipe,
            "classes": classes,
            "class_to_id": class_to_id,
            "id_to_class": id_to_class,
            "feature_dim": int(X_feat.shape[1]),
            "raw_vector_dim": 63,
            "centroids": centroids,
            "centroid_thresholds": centroid_thresholds,
            "class_normed_samples": class_normed_samples,
            "nn_thresholds": nn_thresholds,
            "metrics": metrics,
            "trained_at": trained_at,
        }

        tmp_pkl = MODEL_FILE.with_suffix(".pkl.tmp")
        with open(tmp_pkl, "wb") as f:
            pickle.dump(payload, f)
        tmp_pkl.replace(MODEL_FILE)

        meta_json = {
            "classes": classes,
            "class_to_id": class_to_id,
            "feature_dim": int(X_feat.shape[1]),
            "raw_vector_dim": 63,
            "metrics": metrics,
            "centroid_thresholds": centroid_thresholds,
            "trained_at": trained_at,
        }
        tmp_meta = METADATA_FILE.with_suffix(".json.tmp")
        with open(tmp_meta, "w", encoding="utf-8") as f:
            json.dump(meta_json, f, indent=2)
        tmp_meta.replace(METADATA_FILE)

        _model = final_pipe
        _classes = classes
        _class_to_id = class_to_id
        _id_to_class = id_to_class
        _centroids = centroids
        _centroid_thresholds = centroid_thresholds
        _class_normed_samples = class_normed_samples
        _nn_thresholds = nn_thresholds
        _metrics = metrics
        _trained_at = trained_at
        _expected_feature_dim = int(X_feat.shape[1])
        _session_histories.clear()

        logger.info(
            f"Landmark model trained: {len(X_raw)} samples, {len(classes)} classes, "
            f"heldout_val_acc={metrics['heldout_val_accuracy']}"
        )

    return {
        "status": "trained",
        "samples": int(len(X_raw)),
        "classes": classes,
        "class_to_id": class_to_id,
        "metrics": metrics,
        "trained_at": trained_at,
    }


def reset_smoothing(session_id: str = "default"):
    with _lock:
        _session_histories.pop(session_id, None)


def classify_vector(vector: list[float], session_id: Optional[str] = None) -> dict:
    """
    Run inference on one 63-dim normalized hand landmark vector.
    Uses identical preprocessing as training, optional temporal probability smoothing,
    and cosine-similarity OOD gating to reject unknown gestures safely.
    """
    arr = _validate_vector(vector)

    with _lock:
        if _model is None:
            raise RuntimeError("No trained model available. Train first via POST /train.")

        X = _featurize_63_to_77(arr) if _expected_feature_dim == 77 else arr.reshape(1, -1)
        raw_proba = _model.predict_proba(X)[0]
        model_classes = [str(c) for c in _model.classes_]

        if session_id:
            hist = _session_histories.get(session_id)
            if hist is None or (len(hist) > 0 and len(hist[0]) != len(raw_proba)):
                hist = deque(maxlen=max(1, SMOOTHING_WINDOW))
                _session_histories[session_id] = hist
            hist.append(raw_proba)
            proba = np.mean(np.stack(list(hist), axis=0), axis=0)
        else:
            proba = raw_proba

        sorted_indices = np.argsort(proba)[::-1]
        top3 = [
            [model_classes[idx], round(float(proba[idx]), 4)]
            for idx in sorted_indices[:3]
        ]

        best_idx = int(sorted_indices[0])
        confidence = float(proba[best_idx])
        best_match = model_classes[best_idx]

        # Multimodal Nearest-Neighbor cosine OOD check (handles left/right-hand & angled clusters)
        centroid_sim = None
        nn_sim = None
        ood_ok = True
        if best_match in _class_normed_samples and len(_class_normed_samples[best_match]) > 0:
            v_norm = _l2_normalize(arr)
            sims = _class_normed_samples[best_match] @ v_norm
            nn_sim = round(float(sims.max()), 4)
            min_nn = float(_nn_thresholds.get(best_match, 0.35))
            ood_ok = nn_sim >= min_nn
        if best_match in _centroids:
            v_norm = _l2_normalize(arr)
            c_vec = np.asarray(_centroids[best_match], dtype=np.float32)
            centroid_sim = round(float(np.dot(v_norm, c_vec)), 4)

        is_unknown = not (confidence >= CONFIDENCE_THRESHOLD and ood_ok)
        label = None if is_unknown else best_match
        class_id = _class_to_id.get(best_match)

    return {
        "label": label,
        "best_match": best_match,
        "class_id": class_id,
        "confidence": round(confidence, 4),
        "centroid_similarity": nn_sim if nn_sim is not None else centroid_sim,
        "nn_similarity": nn_sim,
        "is_unknown": is_unknown,
        "top3": top3,
        "threshold": CONFIDENCE_THRESHOLD,
        "smoothed": bool(session_id),
    }


def get_status() -> dict:
    """Return metadata about collected data, class mappings, metrics, and model state."""
    with _lock:
        per_class = {k: len(v) for k, v in _samples.items()}
        total = sum(per_class.values())
        model_ready = _model is not None

    return {
        "model_trained": model_ready,
        "classes": list(_classes),
        "class_to_id": dict(_class_to_id),
        "total_samples": total,
        "samples_per_class": per_class,
        "confidence_threshold": CONFIDENCE_THRESHOLD,
        "min_samples_required": MIN_SAMPLES_PER_CLASS,
        "metrics": dict(_metrics),
        "trained_at": _trained_at,
        "data_dir": str(DATA_DIR),
    }


# ── Helpers ───────────────────────────────────────────────────────────────────
def _persist_samples():
    """Write _samples atomically to disk (must be called with _lock held)."""
    tmp = SAMPLES_FILE.with_suffix(".tmp")
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(_samples, f)
    tmp.replace(SAMPLES_FILE)
