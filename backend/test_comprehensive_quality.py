"""
Phase 7 Comprehensive Quality, Dictionary, SOS, Gemini Safety,
Dynamic Gesture & Performance Verification Suite.
"""

import os
import sys
import json
import time
import tempfile
import subprocess
from pathlib import Path

import numpy as np

BACKEND_DIR = Path(__file__).resolve().parent


def _run_subprocess_test(mode: str, g_dir: str, c_dir: str, db_path: str):
    env = os.environ.copy()
    env["GESTURE_DATA_DIR"] = g_dir
    env["CUSTOM_GESTURE_DATA_DIR"] = c_dir
    env["SIGNBRIDGE_DB_PATH"] = db_path
    proc = subprocess.run(
        [sys.executable, __file__, "--mode", mode],
        cwd=str(BACKEND_DIR),
        env=env,
        capture_output=True,
        text=True,
    )
    print(proc.stdout, end="")
    if proc.returncode != 0:
        print(proc.stderr)
        raise AssertionError(f"Mode {mode} failed with exit {proc.returncode}")


def mode_1_seed_and_train():
    sys.path.insert(0, str(BACKEND_DIR))
    import app as backend_app
    import gesture_model as gm

    client = backend_app.app.test_client()

    # 1. Verify monotonic class IDs + versioned backup on train
    gm.ensure_validated_active_model()
    st_before = client.get("/gesture-status").get_json()
    hello_id_before = st_before["class_to_id"]["HELLO"]

    rng = np.random.default_rng(314)
    namaste_base = np.linspace(-0.6, 0.8, 63, dtype=np.float32)
    for _ in range(6):
        vec = (namaste_base + rng.normal(0, 0.02, 63)).tolist()
        assert client.post("/collect", json={"label": "NAMASTE_TEST", "vector": vec}).status_code == 200

    # Duplicate exact vector check
    dup_resp = client.post("/collect", json={"label": "NAMASTE_TEST", "vector": vec}).get_json()
    assert dup_resp.get("duplicate") is True, dup_resp

    tr = client.post("/train").get_json()
    assert tr["status"] == "trained" and "NAMASTE_TEST" in tr["classes"], tr
    assert tr["class_to_id"]["HELLO"] == hello_id_before, (
        f"HELLO class_id shifted! {hello_id_before} -> {tr['class_to_id']['HELLO']}"
    )
    print(
        f"[PASS] Monotonic class IDs preserved (HELLO={hello_id_before}), duplicate skipped, "
        f"version={tr.get('version_tag')}, val_acc={tr['metrics']['heldout_val_accuracy']}"
    )

    # 2. Custom dynamic round-trip (A->B->A) vs static/other trajectory + OOD test
    assert client.post(
        "/custom-gestures",
        json={"label": "WAVE_RT", "gesture_type": "dynamic", "modality": "landmark"},
    ).status_code == 201
    assert client.post(
        "/custom-gestures",
        json={"label": "HOLD_RT", "gesture_type": "static", "modality": "landmark"},
    ).status_code == 201

    a = np.linspace(0.12, 0.36, 63, dtype=np.float32)
    b = np.linspace(-0.45, 0.75, 63, dtype=np.float32)
    for _ in range(6):
        seq = [
            (a + rng.normal(0, 0.02, 63)).tolist(),
            (b + rng.normal(0, 0.02, 63)).tolist(),
            (a + rng.normal(0, 0.02, 63)).tolist(),
        ]
        assert client.post("/custom-gestures/samples", json={"label": "WAVE_RT", "frames": seq}).status_code == 201
        static_v = (a + rng.normal(0, 0.02, 63)).tolist()
        assert client.post("/custom-gestures/samples", json={"label": "HOLD_RT", "vector": static_v}).status_code == 201

    tr_c = client.post("/custom-gestures/train", json={"modality": "landmark"})
    assert tr_c.status_code == 200, tr_c.data

    rt_pred = client.post(
        "/custom-gestures/test",
        json={"frames": [a.tolist(), b.tolist(), a.tolist()], "mode": "custom_only"},
    ).get_json()
    assert rt_pred["label"] == "WAVE_RT", rt_pred
    static_pred = client.post(
        "/custom-gestures/test",
        json={"vector": a.tolist(), "mode": "custom_only"},
    ).get_json()
    assert static_pred["label"] == "HOLD_RT", static_pred
    ood_pred = client.post(
        "/custom-gestures/test",
        json={"vector": (np.sin(np.arange(63)) * 8.0).tolist(), "mode": "custom_only"},
    ).get_json()
    assert ood_pred["is_unknown"] is True and ood_pred["label"] is None, ood_pred
    print("[PASS] Round-trip dynamic A->B->A trajectory distinguished from static + OOD rejected cleanly")

    # 3. ISL Dictionary categories, search, attribution, and import validation
    cats_resp = client.get("/isl-dictionary/categories").get_json()
    assert len(cats_resp["categories"]) == 14, cats_resp
    dict_resp = client.get("/isl-dictionary?q=namaste").get_json()
    assert any(s["isl_label"] == "NAMASTE" for s in dict_resp["signs"]), dict_resp
    assert dict_resp["signs"][0]["source_name"], dict_resp["signs"][0]

    imp_ok = client.post(
        "/isl-dictionary/import",
        json={
            "signs": [
                {
                    "isl_label": "SIGN LANGUAGE TEST",
                    "english_meaning": "Visual sign communication",
                    "category": "Common Expressions",
                    "description": "Alternating circular open hands in neutral space.",
                    "source_name": "ISLRTC Digital ISL Dictionary",
                    "attribution": "ISLRTC Govt. of India",
                    "license": "Educational Reference",
                }
            ]
        },
    ).get_json()
    assert imp_ok["inserted"] == 1, imp_ok

    # Duplicate import skipped
    imp_dup = client.post(
        "/isl-dictionary/import",
        json={
            "signs": [
                {
                    "isl_label": "SIGN LANGUAGE TEST",
                    "english_meaning": "Visual sign communication",
                    "category": "Common Expressions",
                    "description": "Alternating circular open hands in neutral space.",
                    "source_name": "ISLRTC Digital ISL Dictionary",
                    "attribution": "ISLRTC Govt. of India",
                }
            ]
        },
    ).get_json()
    assert imp_dup["skipped"] == 1, imp_dup

    # Missing attribution rejected with 400
    imp_bad = client.post(
        "/isl-dictionary/import",
        json={"signs": [{"isl_label": "BAD", "english_meaning": "x", "category": "Greetings", "description": "d"}]},
    )
    assert imp_bad.status_code == 400
    print(f"[PASS] ISL Dictionary 14 categories ({cats_resp['stats']['total_signs']} signs), search, attribution & import validation passed")

    # 4. Emergency SOS profile & alert persistence + Safe Gemini describe fallback
    assert client.post(
        "/emergency/profile",
        json={
            "full_name": "Riya Sharma",
            "blood_type": "B+",
            "medical_conditions": "Asthma",
            "contacts": [{"name": "Aarav", "relation": "Brother", "phone": "+919800000001"}],
        },
    ).status_code == 200
    alert_r = client.post(
        "/emergency/alert",
        json={"alert_type": "sos", "latitude": 19.076, "longitude": 72.8777, "message": "Need help"},
    )
    assert alert_r.status_code == 201 and alert_r.get_json()["profile"]["full_name"] == "Riya Sharma"

    import gemini_client
    desc_empty = gemini_client.describe_scene(b"")
    assert "unavailable" in desc_empty.lower() and "workspace desk" not in desc_empty.lower(), desc_empty
    print("[PASS] Emergency SOS DB persistence & honest describe_scene fallback (no fake rooms) verified")


def mode_2_verify_after_restart():
    sys.path.insert(0, str(BACKEND_DIR))
    import app as backend_app

    t0 = time.perf_counter()
    client = backend_app.app.test_client()
    boot_ms = round((time.perf_counter() - t0) * 1000.0, 1)

    # Verify custom NAMASTE_TEST & WAVE_RT & Emergency profile & Imported ISL sign all persisted after restart!
    samples = json.load(open(Path(os.environ["GESTURE_DATA_DIR"]) / "samples.json"))
    t1 = time.perf_counter()
    cls_res = client.post("/classify", json={"vector": samples["NAMASTE_TEST"][0]}).get_json()
    classify_ms = round((time.perf_counter() - t1) * 1000.0, 1)
    assert cls_res["label"] == "NAMASTE_TEST", cls_res

    a = np.linspace(0.12, 0.36, 63, dtype=np.float32).tolist()
    b = np.linspace(-0.45, 0.75, 63, dtype=np.float32).tolist()
    rt_res = client.post("/classify", json={"vector": a, "sequence": [a, b, a]}).get_json()
    assert rt_res["custom_gesture"]["label"] == "WAVE_RT", rt_res

    dict_res = client.get("/isl-dictionary?q=SIGN%20LANGUAGE%20TEST").get_json()
    assert any(s["isl_label"] == "SIGN LANGUAGE TEST" for s in dict_res["signs"]), dict_res

    ep_res = client.get("/emergency/profile").get_json()
    assert ep_res["profile"]["full_name"] == "Riya Sharma" and len(ep_res["recent_alerts"]) == 1, ep_res

    print(
        f"[PASS] Post-restart persistence verified: NAMASTE_TEST ({classify_ms}ms), "
        f"WAVE_RT dynamic sequence via /classify, ISL Dictionary import, and Emergency SOS profile. "
        f"(test_client init={boot_ms}ms)"
    )


if __name__ == "__main__":
    if "--mode" in sys.argv:
        m = sys.argv[sys.argv.index("--mode") + 1]
        if m == "1":
            mode_1_seed_and_train()
        elif m == "2":
            mode_2_verify_after_restart()
    else:
        import shutil
        with tempfile.TemporaryDirectory() as tmp_g, tempfile.TemporaryDirectory() as tmp_c, tempfile.TemporaryDirectory() as tmp_db:
            shutil.copy(BACKEND_DIR / "gesture_data" / "samples.json", Path(tmp_g) / "samples.json")
            shutil.copy(BACKEND_DIR / "gesture_data" / "model.pkl", Path(tmp_g) / "model.pkl")
            db_file = str(Path(tmp_db) / "test.db")
            _run_subprocess_test("1", tmp_g, tmp_c, db_file)
            _run_subprocess_test("2", tmp_g, tmp_c, db_file)
            print("\nALL PHASE 7 COMPREHENSIVE VERIFICATION CHECKS PASSED.")
