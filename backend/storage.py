"""
storage.py — Persistent SQLite storage for SignBridgeAI.

Stores:
- Conversation history (when enabled)
- ISL trainer user learning progress & practice history
- Gesture corrections & review status (confirmed / pending / approved / rejected)
- Verified training samples (kept separate from original samples.json)
- Gesture labels registry
- Model versions & training/evaluation metrics for controlled retraining & rollback
"""

import os
import json
import hashlib
import sqlite3
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

_BASE_DIR = Path(__file__).resolve().parent
DB_PATH = Path(os.getenv("SIGNBRIDGE_DB_PATH", str(_BASE_DIR / "signbridge.db")))

_db_lock = threading.Lock()


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _get_conn() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db():
    """Initialize all persistent SQLite tables if they do not exist."""
    with _db_lock:
        conn = _get_conn()
        try:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS conversation_messages (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    session_id TEXT NOT NULL,
                    sender TEXT NOT NULL,
                    mode TEXT NOT NULL,
                    dialect TEXT NOT NULL,
                    raw_text TEXT NOT NULL,
                    glosses_json TEXT,
                    isl_summary_json TEXT,
                    created_at TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_conv_session ON conversation_messages(session_id, id);

                CREATE TABLE IF NOT EXISTS isl_practice_progress (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id TEXT NOT NULL,
                    sign_label TEXT NOT NULL,
                    category TEXT NOT NULL,
                    attempted_count INTEGER NOT NULL DEFAULT 0,
                    recognized_count INTEGER NOT NULL DEFAULT 0,
                    best_pose_similarity REAL NOT NULL DEFAULT 0.0,
                    last_confidence REAL NOT NULL DEFAULT 0.0,
                    last_feedback TEXT,
                    learned INTEGER NOT NULL DEFAULT 0,
                    last_practiced_at TEXT NOT NULL,
                    UNIQUE(user_id, sign_label)
                );

                CREATE TABLE IF NOT EXISTS isl_practice_history (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id TEXT NOT NULL,
                    sign_label TEXT NOT NULL,
                    category TEXT NOT NULL,
                    predicted_label TEXT,
                    confidence REAL NOT NULL DEFAULT 0.0,
                    pose_similarity REAL NOT NULL DEFAULT 0.0,
                    matched INTEGER NOT NULL DEFAULT 0,
                    feedback TEXT,
                    created_at TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_practice_hist_user ON isl_practice_history(user_id, id DESC);

                CREATE TABLE IF NOT EXISTS gesture_corrections (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    predicted_label TEXT,
                    predicted_confidence REAL NOT NULL DEFAULT 0.0,
                    corrected_label TEXT NOT NULL,
                    is_correct INTEGER NOT NULL DEFAULT 0,
                    modality TEXT NOT NULL DEFAULT 'landmark',
                    sample_hash TEXT NOT NULL,
                    vector_json TEXT,
                    image_path TEXT,
                    status TEXT NOT NULL DEFAULT 'pending',
                    review_note TEXT,
                    created_at TEXT NOT NULL,
                    reviewed_at TEXT
                );
                CREATE INDEX IF NOT EXISTS idx_corr_status ON gesture_corrections(status, id DESC);
                CREATE INDEX IF NOT EXISTS idx_corr_hash ON gesture_corrections(sample_hash, corrected_label);

                CREATE TABLE IF NOT EXISTS verified_training_samples (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    label TEXT NOT NULL,
                    modality TEXT NOT NULL DEFAULT 'landmark',
                    sample_hash TEXT NOT NULL UNIQUE,
                    vector_json TEXT,
                    image_path TEXT,
                    source_correction_id INTEGER,
                    created_at TEXT NOT NULL,
                    FOREIGN KEY(source_correction_id) REFERENCES gesture_corrections(id) ON DELETE SET NULL
                );
                CREATE INDEX IF NOT EXISTS idx_ver_label ON verified_training_samples(label, modality);

                CREATE TABLE IF NOT EXISTS gesture_labels (
                    label TEXT PRIMARY KEY,
                    category TEXT NOT NULL DEFAULT 'Custom',
                    dialect TEXT NOT NULL DEFAULT 'Indian Sign Language (ISL)',
                    is_custom INTEGER NOT NULL DEFAULT 1,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS model_versions (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    model_type TEXT NOT NULL,
                    version_tag TEXT NOT NULL UNIQUE,
                    checkpoint_path TEXT NOT NULL,
                    classes_json TEXT NOT NULL,
                    metrics_json TEXT NOT NULL,
                    sample_counts_json TEXT NOT NULL,
                    is_active INTEGER NOT NULL DEFAULT 0,
                    notes TEXT,
                    created_at TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_mv_type ON model_versions(model_type, id DESC);
                """
            )
            conn.commit()
        finally:
            conn.close()


init_db()


def compute_vector_hash(vector: list[float]) -> str:
    rounded = [round(float(x), 4) for x in vector]
    payload = json.dumps(rounded, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(payload).hexdigest()


def compute_bytes_hash(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


# ── Conversation History ──────────────────────────────────────────────────────
def save_conversation_message(
    session_id: str,
    sender: str,
    mode: str,
    dialect: str,
    raw_text: str,
    glosses: Optional[list[str]] = None,
    isl_summary: Optional[dict] = None,
) -> dict:
    created_at = _now_iso()
    with _db_lock:
        conn = _get_conn()
        try:
            cur = conn.execute(
                """
                INSERT INTO conversation_messages
                    (session_id, sender, mode, dialect, raw_text, glosses_json, isl_summary_json, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    session_id,
                    sender,
                    mode,
                    dialect,
                    raw_text,
                    json.dumps(glosses or []),
                    json.dumps(isl_summary) if isl_summary is not None else None,
                    created_at,
                ),
            )
            conn.commit()
            msg_id = cur.lastrowid
        finally:
            conn.close()
    return {
        "id": msg_id,
        "session_id": session_id,
        "sender": sender,
        "mode": mode,
        "dialect": dialect,
        "raw_text": raw_text,
        "glosses": glosses or [],
        "isl_summary": isl_summary,
        "created_at": created_at,
    }


def get_conversation_messages(session_id: str = "default", limit: int = 100) -> list[dict]:
    with _db_lock:
        conn = _get_conn()
        try:
            rows = conn.execute(
                """
                SELECT id, session_id, sender, mode, dialect, raw_text, glosses_json, isl_summary_json, created_at
                FROM conversation_messages
                WHERE session_id = ?
                ORDER BY id ASC
                LIMIT ?
                """,
                (session_id, limit),
            ).fetchall()
        finally:
            conn.close()

    return [
        {
            "id": r["id"],
            "session_id": r["session_id"],
            "sender": r["sender"],
            "mode": r["mode"],
            "dialect": r["dialect"],
            "raw_text": r["raw_text"],
            "glosses": json.loads(r["glosses_json"] or "[]"),
            "isl_summary": json.loads(r["isl_summary_json"]) if r["isl_summary_json"] else None,
            "created_at": r["created_at"],
        }
        for r in rows
    ]


def clear_conversation_messages(session_id: str = "default"):
    with _db_lock:
        conn = _get_conn()
        try:
            conn.execute("DELETE FROM conversation_messages WHERE session_id = ?", (session_id,))
            conn.commit()
        finally:
            conn.close()


# ── ISL Trainer Progress Tracking ─────────────────────────────────────────────
def record_practice_attempt(
    user_id: str,
    sign_label: str,
    category: str,
    predicted_label: Optional[str],
    confidence: float,
    pose_similarity: float,
    matched: bool,
    feedback: str,
) -> dict:
    now = _now_iso()
    with _db_lock:
        conn = _get_conn()
        try:
            conn.execute(
                """
                INSERT INTO isl_practice_history
                    (user_id, sign_label, category, predicted_label, confidence, pose_similarity, matched, feedback, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    user_id,
                    sign_label,
                    category,
                    predicted_label,
                    float(confidence),
                    float(pose_similarity),
                    1 if matched else 0,
                    feedback,
                    now,
                ),
            )

            existing = conn.execute(
                """
                SELECT attempted_count, recognized_count, best_pose_similarity, learned
                FROM isl_practice_progress
                WHERE user_id = ? AND sign_label = ?
                """,
                (user_id, sign_label),
            ).fetchone()

            if existing:
                attempted = existing["attempted_count"] + 1
                recognized = existing["recognized_count"] + (1 if matched else 0)
                best_sim = max(float(existing["best_pose_similarity"]), float(pose_similarity))
                learned = 1 if (existing["learned"] == 1 or matched) else 0
                conn.execute(
                    """
                    UPDATE isl_practice_progress
                    SET category = ?, attempted_count = ?, recognized_count = ?,
                        best_pose_similarity = ?, last_confidence = ?, last_feedback = ?,
                        learned = ?, last_practiced_at = ?
                    WHERE user_id = ? AND sign_label = ?
                    """,
                    (
                        category,
                        attempted,
                        recognized,
                        best_sim,
                        float(confidence),
                        feedback,
                        learned,
                        now,
                        user_id,
                        sign_label,
                    ),
                )
            else:
                conn.execute(
                    """
                    INSERT INTO isl_practice_progress
                        (user_id, sign_label, category, attempted_count, recognized_count,
                         best_pose_similarity, last_confidence, last_feedback, learned, last_practiced_at)
                    VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        user_id,
                        sign_label,
                        category,
                        1 if matched else 0,
                        float(pose_similarity),
                        float(confidence),
                        feedback,
                        1 if matched else 0,
                        now,
                    ),
                )

            conn.commit()
        finally:
            conn.close()

    return get_practice_progress(user_id)


def get_practice_progress(user_id: str = "default") -> dict:
    with _db_lock:
        conn = _get_conn()
        try:
            prog_rows = conn.execute(
                """
                SELECT sign_label, category, attempted_count, recognized_count,
                       best_pose_similarity, last_confidence, last_feedback, learned, last_practiced_at
                FROM isl_practice_progress
                WHERE user_id = ?
                ORDER BY last_practiced_at DESC
                """,
                (user_id,),
            ).fetchall()

            hist_rows = conn.execute(
                """
                SELECT id, sign_label, category, predicted_label, confidence, pose_similarity,
                       matched, feedback, created_at
                FROM isl_practice_history
                WHERE user_id = ?
                ORDER BY id DESC
                LIMIT 25
                """,
                (user_id,),
            ).fetchall()
        finally:
            conn.close()

    signs = []
    category_stats: dict[str, dict] = {}
    learned_signs: list[str] = []
    total_attempts = 0
    total_recognized = 0

    for r in prog_rows:
        item = {
            "sign_label": r["sign_label"],
            "category": r["category"],
            "attempted_count": r["attempted_count"],
            "recognized_count": r["recognized_count"],
            "best_pose_similarity": round(float(r["best_pose_similarity"]), 4),
            "last_confidence": round(float(r["last_confidence"]), 4),
            "last_feedback": r["last_feedback"],
            "learned": bool(r["learned"]),
            "last_practiced_at": r["last_practiced_at"],
        }
        signs.append(item)
        total_attempts += item["attempted_count"]
        total_recognized += item["recognized_count"]
        if item["learned"]:
            learned_signs.append(item["sign_label"])

        cat = category_stats.setdefault(
            item["category"],
            {"signs_attempted": 0, "signs_learned": 0, "total_attempts": 0, "total_recognized": 0},
        )
        cat["signs_attempted"] += 1
        cat["signs_learned"] += 1 if item["learned"] else 0
        cat["total_attempts"] += item["attempted_count"]
        cat["total_recognized"] += item["recognized_count"]

    history = [
        {
            "id": r["id"],
            "sign_label": r["sign_label"],
            "category": r["category"],
            "predicted_label": r["predicted_label"],
            "confidence": round(float(r["confidence"]), 4),
            "pose_similarity": round(float(r["pose_similarity"]), 4),
            "matched": bool(r["matched"]),
            "feedback": r["feedback"],
            "created_at": r["created_at"],
        }
        for r in hist_rows
    ]

    return {
        "user_id": user_id,
        "summary": {
            "signs_attempted": len(signs),
            "signs_learned": len(learned_signs),
            "total_attempts": total_attempts,
            "total_recognized": total_recognized,
            "success_rate": round(total_recognized / total_attempts, 4) if total_attempts > 0 else 0.0,
        },
        "learned_signs": sorted(learned_signs),
        "category_performance": category_stats,
        "signs": signs,
        "recent_history": history,
    }


# ── Gesture Corrections & Verified Training Samples ───────────────────────────
def insert_gesture_correction(
    predicted_label: Optional[str],
    predicted_confidence: float,
    corrected_label: str,
    is_correct: bool,
    modality: str,
    sample_hash: str,
    vector: Optional[list[float]] = None,
    image_path: Optional[str] = None,
) -> dict:
    now = _now_iso()
    status = "confirmed" if is_correct else "pending"
    with _db_lock:
        conn = _get_conn()
        try:
            dup = conn.execute(
                """
                SELECT id FROM gesture_corrections
                WHERE sample_hash = ? AND corrected_label = ?
                """,
                (sample_hash, corrected_label),
            ).fetchone()
            if dup:
                raise ValueError(
                    f"Duplicate sample already recorded for '{corrected_label}' (correction #{dup['id']})."
                )

            cur = conn.execute(
                """
                INSERT INTO gesture_corrections
                    (predicted_label, predicted_confidence, corrected_label, is_correct, modality,
                     sample_hash, vector_json, image_path, status, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    predicted_label,
                    float(predicted_confidence),
                    corrected_label,
                    1 if is_correct else 0,
                    modality,
                    sample_hash,
                    json.dumps(vector) if vector is not None else None,
                    image_path,
                    status,
                    now,
                ),
            )
            conn.commit()
            corr_id = cur.lastrowid
        finally:
            conn.close()

    return get_correction_by_id(corr_id)


def get_correction_by_id(corr_id: int) -> Optional[dict]:
    with _db_lock:
        conn = _get_conn()
        try:
            r = conn.execute(
                "SELECT * FROM gesture_corrections WHERE id = ?",
                (corr_id,),
            ).fetchone()
        finally:
            conn.close()
    return _row_to_correction(r) if r else None


def _row_to_correction(r: sqlite3.Row) -> dict:
    return {
        "id": r["id"],
        "predicted_label": r["predicted_label"],
        "predicted_confidence": round(float(r["predicted_confidence"]), 4),
        "corrected_label": r["corrected_label"],
        "is_correct": bool(r["is_correct"]),
        "modality": r["modality"],
        "sample_hash": r["sample_hash"],
        "has_vector": r["vector_json"] is not None,
        "image_path": r["image_path"],
        "status": r["status"],
        "review_note": r["review_note"],
        "created_at": r["created_at"],
        "reviewed_at": r["reviewed_at"],
    }


def list_corrections(status: Optional[str] = None, limit: int = 100) -> list[dict]:
    with _db_lock:
        conn = _get_conn()
        try:
            if status:
                rows = conn.execute(
                    "SELECT * FROM gesture_corrections WHERE status = ? ORDER BY id DESC LIMIT ?",
                    (status, limit),
                ).fetchall()
            else:
                rows = conn.execute(
                    "SELECT * FROM gesture_corrections ORDER BY id DESC LIMIT ?",
                    (limit,),
                ).fetchall()
        finally:
            conn.close()
    return [_row_to_correction(r) for r in rows]


def review_correction(corr_id: int, decision: str, review_note: str = "") -> dict:
    """
    Approve or reject a pending correction.
    Only approved corrections are copied into `verified_training_samples`.
    """
    decision = decision.strip().lower()
    if decision not in ("approved", "rejected"):
        raise ValueError("decision must be 'approved' or 'rejected'.")

    now = _now_iso()
    with _db_lock:
        conn = _get_conn()
        try:
            r = conn.execute(
                "SELECT * FROM gesture_corrections WHERE id = ?",
                (corr_id,),
            ).fetchone()
            if not r:
                raise KeyError(f"Correction #{corr_id} not found.")
            if r["status"] == "confirmed":
                raise ValueError("Confirmed predictions do not require approval.")

            conn.execute(
                """
                UPDATE gesture_corrections
                SET status = ?, review_note = ?, reviewed_at = ?
                WHERE id = ?
                """,
                (decision, review_note.strip(), now, corr_id),
            )

            if decision == "approved":
                conn.execute(
                    """
                    INSERT OR IGNORE INTO gesture_labels (label, category, dialect, is_custom, created_at)
                    VALUES (?, 'Custom Corrected', 'Indian Sign Language (ISL)', 1, ?)
                    """,
                    (r["corrected_label"], now),
                )
                conn.execute(
                    """
                    INSERT OR IGNORE INTO verified_training_samples
                        (label, modality, sample_hash, vector_json, image_path, source_correction_id, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        r["corrected_label"],
                        r["modality"],
                        r["sample_hash"],
                        r["vector_json"],
                        r["image_path"],
                        corr_id,
                        now,
                    ),
                )

            conn.commit()
        finally:
            conn.close()

    return get_correction_by_id(corr_id)


def get_verified_samples(modality: str = "landmark") -> dict[str, list[dict]]:
    """Return all approved verified_training_samples grouped by label."""
    with _db_lock:
        conn = _get_conn()
        try:
            rows = conn.execute(
                """
                SELECT id, label, modality, sample_hash, vector_json, image_path, source_correction_id, created_at
                FROM verified_training_samples
                WHERE modality = ?
                ORDER BY id ASC
                """,
                (modality,),
            ).fetchall()
        finally:
            conn.close()

    grouped: dict[str, list[dict]] = {}
    for r in rows:
        grouped.setdefault(r["label"], []).append({
            "id": r["id"],
            "label": r["label"],
            "vector": json.loads(r["vector_json"]) if r["vector_json"] else None,
            "image_path": r["image_path"],
            "source_correction_id": r["source_correction_id"],
            "created_at": r["created_at"],
        })
    return grouped


def get_correction_counts() -> dict:
    with _db_lock:
        conn = _get_conn()
        try:
            counts = {}
            for st in ("pending", "approved", "rejected", "confirmed"):
                row = conn.execute(
                    "SELECT COUNT(*) AS cnt FROM gesture_corrections WHERE status = ?",
                    (st,),
                ).fetchone()
                counts[st] = row["cnt"]
            ver_rows = conn.execute(
                "SELECT label, COUNT(*) AS cnt FROM verified_training_samples GROUP BY label"
            ).fetchall()
        finally:
            conn.close()
    return {
        "by_status": counts,
        "verified_per_label": {r["label"]: r["cnt"] for r in ver_rows},
    }


# ── Model Versioning ──────────────────────────────────────────────────────────
def record_model_version(
    model_type: str,
    version_tag: str,
    checkpoint_path: str,
    classes: list[str],
    metrics: dict,
    sample_counts: dict,
    is_active: bool = True,
    notes: str = "",
) -> dict:
    now = _now_iso()
    with _db_lock:
        conn = _get_conn()
        try:
            if is_active:
                conn.execute(
                    "UPDATE model_versions SET is_active = 0 WHERE model_type = ?",
                    (model_type,),
                )
            cur = conn.execute(
                """
                INSERT INTO model_versions
                    (model_type, version_tag, checkpoint_path, classes_json, metrics_json,
                     sample_counts_json, is_active, notes, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    model_type,
                    version_tag,
                    checkpoint_path,
                    json.dumps(classes),
                    json.dumps(metrics),
                    json.dumps(sample_counts),
                    1 if is_active else 0,
                    notes,
                    now,
                ),
            )
            conn.commit()
            vid = cur.lastrowid
        finally:
            conn.close()
    return get_model_version(vid)


def get_model_version(version_id: int) -> Optional[dict]:
    with _db_lock:
        conn = _get_conn()
        try:
            r = conn.execute("SELECT * FROM model_versions WHERE id = ?", (version_id,)).fetchone()
        finally:
            conn.close()
    return _row_to_version(r) if r else None


def _row_to_version(r: sqlite3.Row) -> dict:
    return {
        "id": r["id"],
        "model_type": r["model_type"],
        "version_tag": r["version_tag"],
        "checkpoint_path": r["checkpoint_path"],
        "classes": json.loads(r["classes_json"]),
        "metrics": json.loads(r["metrics_json"]),
        "sample_counts": json.loads(r["sample_counts_json"]),
        "is_active": bool(r["is_active"]),
        "notes": r["notes"],
        "created_at": r["created_at"],
    }


def list_model_versions(model_type: Optional[str] = None) -> list[dict]:
    with _db_lock:
        conn = _get_conn()
        try:
            if model_type:
                rows = conn.execute(
                    "SELECT * FROM model_versions WHERE model_type = ? ORDER BY id DESC",
                    (model_type,),
                ).fetchall()
            else:
                rows = conn.execute(
                    "SELECT * FROM model_versions ORDER BY id DESC"
                ).fetchall()
        finally:
            conn.close()
    return [_row_to_version(r) for r in rows]


def set_active_model_version(version_id: int, model_type: str):
    with _db_lock:
        conn = _get_conn()
        try:
            conn.execute(
                "UPDATE model_versions SET is_active = 0 WHERE model_type = ?",
                (model_type,),
            )
            conn.execute(
                "UPDATE model_versions SET is_active = 1 WHERE id = ?",
                (version_id,),
            )
            conn.commit()
        finally:
            conn.close()
