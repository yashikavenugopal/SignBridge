"""
Stage 5 End-to-End Integration Test Suite for SignBridgeAI:
- Feature 1: Two-Way Conversation Mode (persistence, ISL Speech-to-Sign, Sign-to-Text/Sentence)
- Feature 2: Personal ISL Trainer (curriculum honesty, geometric+ML evaluation, progress persistence across restart)
- Feature 3: Gesture Correction, Review, Controlled Retraining, Versioning, Restart Persistence & Rollback
- Preservation: Existing Hugging Face fingerspell & landmark models continue working intact.
"""

import os
import sys
import json
import shutil
import tempfile
import subprocess
from pathlib import Path

import numpy as np

BACKEND_DIR = Path(__file__).resolve().parent


def _run_stage(stage: str, g_dir: str, c_dir: str, db_path: str):
    env = os.environ.copy()
    env["GESTURE_DATA_DIR"] = g_dir
    env["CUSTOM_GESTURE_DATA_DIR"] = c_dir
    env["SIGNBRIDGE_DB_PATH"] = db_path
    proc = subprocess.run(
        [sys.executable, __file__, "--stage", stage],
        cwd=str(BACKEND_DIR),
        env=env,
        capture_output=True,
        text=True,
    )
    print(proc.stdout, end="")
    if proc.returncode != 0:
        print(proc.stderr)
        raise AssertionError(f"Stage {stage} failed with code {proc.returncode}")


def stage_1():
    import app as backend_app
    client = backend_app.app.test_client()

    # ── Preserve existing HF & landmark baseline ──────────────────────────────
    fs = client.get("/fingerspell/status").get_json()
    assert fs["model_ready"] is True and fs["num_classes"] == 26
    gs = client.get("/gesture-status").get_json()
    assert gs["model_trained"] is True

    # ── Feature 1: Two-Way Conversation Persistence & Speech-to-ISL ──────────
    r_sts = client.post("/speech-to-sign", json={
        "text": "Hello, how are you?",
        "dialect": "Indian Sign Language (ISL)",
        "allow_fingerspelling": False,
    })
    assert r_sts.status_code == 200
    sts = r_sts.get_json()
    assert sts["glosses"] == ["HELLO", "YOU", "HOW"]
    assert sts["sequence"][0]["status"] == "supported"
    assert sts["sequence"][1]["status"] == "unsupported"

    assert client.post("/conversation/messages", json={
        "session_id": "test-conv",
        "sender": "hearing",
        "mode": "spoken",
        "dialect": "Indian Sign Language (ISL)",
        "raw_text": "Hello, how are you?",
        "glosses": sts["glosses"],
        "isl_summary": sts["summary"],
    }).status_code == 201

    assert client.post("/conversation/messages", json={
        "session_id": "test-conv",
        "sender": "deaf",
        "mode": "signed",
        "dialect": "Indian Sign Language (ISL)",
        "raw_text": "Hello, thank you very much!",
        "glosses": ["HELLO", "THANK YOU"],
    }).status_code == 201

    # ── Feature 2: Personal ISL Trainer Curriculum & Evaluation ──────────────
    curr = client.get("/isl-trainer/curriculum").get_json()
    cats = {c["id"]: c for c in curr["categories"]}
    assert cats["Greetings"]["verified_available"] is True
    assert cats["Numbers"]["verified_available"] is False
    assert cats["Alphabets and Fingerspelling"]["verified_available"] is False

    samples = json.load(open(Path(os.environ["GESTURE_DATA_DIR"]) / "samples.json"))
    hello_vec = samples["HELLO"][0]
    water_vec = samples["WATER"][0]

    eval_ok = client.post("/isl-trainer/evaluate", json={
        "user_id": "student_1",
        "target_sign": "HELLO",
        "category": "Greetings",
        "vector": hello_vec,
    }).get_json()
    assert eval_ok["matched"] is True and eval_ok["pose_similarity"] >= 0.90, eval_ok

    eval_miss = client.post("/isl-trainer/evaluate", json={
        "user_id": "student_1",
        "target_sign": "HELLO",
        "category": "Greetings",
        "vector": water_vec,
    }).get_json()
    assert eval_miss["matched"] is False, eval_miss
    print(f"[STAGE 1] ISL Trainer: HELLO match={eval_ok['matched']} (pose={eval_ok['pose_similarity']}), mismatch={eval_miss['matched']}")

    # ── Feature 3: Gesture Correction, Review & Controlled Retraining ────────
    # Confirm correct prediction
    r_conf = client.post("/corrections/submit", json={
        "predicted_label": "HELLO",
        "predicted_confidence": 0.95,
        "is_correct": True,
        "modality": "landmark",
        "vector": hello_vec,
    })
    assert r_conf.status_code == 201 and r_conf.get_json()["status"] == "confirmed"

    # Reject duplicate submission
    r_dup = client.post("/corrections/submit", json={
        "predicted_label": "HELLO",
        "predicted_confidence": 0.95,
        "is_correct": True,
        "modality": "landmark",
        "vector": hello_vec,
    })
    assert r_dup.status_code == 409

    # Reject invalid vector
    assert client.post("/corrections/submit", json={
        "predicted_label": "HELLO",
        "is_correct": False,
        "corrected_label": "NAMASTE_NEW",
        "vector": [1.0, 2.0],
    }).status_code == 400

    # Submit 6 pending corrections for a new ISL sign NAMASTE_NEW
    rng = np.random.default_rng(77)
    namaste_base = np.linspace(-0.7, 0.85, 63, dtype=np.float32)
    corr_ids = []
    for _ in range(6):
        vec = (namaste_base + rng.normal(0, 0.02, 63)).tolist()
        rc = client.post("/corrections/submit", json={
            "predicted_label": "NO",
            "predicted_confidence": 0.52,
            "is_correct": False,
            "corrected_label": "NAMASTE_NEW",
            "modality": "landmark",
            "vector": vec,
        })
        assert rc.status_code == 201 and rc.get_json()["status"] == "pending"
        corr_ids.append(rc.get_json()["id"])

    # Unverified pending corrections MUST NOT allow retraining yet
    assert client.post("/corrections/retrain", json={}).status_code == 400

    # Approve all 6 pending corrections
    for cid in corr_ids:
        rev = client.post(f"/corrections/{cid}/review", json={"decision": "approved"})
        assert rev.status_code == 200 and rev.get_json()["status"] == "approved"

    # Controlled retraining promotes v2 and preserves v1_baseline
    ret = client.post("/corrections/retrain", json={"notes": "Approved NAMASTE_NEW corrections"})
    assert ret.status_code == 200, ret.data
    ret_data = ret.get_json()
    assert ret_data["promoted"] is True and ret_data["version"]["version_tag"] == "v2"
    assert "NAMASTE_NEW" in ret_data["version"]["classes"]
    assert "HELLO" in ret_data["version"]["classes"]

    # Verify immediate prediction of NAMASTE_NEW + HELLO
    assert client.post("/classify", json={"vector": namaste_base.tolist()}).get_json()["label"] == "NAMASTE_NEW"
    assert client.post("/classify", json={"vector": hello_vec}).get_json()["label"] == "HELLO"
    print(f"[STAGE 1] Controlled retrain promoted {ret_data['version']['version_tag']} (val_acc={ret_data['metrics']['heldout_val_accuracy']})")


def stage_2():
    """Fresh subprocess simulating backend restart — checks persistence of conversation, progress, and v2 model."""
    import app as backend_app
    client = backend_app.app.test_client()

    # Conversation history persisted across restart
    conv = client.get("/conversation/history?session_id=test-conv").get_json()
    assert len(conv["messages"]) == 2
    assert conv["messages"][0]["sender"] == "hearing"
    assert conv["messages"][1]["mode"] == "signed"
    assert client.delete("/conversation/history?session_id=test-conv").status_code == 200
    assert len(client.get("/conversation/history?session_id=test-conv").get_json()["messages"]) == 0

    # ISL Trainer progress persisted across restart
    prog = client.get("/isl-trainer/progress?user_id=student_1").get_json()
    assert "HELLO" in prog["learned_signs"]
    assert prog["summary"]["total_attempts"] == 2
    assert prog["summary"]["total_recognized"] == 1

    # Retrained v2 model & NAMASTE_NEW persisted across restart
    namaste_base = np.linspace(-0.7, 0.85, 63, dtype=np.float32)
    res_new = client.post("/classify", json={"vector": namaste_base.tolist()}).get_json()
    assert res_new["label"] == "NAMASTE_NEW", res_new

    samples = json.load(open(Path(os.environ["GESTURE_DATA_DIR"]) / "samples.json"))
    assert client.post("/classify", json={"vector": samples["HELLO"][0]}).get_json()["label"] == "HELLO"

    # Rollback to v1_baseline
    versions = client.get("/models/versions").get_json()["versions"]
    v1 = next(v for v in versions if v["version_tag"] == "v1_baseline")
    rb = client.post("/models/rollback", json={"version_id": v1["id"]})
    assert rb.status_code == 200, rb.data
    assert rb.get_json()["active_version"]["version_tag"] == "v1_baseline"
    print("[STAGE 2 - RESTART 1] Conversation, ISL Progress, and v2 Model persisted; rolled back to v1_baseline")


def stage_3():
    """Second restart — confirms rollback to v1_baseline persisted and HF model still works."""
    import app as backend_app
    client = backend_app.app.test_client()

    versions = client.get("/models/versions").get_json()["versions"]
    active = next(v for v in versions if v["is_active"])
    assert active["version_tag"] == "v1_baseline"

    gs = client.get("/gesture-status").get_json()
    assert "NAMASTE_NEW" not in gs["classes"] and "HELLO" in gs["classes"]

    samples = json.load(open(Path(os.environ["GESTURE_DATA_DIR"]) / "samples.json"))
    assert client.post("/classify", json={"vector": samples["HELLO"][0]}).get_json()["label"] == "HELLO"

    # Original Hugging Face model intact
    fs = client.get("/fingerspell/status").get_json()
    assert fs["model_ready"] is True and fs["num_classes"] == 26
    print("[STAGE 3 - RESTART 2] Rollback to v1_baseline persisted; HELLO & 26-class HF model verified")


if __name__ == "__main__":
    if "--stage" in sys.argv:
        st = sys.argv[sys.argv.index("--stage") + 1]
        if st == "1":
            stage_1()
        elif st == "2":
            stage_2()
        elif st == "3":
            stage_3()
    else:
        with tempfile.TemporaryDirectory() as tmp_g, tempfile.TemporaryDirectory() as tmp_c, tempfile.TemporaryDirectory() as tmp_db:
            shutil.copy(BACKEND_DIR / "gesture_data" / "samples.json", Path(tmp_g) / "samples.json")
            shutil.copy(BACKEND_DIR / "gesture_data" / "model.pkl", Path(tmp_g) / "model.pkl")
            db_file = str(Path(tmp_db) / "test_signbridge.db")
            _run_stage("1", tmp_g, tmp_c, db_file)
            _run_stage("2", tmp_g, tmp_c, db_file)
            _run_stage("3", tmp_g, tmp_c, db_file)
            print("\nALL STAGE 5 INTEGRATION & PERSISTENCE TESTS PASSED.")
