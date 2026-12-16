"""
model_versioning.py — Controlled retraining, model versioning, and rollback for landmark gestures.

Guarantees:
- Never modifies or overwrites original `gesture_data/samples.json` or Hugging Face `best_model.pth`.
- Uses ONLY approved samples from SQLite `verified_training_samples` alongside `samples.json`.
- Preserves all previous model checkpoints in `gesture_data/versions/`.
- Validates held-out accuracy before promoting a new checkpoint.
- Supports instant rollback to any saved checkpoint (persisted across restarts).
"""

import json
import pickle
import shutil
import logging
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
from sklearn.model_selection import StratifiedShuffleSplit

import gesture_model as gm
import storage

logger = logging.getLogger(__name__)


def _versions_dir() -> Path:
    d = gm.DATA_DIR / "versions"
    d.mkdir(parents=True, exist_ok=True)
    return d


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def ensure_baseline_version():
    """Snapshot the existing working model.pkl as v1_baseline if no versions are recorded yet."""
    existing = storage.list_model_versions("landmark")
    if existing:
        return existing

    if not gm.MODEL_FILE.exists():
        return []

    v_dir = _versions_dir()
    baseline_path = v_dir / "model_v1_baseline.pkl"
    if not baseline_path.exists():
        shutil.copy2(gm.MODEL_FILE, baseline_path)

    status = gm.get_status()
    storage.record_model_version(
        model_type="landmark",
        version_tag="v1_baseline",
        checkpoint_path=str(baseline_path),
        classes=status.get("classes", []),
        metrics=status.get("metrics") or {"note": "Pre-existing baseline checkpoint"},
        sample_counts=status.get("samples_per_class", {}),
        is_active=True,
        notes="Initial baseline checkpoint preserved prior to correction retraining.",
    )
    return storage.list_model_versions("landmark")


def controlled_retrain(force: bool = False, notes: str = "") -> dict:
    """
    Controlled retraining pipeline combining original `samples.json` + approved
    `verified_training_samples` from SQLite.
    """
    ensure_baseline_version()

    # Load original dataset (read-only — never modified)
    original_samples: dict[str, list[list[float]]] = {}
    if gm.SAMPLES_FILE.exists():
        with open(gm.SAMPLES_FILE, encoding="utf-8") as f:
            original_samples = json.load(f)

    verified_samples = storage.get_verified_samples(modality="landmark")
    total_approved = sum(len(v) for v in verified_samples.values())
    if total_approved == 0 and not force:
        raise ValueError(
            "No approved correction samples available yet. Review and approve pending corrections before retraining."
        )

    # Merge original + approved samples without mutating original_samples
    combined: dict[str, list[list[float]]] = {
        k: list(v) for k, v in original_samples.items()
    }
    approved_counts: dict[str, int] = {}
    for lbl, records in verified_samples.items():
        vecs = [r["vector"] for r in records if r.get("vector") and len(r["vector"]) == 63]
        if vecs:
            combined.setdefault(lbl, []).extend(vecs)
            approved_counts[lbl] = len(vecs)

    if len(combined) < 2:
        raise ValueError("Need at least 2 distinct gesture classes to train.")

    thin = {k: len(v) for k, v in combined.items() if len(v) < gm.MIN_SAMPLES_PER_CLASS}
    if thin:
        raise ValueError(
            f"All gesture classes require at least {gm.MIN_SAMPLES_PER_CLASS} combined samples: {thin}"
        )

    classes = sorted(combined.keys())
    class_to_id = gm._assign_monotonic_class_ids(classes)
    id_to_class = {i: c for c, i in class_to_id.items()}

    X_raw_list, y_list = [], []
    for lbl in classes:
        for vec in combined[lbl]:
            arr = gm._validate_vector(vec)
            X_raw_list.append(arr)
            y_list.append(lbl)

    X_raw = np.asarray(X_raw_list, dtype=np.float32)
    X_feat = gm._featurize_63_to_77(X_raw)
    y_arr = np.asarray(y_list)

    # Stratified 80/20 held-out validation
    splitter = StratifiedShuffleSplit(n_splits=1, test_size=0.2, random_state=42)
    train_idx, val_idx = next(splitter.split(X_feat, y_arr))

    eval_pipe = gm._build_pipeline()
    eval_pipe.fit(X_feat[train_idx], y_arr[train_idx])
    val_preds = eval_pipe.predict(X_feat[val_idx])
    new_val_acc = float(np.mean(val_preds == y_arr[val_idx]))

    # Check regression against active version
    versions = storage.list_model_versions("landmark")
    active_ver = next((v for v in versions if v["is_active"]), None)
    prev_val_acc = None
    if active_ver and isinstance(active_ver.get("metrics"), dict):
        prev_val_acc = active_ver["metrics"].get("heldout_val_accuracy")

    if prev_val_acc is not None and new_val_acc < float(prev_val_acc) - 0.05 and not force:
        return {
            "status": "rejected_regression",
            "promoted": False,
            "reason": (
                f"Validation accuracy dropped from {round(float(prev_val_acc), 4)} "
                f"to {round(new_val_acc, 4)} (>5% regression). Previous model kept active."
            ),
            "new_val_accuracy": round(new_val_acc, 4),
            "prev_val_accuracy": round(float(prev_val_acc), 4),
        }

    per_class_metrics = {}
    for lbl in classes:
        mask = y_arr[val_idx] == lbl
        v_tot = int(mask.sum())
        v_corr = int((val_preds[mask] == lbl).sum()) if v_tot > 0 else 0
        per_class_metrics[lbl] = {
            "class_id": class_to_id[lbl],
            "original_samples": len(original_samples.get(lbl, [])),
            "approved_correction_samples": approved_counts.get(lbl, 0),
            "total_samples": len(combined[lbl]),
            "val_samples": v_tot,
            "val_correct": v_corr,
            "val_accuracy": round(v_corr / v_tot, 4) if v_tot > 0 else None,
        }

    final_pipe = gm._build_pipeline()
    final_pipe.fit(X_feat, y_arr)
    train_acc = float(np.mean(final_pipe.predict(X_feat) == y_arr))

    centroids = {}
    centroid_thresholds = {}
    class_normed_samples = {}
    nn_thresholds = {}
    for lbl in classes:
        cls_vecs = np.asarray(combined[lbl], dtype=np.float32)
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

        centroid = gm._l2_normalize(normed.mean(axis=0))
        sims = normed @ centroid
        centroids[lbl] = [round(float(x), 6) for x in centroid.tolist()]
        centroid_thresholds[lbl] = round(max(0.25, float(sims.min()) - 0.15), 4)

    trained_at = _now_iso()
    existing_tags = {v["version_tag"] for v in versions}
    next_num = len(versions) + 1
    while f"v{next_num}" in existing_tags:
        next_num += 1
    version_tag = f"v{next_num}"
    ckpt_path = _versions_dir() / f"model_{version_tag}.pkl"

    metrics = {
        "total_samples": int(len(X_raw)),
        "approved_corrections_included": total_approved,
        "train_split_samples": int(len(train_idx)),
        "val_split_samples": int(len(val_idx)),
        "heldout_val_accuracy": round(new_val_acc, 4),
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
        "version_tag": version_tag,
    }

    # Save versioned checkpoint first, then promote atomically to active model.pkl
    tmp_ver = ckpt_path.with_suffix(".pkl.tmp")
    with open(tmp_ver, "wb") as f:
        pickle.dump(payload, f)
    tmp_ver.replace(ckpt_path)

    tmp_active = gm.MODEL_FILE.with_suffix(".pkl.tmp")
    shutil.copy2(ckpt_path, tmp_active)
    tmp_active.replace(gm.MODEL_FILE)

    tmp_meta = gm.METADATA_FILE.with_suffix(".json.tmp")
    with open(tmp_meta, "w", encoding="utf-8") as f:
        json.dump(
            {
                "version_tag": version_tag,
                "classes": classes,
                "class_to_id": class_to_id,
                "metrics": metrics,
                "trained_at": trained_at,
            },
            f,
            indent=2,
        )
    tmp_meta.replace(gm.METADATA_FILE)

    sample_counts = {lbl: len(combined[lbl]) for lbl in classes}
    ver_record = storage.record_model_version(
        model_type="landmark",
        version_tag=version_tag,
        checkpoint_path=str(ckpt_path),
        classes=classes,
        metrics=metrics,
        sample_counts=sample_counts,
        is_active=True,
        notes=notes or f"Controlled retrain with {total_approved} approved correction samples.",
    )

    # Hot-reload into gesture_model memory and refresh dependent caches
    gm.reload_state()
    gm._sync_external_caches()

    return {
        "status": "promoted",
        "promoted": True,
        "version": ver_record,
        "metrics": metrics,
    }


def rollback_version(version_id: int) -> dict:
    """Restore a prior checkpoint version as the active model and hot-reload it."""
    ver = storage.get_model_version(version_id)
    if not ver:
        raise KeyError(f"Model version #{version_id} not found.")

    ckpt = Path(ver["checkpoint_path"])
    if not ckpt.exists():
        raise FileNotFoundError(f"Checkpoint file missing on disk: {ckpt}")

    tmp_active = gm.MODEL_FILE.with_suffix(".pkl.tmp")
    shutil.copy2(ckpt, tmp_active)
    tmp_active.replace(gm.MODEL_FILE)

    storage.set_active_model_version(version_id, ver["model_type"])
    gm.reload_state()
    gm._sync_external_caches()

    return {
        "status": "rolled_back",
        "active_version": storage.get_model_version(version_id),
    }
