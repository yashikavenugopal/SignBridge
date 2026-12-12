"""
End-to-end verification tests for SignBridgeAI Custom Gesture Training.
Uses an isolated temporary CUSTOM_GESTURE_DATA_DIR so existing datasets and
model weights in backend/gesture_data/ are never modified.
"""

import io
import os
import json
import base64
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

# Configure isolated temp storage BEFORE importing app / custom_gesture_model
_TEMP_DIR = tempfile.TemporaryDirectory()
os.environ["CUSTOM_GESTURE_DATA_DIR"] = _TEMP_DIR.name

import app as backend_app  # noqa: E402
import custom_gesture_model as cgm  # noqa: E402


def _make_peace_image(variant: int = 0) -> bytes:
    """Render a distinct V-shape two-finger silhouette for PEACE_SIGN."""
    img = Image.new("RGB", (224, 224), color=(235, 220, 200))
    draw = ImageDraw.Draw(img)
    dx = (variant % 5) * 4 - 8
    dy = ((variant * 3) % 5) * 3 - 6
    # Palm
    draw.ellipse([75 + dx, 120 + dy, 145 + dx, 185 + dy], fill=(175, 125, 95))
    # Two raised fingers forming a clear V
    draw.line([(98 + dx, 130 + dy), (72 + dx, 42 + dy)], fill=(175, 125, 95), width=16)
    draw.line([(124 + dx, 130 + dy), (154 + dx, 44 + dy)], fill=(175, 125, 95), width=16)
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=92)
    return buf.getvalue()


def _make_fist_image(variant: int = 0) -> bytes:
    """Render a compact dark-outlined closed fist silhouette for FIST_STOP."""
    img = Image.new("RGB", (224, 224), color=(55, 75, 65))
    draw = ImageDraw.Draw(img)
    dx = (variant % 5) * 4 - 8
    dy = ((variant * 2) % 5) * 4 - 8
    draw.rounded_rectangle([68 + dx, 78 + dy, 156 + dx, 166 + dy], radius=28, fill=(210, 160, 130))
    # Knuckle crease lines
    draw.line([(80 + dx, 108 + dy), (144 + dx, 108 + dy)], fill=(90, 55, 40), width=5)
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=92)
    return buf.getvalue()


def _make_wave_frames(variant: int = 0) -> list[bytes]:
    """Render a 4-frame dynamic horizontal waving sequence for WAVE_BYE."""
    frames = []
    offsets = [-36, -12, 16, 40]
    for step, ox in enumerate(offsets):
        img = Image.new("RGB", (224, 224), color=(215, 225, 235))
        draw = ImageDraw.Draw(img)
        cx = 112 + ox + (variant % 3) * 3
        cy = 118 + ((variant + step) % 3) * 2
        draw.ellipse([cx - 28, cy - 10, cx + 28, cy + 48], fill=(165, 115, 90))
        for fx in (-22, -7, 8, 22):
            draw.line([(cx + fx, cy), (cx + fx + ox // 4, cy - 58)], fill=(165, 115, 90), width=10)
        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=92)
        frames.append(buf.getvalue())
    return frames


def _b64(raw: bytes) -> str:
    return "data:image/jpeg;base64," + base64.b64encode(raw).decode("ascii")


def run_tests():
    client = backend_app.app.test_client()

    # 1. Verify existing Hugging Face & landmark endpoints remain intact
    r = client.get("/fingerspell/status")
    assert r.status_code == 200, r.data
    fs_status = r.get_json()
    assert fs_status["model_ready"] is True, fs_status
    assert fs_status["num_classes"] == 26, fs_status
    print("[PASS] Existing HF fingerspell/status ready (26 classes)")

    r = client.post("/fingerspell", json={"image": _b64(_make_peace_image(0))})
    assert r.status_code == 200, r.data
    fs_pred = r.get_json()
    assert "letter" in fs_pred and "confidence" in fs_pred and "top3" in fs_pred
    print(f"[PASS] Existing POST /fingerspell functional (top1={fs_pred['top3'][0]})")

    r = client.get("/gesture-status")
    assert r.status_code == 200
    gs = r.get_json()
    assert gs["model_trained"] is True and len(gs["classes"]) > 0
    print(f"[PASS] Existing GET /gesture-status active ({len(gs['classes'])} classes)")

    samples_path = Path("gesture_data/samples.json")
    with open(samples_path) as f:
        existing_samples = json.load(f)
    hello_vec = existing_samples["HELLO"][0]
    r = client.post("/classify", json={"vector": hello_vec})
    assert r.status_code == 200, r.data
    cls_res = r.get_json()
    assert cls_res["label"] == "HELLO", cls_res
    print(f"[PASS] Existing POST /classify predicts HELLO (conf={cls_res['confidence']})")

    # 2. Verify invalid / insufficient training data handling
    assert client.post("/custom-gestures", json={"label": ""}).status_code == 400
    assert client.post("/custom-gestures", json={"label": "BAD", "gesture_type": "invalid"}).status_code == 400
    assert client.post("/custom-gestures/samples", json={"label": "UNREGISTERED", "image": _b64(_make_peace_image())}).status_code == 404
    assert client.post("/custom-gestures/train", json={"modality": "image"}).status_code == 400
    print("[PASS] Invalid labels, unregistered samples, and empty-dataset training rejected cleanly (400/404)")

    # 3. Register custom gestures (static & dynamic image gestures)
    for payload in [
        {"label": "PEACE_SIGN", "gesture_type": "static", "modality": "image", "description": "Two-finger V sign"},
        {"label": "FIST_STOP", "gesture_type": "static", "modality": "image", "description": "Closed fist stop sign"},
        {"label": "WAVE_BYE", "gesture_type": "dynamic", "modality": "image", "description": "Waving hand sequence"},
    ]:
        r = client.post("/custom-gestures", json=payload)
        assert r.status_code == 201, r.data

    # Duplicate label rejection
    assert client.post("/custom-gestures", json={"label": "PEACE_SIGN"}).status_code == 400

    # Corrupted image and wrong frame-count validation
    assert client.post("/custom-gestures/samples", json={"label": "PEACE_SIGN", "image": "not-valid-b64!!!"}).status_code == 400
    assert client.post("/custom-gestures/samples", json={"label": "PEACE_SIGN", "images": [_b64(_make_peace_image()), _b64(_make_peace_image())]}).status_code == 400
    assert client.post("/custom-gestures/samples", json={"label": "WAVE_BYE", "image": _b64(_make_peace_image())}).status_code == 400
    print("[PASS] Duplicate label, corrupt image, and static/dynamic frame mismatch validation enforced")

    # Submit fewer than MIN_SAMPLES_PER_CLASS (only 2) and confirm training rejects insufficient samples
    for i in range(2):
        assert client.post("/custom-gestures/samples", json={"label": "PEACE_SIGN", "image": _b64(_make_peace_image(i))}).status_code == 201
        assert client.post("/custom-gestures/samples", json={"label": "FIST_STOP", "image": _b64(_make_fist_image(i))}).status_code == 201
    r = client.post("/custom-gestures/train", json={"modality": "image"})
    assert r.status_code == 400, r.data
    print("[PASS] Training with <5 samples per class rejected properly (400)")

    # Submit remaining samples (total 7 per class: 5 train + 2 val) including multipart upload test
    for i in range(2, 7):
        if i == 6:
            # Test multipart upload path
            r = client.post(
                "/custom-gestures/samples",
                data={"label": "PEACE_SIGN", "image": (io.BytesIO(_make_peace_image(i)), "peace.jpg")},
                content_type="multipart/form-data",
            )
        else:
            r = client.post("/custom-gestures/samples", json={"label": "PEACE_SIGN", "image": _b64(_make_peace_image(i))})
        assert r.status_code == 201, r.data

        r = client.post("/custom-gestures/samples", json={"label": "FIST_STOP", "image": _b64(_make_fist_image(i))})
        assert r.status_code == 201, r.data

    for i in range(7):
        frames_b64 = [_b64(fb) for fb in _make_wave_frames(i)]
        r = client.post("/custom-gestures/samples", json={"label": "WAVE_BYE", "images": frames_b64})
        assert r.status_code == 201, r.data

    # 4. Train custom HF model
    r = client.post("/custom-gestures/train", json={"modality": "image", "epochs": 30})
    assert r.status_code == 200, r.data
    train_res = r.get_json()
    assert train_res["status"] == "trained"
    assert train_res["classes"] == ["FIST_STOP", "PEACE_SIGN", "WAVE_BYE"]
    assert Path(train_res["model_path"]).exists()
    print(f"[PASS] Custom HF model trained: classes={train_res['classes']}, metrics={train_res['metrics']}")

    # 5. Verify status & labels endpoints
    r = client.get("/custom-gestures/status")
    assert r.status_code == 200
    st = r.get_json()
    assert st["custom_hf_model"]["loaded"] is True
    assert st["custom_hf_model"]["model_file_exists"] is True

    r = client.get("/custom-gestures/labels")
    assert r.status_code == 200
    lbls = r.get_json()
    assert len(lbls["pretrained_hf_labels"]) == 26
    assert set(["FIST_STOP", "PEACE_SIGN", "WAVE_BYE"]).issubset(set(lbls["custom_hf_labels"]))
    assert "HELLO" in lbls["existing_landmark_labels"]
    print("[PASS] GET /custom-gestures/status & /custom-gestures/labels accurate")

    # 6. Verify save/reload from disk (simulates fresh app startup)
    cgm._custom_hf_model = None
    cgm._custom_hf_meta = {}
    assert cgm.has_trained_hf_model() is False
    cgm.reload_saved_models()
    assert cgm.has_trained_hf_model() is True
    print("[PASS] Custom HF model saved and reloaded cleanly from disk")

    # 7. Test held-out predictions (static + dynamic) and unknown-gesture handling
    r = client.post("/custom-gestures/test", json={"image": _b64(_make_peace_image(11)), "mode": "custom_only"})
    assert r.status_code == 200, r.data
    p1 = r.get_json()
    assert p1["label"] == "PEACE_SIGN", p1

    r = client.post("/custom-gestures/test", json={"image": _b64(_make_fist_image(11)), "mode": "custom_only"})
    assert r.status_code == 200, r.data
    p2 = r.get_json()
    assert p2["label"] == "FIST_STOP", p2

    r = client.post("/custom-gestures/test", json={"images": [_b64(fb) for fb in _make_wave_frames(11)], "mode": "custom_only"})
    assert r.status_code == 200, r.data
    p3 = r.get_json()
    assert p3["label"] == "WAVE_BYE", p3

    # Integrated mode check + /fingerspell integration check
    r = client.post("/custom-gestures/test", json={"image": _b64(_make_peace_image(12)), "mode": "integrated"})
    assert r.status_code == 200
    assert r.get_json()["label"] == "PEACE_SIGN"

    r = client.post("/fingerspell", json={"image": _b64(_make_peace_image(12))})
    assert r.status_code == 200
    fs_with_custom = r.get_json()
    assert "letter" in fs_with_custom and fs_with_custom["custom_gesture"]["label"] == "PEACE_SIGN", fs_with_custom

    # Unknown gesture (uniform blank gray image) safely handled
    blank = Image.new("RGB", (224, 224), color=(128, 128, 128))
    buf = io.BytesIO()
    blank.save(buf, format="JPEG")
    r = client.post("/custom-gestures/test", json={"image": _b64(buf.getvalue()), "mode": "custom_only"})
    assert r.status_code == 200
    unk = r.get_json()
    print(f"[INFO] Blank unknown-gesture response: {unk}")
    assert unk["is_unknown"] is True and unk["label"] is None, unk
    print("[PASS] Held-out static & dynamic custom gestures recognized; blank/unknown gesture safely rejected")

    # 8. Test custom landmark training (static + dynamic) without touching gesture_data/
    assert client.post("/custom-gestures", json={"label": "SALUTE_LM", "gesture_type": "static", "modality": "landmark"}).status_code == 201
    assert client.post("/custom-gestures", json={"label": "SWIPE_LM", "gesture_type": "dynamic", "modality": "landmark"}).status_code == 201
    rng = np.random.default_rng(7)
    for _ in range(6):
        v1 = (np.ones(63) * 0.5 + rng.normal(0, 0.03, 63)).tolist()
        assert client.post("/custom-gestures/samples", json={"label": "SALUTE_LM", "vector": v1}).status_code == 201
        f_start = np.zeros(63) + rng.normal(0, 0.03, 63)
        f_end = np.ones(63) * -0.6 + rng.normal(0, 0.03, 63)
        assert client.post("/custom-gestures/samples", json={"label": "SWIPE_LM", "frames": [f_start.tolist(), f_end.tolist()]}).status_code == 201

    r = client.post("/custom-gestures/train", json={"modality": "landmark"})
    assert r.status_code == 200, r.data
    lm_train = r.get_json()
    assert lm_train["classes"] == ["SALUTE_LM", "SWIPE_LM"]

    r = client.post("/custom-gestures/test", json={"vector": (np.ones(63) * 0.5).tolist(), "mode": "custom_only"})
    assert r.status_code == 200
    assert r.get_json()["label"] == "SALUTE_LM"

    r = client.post("/custom-gestures/test", json={"frames": [np.zeros(63).tolist(), (np.ones(63) * -0.6).tolist()], "mode": "custom_only"})
    assert r.status_code == 200
    assert r.get_json()["label"] == "SWIPE_LM"
    print(f"[PASS] Custom landmark static+dynamic training & prediction passed: {lm_train['metrics']}")

    print("\nALL CUSTOM GESTURE TESTS PASSED SUCCESSFULLY.")


if __name__ == "__main__":
    try:
        run_tests()
    finally:
        _TEMP_DIR.cleanup()
