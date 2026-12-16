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
_thread_local = threading.local()
_open_conns: list[tuple[sqlite3.Connection, str]] = []


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _configure_conn(conn: sqlite3.Connection):
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA journal_mode = WAL")
    conn.execute("PRAGMA synchronous = NORMAL")
    conn.execute("PRAGMA temp_store = MEMORY")
    conn.execute("PRAGMA cache_size = -16000")


def _get_conn() -> sqlite3.Connection:
    """
    Reuse one WAL-mode SQLite connection per thread keyed by resolved DB_PATH.
    Falls back transparently if DB_PATH changes (e.g., isolated tests).
    """
    target_path = str(DB_PATH)
    cached = getattr(_thread_local, "conn_entry", None)
    if cached is not None:
        conn, path_str = cached
        if path_str == target_path:
            try:
                conn.execute("SELECT 1")
                return conn
            except sqlite3.Error:
                pass
        try:
            conn.close()
        except Exception:
            pass

    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(target_path, check_same_thread=False, timeout=15.0)
    _configure_conn(conn)
    _thread_local.conn_entry = (conn, target_path)
    _open_conns.append((conn, target_path))
    return conn


def _release_conn(_conn: sqlite3.Connection):
    """Keep thread-local pooled connection open for reuse (closed on process shutdown)."""
    return None


def close_all_connections():
    """Close all tracked SQLite connections cleanly on shutdown."""
    with _db_lock:
        while _open_conns:
            conn, _ = _open_conns.pop()
            try:
                conn.close()
            except Exception:
                pass
        _thread_local.conn_entry = None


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
                    class_id INTEGER,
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

                CREATE TABLE IF NOT EXISTS isl_signs (
                    sign_id TEXT PRIMARY KEY,
                    english_meaning TEXT NOT NULL,
                    isl_label TEXT NOT NULL UNIQUE,
                    category TEXT NOT NULL,
                    description TEXT NOT NULL,
                    reference_media_url TEXT,
                    media_type TEXT NOT NULL DEFAULT 'none',
                    media_status TEXT NOT NULL DEFAULT 'missing_reference_media',
                    source_name TEXT NOT NULL,
                    attribution TEXT NOT NULL,
                    license TEXT NOT NULL,
                    dataset_contributor TEXT,
                    verification_status TEXT NOT NULL DEFAULT 'verified',
                    recognition_supported INTEGER NOT NULL DEFAULT 0,
                    pose_frames_json TEXT,
                    tags_json TEXT,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_isl_cat ON isl_signs(category, isl_label);
                CREATE INDEX IF NOT EXISTS idx_isl_ver ON isl_signs(verification_status);
                CREATE INDEX IF NOT EXISTS idx_practice_prog_user ON isl_practice_progress(user_id, last_practiced_at DESC);
                CREATE INDEX IF NOT EXISTS idx_ver_mod_lbl ON verified_training_samples(modality, label);

                CREATE TABLE IF NOT EXISTS emergency_profiles (
                    user_id TEXT PRIMARY KEY,
                    full_name TEXT NOT NULL DEFAULT '',
                    blood_type TEXT NOT NULL DEFAULT '',
                    medical_conditions TEXT NOT NULL DEFAULT '',
                    emergency_notes TEXT NOT NULL DEFAULT '',
                    contacts_json TEXT NOT NULL DEFAULT '[]',
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS emergency_alerts (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id TEXT NOT NULL,
                    alert_type TEXT NOT NULL DEFAULT 'sos',
                    latitude REAL,
                    longitude REAL,
                    location_label TEXT,
                    message TEXT NOT NULL,
                    contacts_json TEXT NOT NULL DEFAULT '[]',
                    created_at TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_alerts_user ON emergency_alerts(user_id, id DESC);
                """
            )
            # Safe schema migration for existing gesture_labels without class_id
            cols = {
                r["name"]
                for r in conn.execute("PRAGMA table_info(gesture_labels)").fetchall()
            }
            if "class_id" not in cols:
                conn.execute("ALTER TABLE gesture_labels ADD COLUMN class_id INTEGER")
            conn.commit()
        finally:
            _release_conn(conn)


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
            _release_conn(conn)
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
            _release_conn(conn)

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
            _release_conn(conn)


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
            _release_conn(conn)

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
            _release_conn(conn)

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
            _release_conn(conn)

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
            _release_conn(conn)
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
            _release_conn(conn)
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
            _release_conn(conn)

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
            _release_conn(conn)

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
            _release_conn(conn)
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
            _release_conn(conn)
    return get_model_version(vid)


def get_model_version(version_id: int) -> Optional[dict]:
    with _db_lock:
        conn = _get_conn()
        try:
            r = conn.execute("SELECT * FROM model_versions WHERE id = ?", (version_id,)).fetchone()
        finally:
            _release_conn(conn)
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
            _release_conn(conn)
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
            _release_conn(conn)


# ── Persistent Gesture Labels & Monotonic Class IDs ───────────────────────────
def get_persisted_class_map() -> dict[str, int]:
    """Return persisted label -> class_id mapping from SQLite gesture_labels."""
    with _db_lock:
        conn = _get_conn()
        try:
            rows = conn.execute(
                "SELECT label, class_id FROM gesture_labels WHERE class_id IS NOT NULL ORDER BY class_id ASC"
            ).fetchall()
        finally:
            _release_conn(conn)
    return {str(r["label"]): int(r["class_id"]) for r in rows}


def sync_gesture_labels(
    classes: list[str],
    class_to_id: dict[str, int],
    base_labels: Optional[set[str]] = None,
    category: str = "Custom",
    dialect: str = "Indian Sign Language (ISL)",
):
    """Upsert gesture labels and monotonic class IDs into SQLite."""
    now = _now_iso()
    base_set = base_labels or set()
    with _db_lock:
        conn = _get_conn()
        try:
            for lbl in classes:
                cid = class_to_id.get(lbl)
                is_custom = 0 if lbl in base_set else 1
                cat = "Base Dataset" if lbl in base_set else category
                conn.execute(
                    """
                    INSERT INTO gesture_labels (label, class_id, category, dialect, is_custom, created_at)
                    VALUES (?, ?, ?, ?, ?, ?)
                    ON CONFLICT(label) DO UPDATE SET
                        class_id = COALESCE(gesture_labels.class_id, excluded.class_id)
                    """,
                    (lbl, cid, cat, dialect, is_custom, now),
                )
            conn.commit()
        finally:
            _release_conn(conn)


def upsert_gesture_label(
    label: str,
    class_id: Optional[int] = None,
    category: str = "Custom",
    dialect: str = "Indian Sign Language (ISL)",
    is_custom: int = 1,
):
    now = _now_iso()
    with _db_lock:
        conn = _get_conn()
        try:
            conn.execute(
                """
                INSERT INTO gesture_labels (label, class_id, category, dialect, is_custom, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                ON CONFLICT(label) DO UPDATE SET
                    class_id = COALESCE(excluded.class_id, gesture_labels.class_id),
                    category = CASE WHEN excluded.category != '' THEN excluded.category ELSE gesture_labels.category END
                """,
                (label, class_id, category, dialect, is_custom, now),
            )
            conn.commit()
        finally:
            _release_conn(conn)


# ── ISL Dictionary Storage (Separate from Gesture Recognition Model) ──────────
def _row_to_isl_sign(r: sqlite3.Row) -> dict:
    return {
        "sign_id": r["sign_id"],
        "english_meaning": r["english_meaning"],
        "isl_label": r["isl_label"],
        "category": r["category"],
        "description": r["description"],
        "reference_media_url": r["reference_media_url"],
        "media_type": r["media_type"],
        "media_status": r["media_status"],
        "source_name": r["source_name"],
        "attribution": r["attribution"],
        "license": r["license"],
        "dataset_contributor": r["dataset_contributor"],
        "verification_status": r["verification_status"],
        "recognition_supported": bool(r["recognition_supported"]),
        "pose_frames": json.loads(r["pose_frames_json"]) if r["pose_frames_json"] else None,
        "tags": json.loads(r["tags_json"]) if r["tags_json"] else [],
        "created_at": r["created_at"],
        "updated_at": r["updated_at"],
    }


def upsert_isl_signs_batch(items: list[dict], skip_duplicates: bool = True) -> dict:
    """Insert or update ISL dictionary entries cleanly with duplicate detection."""
    now = _now_iso()
    inserted = 0
    updated = 0
    skipped = 0
    errors: list[str] = []

    with _db_lock:
        conn = _get_conn()
        try:
            for item in items:
                sign_id = (item.get("sign_id") or "").strip()
                isl_label = (item.get("isl_label") or "").strip().upper()
                english_meaning = (item.get("english_meaning") or "").strip()
                category = (item.get("category") or "").strip()
                description = (item.get("description") or "").strip()
                if not sign_id or not isl_label or not english_meaning or not category:
                    errors.append(f"Skipped incomplete entry: {item}")
                    continue

                existing = conn.execute(
                    "SELECT sign_id, verification_status, pose_frames_json FROM isl_signs WHERE isl_label = ? OR sign_id = ?",
                    (isl_label, sign_id),
                ).fetchone()

                if existing and skip_duplicates:
                    skipped += 1
                    continue

                pose_json = (
                    json.dumps(item["pose_frames"])
                    if item.get("pose_frames")
                    else (existing["pose_frames_json"] if existing else None)
                )
                tags_json = json.dumps(item.get("tags") or [])
                media_url = item.get("reference_media_url")
                media_type = item.get("media_type") or ("pose_landmarks" if pose_json else "none")
                media_status = item.get("media_status") or (
                    "verified_pose" if pose_json else "missing_reference_media"
                )
                ver_status = item.get("verification_status") or "verified"

                if existing:
                    conn.execute(
                        """
                        UPDATE isl_signs
                        SET english_meaning = ?, category = ?, description = ?,
                            reference_media_url = COALESCE(?, reference_media_url),
                            media_type = ?, media_status = ?,
                            source_name = ?, attribution = ?, license = ?,
                            dataset_contributor = ?, verification_status = ?,
                            recognition_supported = ?, pose_frames_json = ?, tags_json = ?, updated_at = ?
                        WHERE sign_id = ?
                        """,
                        (
                            english_meaning, category, description, media_url,
                            media_type, media_status,
                            item.get("source_name") or "ISLRTC / AI4Bharat INCLUDE",
                            item.get("attribution") or "",
                            item.get("license") or "CC-BY-4.0 / Public Reference",
                            item.get("dataset_contributor") or "",
                            ver_status,
                            1 if item.get("recognition_supported") else 0,
                            pose_json, tags_json, now, existing["sign_id"],
                        ),
                    )
                    updated += 1
                else:
                    conn.execute(
                        """
                        INSERT INTO isl_signs (
                            sign_id, english_meaning, isl_label, category, description,
                            reference_media_url, media_type, media_status,
                            source_name, attribution, license, dataset_contributor,
                            verification_status, recognition_supported, pose_frames_json, tags_json,
                            created_at, updated_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            sign_id, english_meaning, isl_label, category, description,
                            media_url, media_type, media_status,
                            item.get("source_name") or "ISLRTC / AI4Bharat INCLUDE",
                            item.get("attribution") or "",
                            item.get("license") or "CC-BY-4.0 / Public Reference",
                            item.get("dataset_contributor") or "",
                            ver_status,
                            1 if item.get("recognition_supported") else 0,
                            pose_json, tags_json, now, now,
                        ),
                    )
                    inserted += 1
            conn.commit()
        finally:
            _release_conn(conn)

    return {"inserted": inserted, "updated": updated, "skipped": skipped, "errors": errors}


def list_isl_signs(
    category: Optional[str] = None,
    query: Optional[str] = None,
    verification_status: Optional[str] = None,
    media_status: Optional[str] = None,
    recognition_only: bool = False,
    limit: int = 500,
    offset: int = 0,
) -> list[dict]:
    clauses = []
    params: list = []
    if category and category.lower() != "all":
        clauses.append("category = ?")
        params.append(category)
    if verification_status and verification_status.lower() != "all":
        clauses.append("verification_status = ?")
        params.append(verification_status)
    if media_status and media_status.lower() != "all":
        clauses.append("media_status = ?")
        params.append(media_status)
    if recognition_only:
        clauses.append("recognition_supported = 1")
    if query and query.strip():
        q = f"%{query.strip().lower()}%"
        clauses.append("(LOWER(isl_label) LIKE ? OR LOWER(english_meaning) LIKE ? OR LOWER(description) LIKE ? OR LOWER(tags_json) LIKE ?)")
        params.extend([q, q, q, q])

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    safe_limit = max(1, min(1000, int(limit)))
    safe_offset = max(0, int(offset))
    params.extend([safe_limit, safe_offset])
    with _db_lock:
        conn = _get_conn()
        try:
            rows = conn.execute(
                f"SELECT * FROM isl_signs {where_sql} ORDER BY category ASC, isl_label ASC LIMIT ? OFFSET ?",
                tuple(params),
            ).fetchall()
        finally:
            _release_conn(conn)
    return [_row_to_isl_sign(r) for r in rows]


def verify_isl_sign(
    sign_id: str,
    verification_status: str,
    media_status: Optional[str] = None,
    reference_media_url: Optional[str] = None,
) -> Optional[dict]:
    now = _now_iso()
    with _db_lock:
        conn = _get_conn()
        try:
            row = conn.execute("SELECT * FROM isl_signs WHERE sign_id = ?", (sign_id,)).fetchone()
            if not row:
                return None
            new_media_status = media_status or row["media_status"]
            new_media_url = reference_media_url if reference_media_url is not None else row["reference_media_url"]
            new_media_type = "video" if (new_media_url and new_media_url.endswith(".mp4")) else (
                "image" if new_media_url else row["media_type"]
            )
            conn.execute(
                """
                UPDATE isl_signs
                SET verification_status = ?, media_status = ?, reference_media_url = ?, media_type = ?, updated_at = ?
                WHERE sign_id = ?
                """,
                (verification_status, new_media_status, new_media_url, new_media_type, now, sign_id),
            )
            conn.commit()
            updated = conn.execute("SELECT * FROM isl_signs WHERE sign_id = ?", (sign_id,)).fetchone()
        finally:
            _release_conn(conn)
    return _row_to_isl_sign(updated) if updated else None


def sync_isl_recognition_support(recognized_labels: set[str], pose_lookup: Optional[dict[str, list]] = None):
    """Synchronize recognition_supported flags & pose references against active trained classes."""
    upper_labels = {lbl.strip().upper() for lbl in recognized_labels}
    now = _now_iso()
    with _db_lock:
        conn = _get_conn()
        try:
            rows = conn.execute("SELECT sign_id, isl_label, pose_frames_json, media_status FROM isl_signs").fetchall()
            for r in rows:
                lbl = r["isl_label"].upper()
                supported = 1 if lbl in upper_labels else 0
                pose_json = r["pose_frames_json"]
                m_status = r["media_status"]
                if pose_lookup and lbl in pose_lookup and not pose_json:
                    pose_json = json.dumps(pose_lookup[lbl])
                    if m_status == "missing_reference_media":
                        m_status = "verified_pose"
                conn.execute(
                    "UPDATE isl_signs SET recognition_supported = ?, pose_frames_json = ?, media_status = ?, updated_at = ? WHERE sign_id = ?",
                    (supported, pose_json, m_status, now, r["sign_id"]),
                )
            conn.commit()
        finally:
            _release_conn(conn)


def get_isl_dictionary_stats() -> dict:
    with _db_lock:
        conn = _get_conn()
        try:
            total = conn.execute("SELECT COUNT(*) FROM isl_signs").fetchone()[0]
            verified = conn.execute("SELECT COUNT(*) FROM isl_signs WHERE verification_status = 'verified'").fetchone()[0]
            rec_count = conn.execute("SELECT COUNT(*) FROM isl_signs WHERE recognition_supported = 1").fetchone()[0]
            with_media = conn.execute("SELECT COUNT(*) FROM isl_signs WHERE media_status != 'missing_reference_media'").fetchone()[0]
            cat_rows = conn.execute(
                "SELECT category, COUNT(*) AS cnt FROM isl_signs GROUP BY category ORDER BY category ASC"
            ).fetchall()
        finally:
            _release_conn(conn)
    return {
        "total_signs": total,
        "verified_signs": verified,
        "recognition_supported_signs": rec_count,
        "signs_with_media": with_media,
        "missing_media_signs": total - with_media,
        "categories": {r["category"]: r["cnt"] for r in cat_rows},
    }


# ── Emergency SOS Profiles & Alerts ───────────────────────────────────────────
def get_emergency_profile(user_id: str = "default") -> dict:
    with _db_lock:
        conn = _get_conn()
        try:
            row = conn.execute("SELECT * FROM emergency_profiles WHERE user_id = ?", (user_id,)).fetchone()
        finally:
            _release_conn(conn)
    if not row:
        return {
            "user_id": user_id,
            "full_name": "",
            "blood_type": "",
            "medical_conditions": "",
            "emergency_notes": "",
            "contacts": [],
            "updated_at": None,
            "configured": False,
        }
    return {
        "user_id": row["user_id"],
        "full_name": row["full_name"],
        "blood_type": row["blood_type"],
        "medical_conditions": row["medical_conditions"],
        "emergency_notes": row["emergency_notes"],
        "contacts": json.loads(row["contacts_json"] or "[]"),
        "updated_at": row["updated_at"],
        "configured": bool(row["full_name"] or json.loads(row["contacts_json"] or "[]")),
    }


def save_emergency_profile(
    user_id: str,
    full_name: str,
    blood_type: str,
    medical_conditions: str,
    emergency_notes: str,
    contacts: list[dict],
) -> dict:
    now = _now_iso()
    with _db_lock:
        conn = _get_conn()
        try:
            conn.execute(
                """
                INSERT INTO emergency_profiles (
                    user_id, full_name, blood_type, medical_conditions,
                    emergency_notes, contacts_json, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(user_id) DO UPDATE SET
                    full_name = excluded.full_name,
                    blood_type = excluded.blood_type,
                    medical_conditions = excluded.medical_conditions,
                    emergency_notes = excluded.emergency_notes,
                    contacts_json = excluded.contacts_json,
                    updated_at = excluded.updated_at
                """,
                (
                    user_id,
                    full_name.strip(),
                    blood_type.strip(),
                    medical_conditions.strip(),
                    emergency_notes.strip(),
                    json.dumps(contacts),
                    now,
                ),
            )
            conn.commit()
        finally:
            _release_conn(conn)
    return get_emergency_profile(user_id)


def record_emergency_alert(
    user_id: str,
    alert_type: str,
    message: str,
    latitude: Optional[float] = None,
    longitude: Optional[float] = None,
    location_label: Optional[str] = None,
    contacts: Optional[list[dict]] = None,
) -> dict:
    now = _now_iso()
    with _db_lock:
        conn = _get_conn()
        try:
            cur = conn.execute(
                """
                INSERT INTO emergency_alerts (
                    user_id, alert_type, latitude, longitude, location_label,
                    message, contacts_json, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    user_id,
                    alert_type,
                    latitude,
                    longitude,
                    location_label,
                    message,
                    json.dumps(contacts or []),
                    now,
                ),
            )
            conn.commit()
            aid = cur.lastrowid
        finally:
            _release_conn(conn)
    return {
        "id": aid,
        "user_id": user_id,
        "alert_type": alert_type,
        "latitude": latitude,
        "longitude": longitude,
        "location_label": location_label,
        "message": message,
        "contacts": contacts or [],
        "created_at": now,
    }


def list_emergency_alerts(user_id: str = "default", limit: int = 10) -> list[dict]:
    with _db_lock:
        conn = _get_conn()
        try:
            rows = conn.execute(
                "SELECT * FROM emergency_alerts WHERE user_id = ? ORDER BY id DESC LIMIT ?",
                (user_id, limit),
            ).fetchall()
        finally:
            _release_conn(conn)
    return [
        {
            "id": r["id"],
            "user_id": r["user_id"],
            "alert_type": r["alert_type"],
            "latitude": r["latitude"],
            "longitude": r["longitude"],
            "location_label": r["location_label"],
            "message": r["message"],
            "contacts": json.loads(r["contacts_json"] or "[]"),
            "created_at": r["created_at"],
        }
        for r in rows
    ]
