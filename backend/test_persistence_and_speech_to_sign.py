"""
Subprocess-based restart persistence, incremental retraining, unknown handling,
and Speech-to-Sign end-to-end verification test suite.
"""

import io
import os
import sys
import json
import shutil
import base64
import tempfile
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

BACKEND_DIR = Path(__file__).resolve().parent


def _b64_img(img: Image.Image) -> str:
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=92)
    return "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode("ascii")


def _peace_img(v: int = 0) -> str:
    img = Image.new("RGB", (224, 224), (235, 220, 200))
    d = ImageDraw.Draw(img)
    dx = (v % 4) * 4 - 6
    d.ellipse([75 + dx, 120, 145 + dx, 185], fill=(175, 125, 95))
    d.line([(98 + dx, 130), (72 + dx, 42)], fill=(175, 125, 95), width=16)
    d.line([(124 + dx, 130), (154 + dx, 44)], fill=(175, 125, 95), width=16)
    return _b64_img(img)


def _fist_img(v: int = 0) -> str:
    img = Image.new("RGB", (224, 224), (55, 75, 65))
    d = ImageDraw.Draw(img)
    dx = (v % 4) * 4 - 6
    d.rounded_rectangle([68 + dx, 78, 156 + dx, 166], radius=28, fill=(210, 160, 130))
    return _b64_img(img)


def _wave_imgs(v: int = 0) -> list[str]:
    frames = []
    for ox in (-36, -12, 16, 40):
        img = Image.new("RGB", (224, 224), (215, 225, 235))
        d = ImageDraw.Draw(img)
        cx = 112 + ox + (v % 3) * 3
        d.ellipse([cx - 28, 108, cx + 28, 166], fill=(165, 115, 90))
        for fx in (-22, -7, 8, 22):
            d.line([(cx + fx, 118), (cx + fx + ox // 4, 60)], fill=(165, 115, 90), width=10)
        frames.append(_b64_img(img))
    return frames


def _run_stage(stage: str, g_dir: str, c_dir: str):
    env = os.environ.copy()
    env["GESTURE_DATA_DIR"] = g_dir
    env["CUSTOM_GESTURE_DATA_DIR"] = c_dir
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
    rng = np.random.default_rng(101)

    # Train new landmark gesture LOVE alongside existing 38 classes
    love_base = np.linspace(-0.8, 0.9, 63, dtype=np.float32)
    for _ in range(6):
        vec = (love_base + rng.normal(0, 0.02, 63)).tolist()
        assert client.post("/collect", json={"label": "LOVE", "vector": vec}).status_code == 200

    r = client.post("/train")
    assert r.status_code == 200, r.data
    tr = r.get_json()
    assert "LOVE" in tr["classes"] and "HELLO" in tr["classes"]
    print(f"[STAGE 1] Landmark trained ({len(tr['classes'])} classes, heldout_val_acc={tr['metrics']['heldout_val_accuracy']})")

    # Train 2 custom HF gestures
    assert client.post("/custom-gestures", json={"label": "PEACE_SIGN", "gesture_type": "static", "modality": "image"}).status_code == 201
    assert client.post("/custom-gestures", json={"label": "FIST_STOP", "gesture_type": "static", "modality": "image"}).status_code == 201
    for i in range(6):
        assert client.post("/custom-gestures/samples", json={"label": "PEACE_SIGN", "image": _peace_img(i)}).status_code == 201
        assert client.post("/custom-gestures/samples", json={"label": "FIST_STOP", "image": _fist_img(i)}).status_code == 201

    r = client.post("/custom-gestures/train", json={"modality": "image", "epochs": 25})
    assert r.status_code == 200, r.data
    print(f"[STAGE 1] HF custom trained: {r.get_json()['metrics']}")


def stage_2():
    """Fresh process simulating backend restart — must recognize LOVE, HELLO, PEACE_SIGN, FIST_STOP without retraining."""
    import app as backend_app
    client = backend_app.app.test_client()

    # Check status remembered after restart
    st = client.get("/gesture-status").get_json()
    assert st["model_trained"] is True and "LOVE" in st["classes"] and "HELLO" in st["classes"], st

    samples = json.load(open(Path(os.environ["GESTURE_DATA_DIR"]) / "samples.json"))
    hello_res = client.post("/classify", json={"vector": samples["HELLO"][0]}).get_json()
    assert hello_res["label"] == "HELLO", hello_res

    love_res = client.post("/classify", json={"vector": samples["LOVE"][0]}).get_json()
    assert love_res["label"] == "LOVE", love_res
    print(f"[STAGE 2 - RESTART 1] Remembered HELLO (conf={hello_res['confidence']}) & LOVE (conf={love_res['confidence']})")

    # Verify custom HF gestures remembered after restart
    p_res = client.post("/custom-gestures/test", json={"image": _peace_img(9), "mode": "custom_only"}).get_json()
    assert p_res["label"] == "PEACE_SIGN", p_res
    f_res = client.post("/custom-gestures/test", json={"image": _fist_img(9), "mode": "custom_only"}).get_json()
    assert f_res["label"] == "FIST_STOP", f_res
    print(f"[STAGE 2 - RESTART 1] Remembered HF PEACE_SIGN ({p_res['confidence']}) & FIST_STOP ({f_res['confidence']})")

    # Incrementally add another gesture to both systems
    rng = np.random.default_rng(202)
    stop_base = np.linspace(1.1, -1.2, 63, dtype=np.float32)
    for _ in range(6):
        vec = (stop_base + rng.normal(0, 0.02, 63)).tolist()
        assert client.post("/collect", json={"label": "STOP_SIGN", "vector": vec}).status_code == 200
    r = client.post("/train")
    assert r.status_code == 200
    tr2 = r.get_json()
    assert "LOVE" in tr2["classes"] and "STOP_SIGN" in tr2["classes"] and "HELLO" in tr2["classes"]

    assert client.post("/custom-gestures", json={"label": "WAVE_BYE", "gesture_type": "dynamic", "modality": "image"}).status_code == 201
    for i in range(6):
        assert client.post("/custom-gestures/samples", json={"label": "WAVE_BYE", "images": _wave_imgs(i)}).status_code == 201
    r = client.post("/custom-gestures/train", json={"modality": "image", "epochs": 25})
    assert r.status_code == 200
    print(f"[STAGE 2] Incremental retrain complete: LM={len(tr2['classes'])} classes, HF={r.get_json()['classes']}")


def stage_3():
    """Second fresh process simulating another restart — verifies old + new + pretrained + unknown + Speech-to-Sign."""
    import app as backend_app
    client = backend_app.app.test_client()

    samples = json.load(open(Path(os.environ["GESTURE_DATA_DIR"]) / "samples.json"))
    for lbl in ("HELLO", "LOVE", "STOP_SIGN"):
        r = client.post("/classify", json={"vector": samples[lbl][-1]}).get_json()
        assert r["label"] == lbl, (lbl, r)
    print("[STAGE 3 - RESTART 2] Recognized HELLO, LOVE, and STOP_SIGN together after second restart")

    # Unknown OOD landmark vector rejected
    unk_vec = (np.sin(np.arange(63)) * 5.0).tolist()
    unk_res = client.post("/classify", json={"vector": unk_vec}).get_json()
    assert unk_res["is_unknown"] is True and unk_res["label"] is None, unk_res
    print(f"[STAGE 3] Unknown landmark gesture safely rejected (conf={unk_res['confidence']}, sim={unk_res['centroid_similarity']})")

    # Verify all 3 HF custom gestures + original 26-class HF fingerspell
    assert client.post("/custom-gestures/test", json={"image": _peace_img(10), "mode": "custom_only"}).get_json()["label"] == "PEACE_SIGN"
    assert client.post("/custom-gestures/test", json={"image": _fist_img(10), "mode": "custom_only"}).get_json()["label"] == "FIST_STOP"
    assert client.post("/custom-gestures/test", json={"images": _wave_imgs(10), "mode": "custom_only"}).get_json()["label"] == "WAVE_BYE"
    fs_status = client.get("/fingerspell/status").get_json()
    assert fs_status["model_ready"] is True and fs_status["num_classes"] == 26
    print("[STAGE 3] All 3 custom HF gestures & original 26-class HF model working after restart")

    # Speech-to-Sign tests (ISL vs ASL dialect honesty & grammar)
    r_isl = client.post("/speech-to-sign", json={
        "text": "Hello, how are you?",
        "dialect": "Indian Sign Language (ISL)",
    })
    assert r_isl.status_code == 200, r_isl.data
    isl = r_isl.get_json()
    assert isl["glosses"] == ["HELLO", "YOU", "HOW"], isl
    assert isl["sequence"][0]["status"] == "supported" and len(isl["sequence"][0]["frames"][0]) == 21
    assert isl["sequence"][1]["status"] == "unsupported"
    assert isl["sequence"][2]["status"] == "unsupported"
    print(f"[STAGE 3] Speech-to-Sign ISL 'Hello, how are you?' -> glosses={isl['glosses']}, unsupported={isl['summary']['unsupported_units']}")

    r_asl = client.post("/speech-to-sign", json={
        "text": "Hello, how are you?",
        "dialect": "American Sign Language (ASL)",
    })
    assert r_asl.status_code == 200, r_asl.data
    asl = r_asl.get_json()
    assert asl["sequence"][0]["status"] == "supported"
    assert asl["sequence"][1]["status"] == "fingerspelled"
    assert asl["sequence"][2]["status"] == "fingerspelled"
    print(f"[STAGE 3] Speech-to-Sign ASL 'Hello, how are you?' -> glosses={asl['glosses']}, fingerspelled={[s['gloss'] for s in asl['sequence'] if s['status']=='fingerspelled']}")

    r_water = client.post("/speech-to-sign", json={
        "text": "May I please have some water?",
        "dialect": "Indian Sign Language (ISL)",
    }).get_json()
    assert "WATER" in r_water["glosses"] and "PLEASE" in r_water["glosses"]
    assert all(u["status"] == "supported" for u in r_water["sequence"] if u["gloss"] in ("WATER", "PLEASE"))
    print(f"[STAGE 3] Speech-to-Sign ISL 'May I please have some water?' -> glosses={r_water['glosses']}")

    vocab_isl = client.get("/speech-to-sign/vocabulary?dialect=Indian%20Sign%20Language%20(ISL)").get_json()
    assert vocab_isl["fingerspelling_supported_in_dialect"] is False
    vocab_asl = client.get("/speech-to-sign/vocabulary?dialect=American%20Sign%20Language%20(ASL)").get_json()
    assert vocab_asl["fingerspelling_supported_in_dialect"] is True and len(vocab_asl["asl_fingerspelling_letters"]) == 26
    print("[STAGE 3] Speech-to-Sign vocabulary dialect separation verified")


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
        with tempfile.TemporaryDirectory() as tmp_g, tempfile.TemporaryDirectory() as tmp_c:
            shutil.copy(BACKEND_DIR / "gesture_data" / "samples.json", Path(tmp_g) / "samples.json")
            _run_stage("1", tmp_g, tmp_c)
            _run_stage("2", tmp_g, tmp_c)
            _run_stage("3", tmp_g, tmp_c)
            print("\nALL RESTART PERSISTENCE, INCREMENTAL TRAINING & SPEECH-TO-SIGN TESTS PASSED.")
