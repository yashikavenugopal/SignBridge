import os
import json
import pickle
import logging
import threading
import numpy as np
from pathlib import Path

logger = logging.getLogger(__name__)

# ── Persistence paths ─────────────────────────────────────────────────────────
DATA_DIR = Path(os.getenv("GESTURE_DATA_DIR", "./gesture_data"))
DATA_DIR.mkdir(parents=True, exist_ok=True)

SAMPLES_FILE = DATA_DIR / "samples.json"   # raw collected vectors
MODEL_FILE   = DATA_DIR / "model.pkl"       # trained RandomForest + LabelEncoder

# ── Module-level state (loaded once, mutated in-process) ─────────────────────
_lock = threading.Lock()

_samples: dict[str, list[list[float]]] = {}   # { label: [[63 floats], ...] }
_model   = None   # sklearn Pipeline (StandardScaler + RandomForestClassifier)
_classes: list[str] = []

CONFIDENCE_THRESHOLD = float(os.getenv("GESTURE_CONFIDENCE_THRESHOLD", "0.45"))
MIN_SAMPLES_PER_CLASS = int(os.getenv("GESTURE_MIN_SAMPLES", "5"))




# ── Boot: load persisted samples and model ───────────────────────────────────
def _load_state():
    global _samples, _model, _classes

    if SAMPLES_FILE.exists():
        try:
            with open(SAMPLES_FILE) as f:
                _samples = json.load(f)
            logger.info(f"Loaded {sum(len(v) for v in _samples.values())} samples "
                        f"for {len(_samples)} classes from disk.")
        except Exception as e:
            logger.warning(f"Could not load samples file: {e}")

    if MODEL_FILE.exists():
        try:
            with open(MODEL_FILE, "rb") as f:
                payload = pickle.load(f)
            _model   = payload["model"]
            _classes = payload["classes"]
            logger.info(f"Loaded trained model covering classes: {_classes}")
        except Exception as e:
            logger.warning(f"Could not load model file: {e}")


_load_state()


# ── Public API ────────────────────────────────────────────────────────────────

def add_sample(label: str, vector: list[float]) -> dict:
    """Store one 63-dim normalized vector for the given label."""
    label = label.strip().upper()

    if len(vector) != 63:
        raise ValueError(f"Expected 63-dim vector, got {len(vector)}")

    with _lock:
        if label not in _samples:
            _samples[label] = []
        _samples[label].append(vector)
        count = len(_samples[label])
        _persist_samples()

    return {"label": label, "count": count}


def train_model() -> dict:
    """Fit a RandomForest on all collected samples. Returns summary dict."""
    global _model, _classes

    with _lock:
        if len(_samples) < 2:
            raise ValueError(
                f"Need at least 2 distinct signs to train. "
                f"Currently have: {list(_samples.keys()) or 'none'}"
            )

        # Validate every class has enough samples
        thin = {k: len(v) for k, v in _samples.items() if len(v) < MIN_SAMPLES_PER_CLASS}
        if thin:
            raise ValueError(
                f"These signs need at least {MIN_SAMPLES_PER_CLASS} samples each: {thin}"
            )

        X, y = [], []
        for label, vectors in _samples.items():
            for vec in vectors:
                X.append(vec)
                y.append(label)

        X = np.array(X, dtype=np.float32)
        y_arr = np.array(y)

        from sklearn.ensemble import RandomForestClassifier
        from sklearn.preprocessing import StandardScaler
        from sklearn.pipeline import Pipeline

        pipeline = Pipeline([
            ("scaler", StandardScaler()),
            ("clf", RandomForestClassifier(
                n_estimators=200,
                max_depth=None,
                min_samples_leaf=2,
                class_weight="balanced",
                n_jobs=-1,
                random_state=42,
            )),
        ])
        pipeline.fit(X, y_arr)

        _model   = pipeline
        _classes = sorted(set(y))
        total    = len(X)

        # Persist
        with open(MODEL_FILE, "wb") as f:
            pickle.dump({"model": pipeline, "classes": _classes}, f)

        logger.info(f"Model trained: {total} samples, {len(_classes)} classes → {_classes}")

    return {
        "status":  "trained",
        "samples": total,
        "classes": _classes,
    }


def classify_vector(vector: list[float]) -> dict:
    """
    Run one inference. Returns { label, confidence, top3, threshold } or raises if no model.
    label is None when confidence < CONFIDENCE_THRESHOLD.
    """
    global _model

    if _model is None:
        raise RuntimeError("No trained model available. Train first via POST /train.")

    if len(vector) != 63:
        raise ValueError(f"Expected 63-dim vector, got {len(vector)}")

    X = np.array([vector], dtype=np.float32)

    with _lock:
        proba     = _model.predict_proba(X)[0]
        classes   = _model.classes_
        sorted_indices = np.argsort(proba)[::-1]
        
        top3 = [
            [str(classes[idx]), round(float(proba[idx]), 4)]
            for idx in sorted_indices[:3]
        ]
        
        best_idx   = int(sorted_indices[0])
        confidence = float(proba[best_idx])
        label      = str(classes[best_idx]) if confidence >= CONFIDENCE_THRESHOLD else None
        best_match = str(classes[best_idx])

    return {
        "label":      label,
        "best_match": best_match,
        "confidence": round(confidence, 4),
        "top3":       top3,
        "threshold":  CONFIDENCE_THRESHOLD,
    }



def get_status() -> dict:
    """Return metadata about collected data and current model state."""
    with _lock:
        per_class  = {k: len(v) for k, v in _samples.items()}
        total      = sum(per_class.values())
        model_ready = _model is not None

    return {
        "model_trained":   model_ready,
        "classes":         _classes,
        "total_samples":   total,
        "samples_per_class": per_class,
        "confidence_threshold": CONFIDENCE_THRESHOLD,
        "min_samples_required": MIN_SAMPLES_PER_CLASS,
    }


# ── Helpers ───────────────────────────────────────────────────────────────────

def _persist_samples():
    """Write _samples to disk (must be called with _lock held)."""
    tmp = SAMPLES_FILE.with_suffix(".tmp")
    with open(tmp, "w") as f:
        json.dump(_samples, f)
    tmp.replace(SAMPLES_FILE)
