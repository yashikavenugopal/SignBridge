"""
routes/custom_gestures.py — Backend API endpoints for custom sign-language gesture training.

Endpoints:
  POST /custom-gestures          — Add a new custom gesture label
  POST /custom-gestures/samples  — Submit static or dynamic training samples
  POST /custom-gestures/train    — Start model training & evaluation
  GET  /custom-gestures/status   — Check training status, dataset counts & metrics
  GET  /custom-gestures/labels   — Get all supported gesture labels
  POST /custom-gestures/test     — Test the updated/integrated model (alias: /custom-gestures/predict)
"""

import base64
import logging
from flask import Blueprint, request, jsonify

import custom_gesture_model as cgm

logger = logging.getLogger(__name__)

custom_gestures_bp = Blueprint("custom_gestures", __name__)


def _decode_base64_image(raw_str: str) -> bytes:
    if not isinstance(raw_str, str) or not raw_str.strip():
        raise ValueError("Empty base64 image string.")
    img_str = raw_str.strip()
    if "," in img_str:
        img_str = img_str.split(",", 1)[1].strip()
    missing = len(img_str) % 4
    if missing:
        img_str += "=" * (4 - missing)
    try:
        return base64.b64decode(img_str)
    except Exception as e:
        raise ValueError(f"Invalid base64 encoding: {e}") from e


def _extract_request_image_frames() -> list[bytes]:
    """Extract 1 (static) or N (dynamic) image byte payloads from multipart or JSON request."""
    frames: list[bytes] = []

    # Multipart files: supports 'images', 'frames', 'image', or 'file'
    for field in ("images", "frames"):
        if field in request.files:
            for f in request.files.getlist(field):
                data = f.read()
                if data:
                    frames.append(data)
    if not frames:
        for field in ("image", "file"):
            if field in request.files:
                for f in request.files.getlist(field):
                    data = f.read()
                    if data:
                        frames.append(data)
                if frames:
                    break

    if frames:
        return frames

    # JSON body fallback: supports 'images' / 'frames' list OR single 'image' / 'imageData'
    data = request.get_json(silent=True) or {}
    raw_list = data.get("images") or data.get("frames")
    if isinstance(raw_list, list) and raw_list:
        return [_decode_base64_image(item) for item in raw_list]

    single = data.get("image") or data.get("imageData")
    if single:
        return [_decode_base64_image(single)]

    return []


@custom_gestures_bp.route("/custom-gestures", methods=["POST", "OPTIONS"])
def add_custom_gesture():
    """
    POST /custom-gestures
    Body: {
      "label": "PEACE",
      "gesture_type": "static" | "dynamic",   (default: "static")
      "modality": "image" | "landmark",       (default: "image")
      "description": "Optional notes"
    }
    """
    if request.method == "OPTIONS":
        return jsonify({}), 200

    data = request.get_json(silent=True) or {}
    label = data.get("label", "")
    gesture_type = data.get("gesture_type", "static")
    modality = data.get("modality", "image")
    description = data.get("description", "")

    if not isinstance(label, str) or not label.strip():
        return jsonify({"error": "Missing or empty 'label' field."}), 400

    try:
        entry = cgm.add_gesture(
            label=label,
            gesture_type=gesture_type,
            modality=modality,
            description=description,
        )
    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    except Exception as e:
        logger.error(f"Failed to register gesture: {e}")
        return jsonify({"error": f"Could not register gesture: {str(e)}"}), 500

    return jsonify({"status": "registered", "gesture": entry}), 201


@custom_gestures_bp.route("/custom-gestures/samples", methods=["POST", "OPTIONS"])
def submit_custom_sample():
    """
    POST /custom-gestures/samples
    Supports:
      - Multipart form-data: label=<LABEL>, split=<auto|train|val>, image=<file> or images=<files...>
      - JSON (image modality): { "label": "PEACE", "image": "<b64>" } or { "label": "WAVE", "images": ["<b64>", ...] }
      - JSON (landmark modality): { "label": "PEACE", "vector": [63 floats] } or { "label": "WAVE", "frames": [[63], ...] }
    """
    if request.method == "OPTIONS":
        return jsonify({}), 200

    json_data = request.get_json(silent=True) if request.is_json else None
    form_data = request.form if not request.is_json else {}

    label = (
        (json_data.get("label") if json_data else None)
        or form_data.get("label")
        or ""
    )
    split = (
        (json_data.get("split") if json_data else None)
        or form_data.get("split")
        or "auto"
    )

    if not isinstance(label, str) or not label.strip():
        return jsonify({"error": "Missing 'label' field."}), 400

    # Check if landmark payload was provided
    if json_data and ("vector" in json_data or (
        isinstance(json_data.get("frames"), list)
        and json_data["frames"]
        and isinstance(json_data["frames"][0], (list, tuple))
    )):
        frames = (
            [json_data["vector"]]
            if "vector" in json_data
            else json_data.get("frames", [])
        )
        try:
            result = cgm.add_landmark_sample(label=label, frames=frames, split=split)
            return jsonify(result), 201
        except KeyError as e:
            return jsonify({"error": str(e)}), 404
        except ValueError as e:
            return jsonify({"error": str(e)}), 400
        except Exception as e:
            logger.error(f"Failed to save landmark sample: {e}")
            return jsonify({"error": f"Failed to save sample: {str(e)}"}), 500

    # Otherwise extract image(s)
    try:
        frames_bytes = _extract_request_image_frames()
    except ValueError as e:
        return jsonify({"error": str(e)}), 400

    if not frames_bytes:
        return jsonify({
            "error": "No training sample provided. Send 'image'/'images' (multipart or base64 JSON) or 'vector'/'frames' (landmarks)."
        }), 400

    try:
        result = cgm.add_image_sample(label=label, frames_bytes=frames_bytes, split=split)
    except KeyError as e:
        return jsonify({"error": str(e)}), 404
    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    except Exception as e:
        logger.error(f"Failed to save image sample: {e}")
        return jsonify({"error": f"Failed to save sample: {str(e)}"}), 500

    return jsonify(result), 201


@custom_gestures_bp.route("/custom-gestures/train", methods=["POST", "OPTIONS"])
def train_custom_gestures():
    """
    POST /custom-gestures/train
    Optional JSON body: {
      "modality": "image" | "landmark" | "all",  (default: "image")
      "epochs": 35,
      "learning_rate": 0.001,
      "val_split": 0.2,
      "async": false
    }
    """
    if request.method == "OPTIONS":
        return jsonify({}), 200

    data = request.get_json(silent=True) or {}
    modality = data.get("modality", "image")
    epochs = int(data.get("epochs", 35))
    learning_rate = float(data.get("learning_rate", 1e-3))
    val_split = float(data.get("val_split", 0.2))
    run_async = bool(data.get("async", False))

    if not (5 <= epochs <= 200):
        return jsonify({"error": "epochs must be between 5 and 200."}), 400
    if not (1e-5 <= learning_rate <= 0.1):
        return jsonify({"error": "learning_rate must be between 1e-5 and 0.1."}), 400
    if not (0.05 <= val_split <= 0.5):
        return jsonify({"error": "val_split must be between 0.05 and 0.5."}), 400

    try:
        result = cgm.train_custom_models(
            modality=modality,
            epochs=epochs,
            learning_rate=learning_rate,
            val_split=val_split,
            run_async=run_async,
        )
    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    except Exception as e:
        logger.error(f"Custom gesture training failed: {e}")
        return jsonify({"error": f"Training failed: {str(e)}"}), 500

    return jsonify(result), 202 if run_async else 200


@custom_gestures_bp.route("/custom-gestures/status", methods=["GET"])
def custom_gestures_status():
    """GET /custom-gestures/status — training state, dataset counts, model readiness & metrics."""
    return jsonify(cgm.get_training_status()), 200


@custom_gestures_bp.route("/custom-gestures/labels", methods=["GET"])
def custom_gestures_labels():
    """GET /custom-gestures/labels — all pretrained, existing, and custom gesture labels."""
    return jsonify(cgm.get_supported_labels()), 200


@custom_gestures_bp.route("/custom-gestures/test", methods=["POST", "OPTIONS"])
@custom_gestures_bp.route("/custom-gestures/predict", methods=["POST", "OPTIONS"])
def test_custom_gesture_model():
    """
    POST /custom-gestures/test (or /custom-gestures/predict)
    Tests the updated integrated model on static/dynamic images or landmark inputs.
    Optional query/body parameter 'mode': 'integrated' (default) | 'custom_only' | 'pretrained_only'
    """
    if request.method == "OPTIONS":
        return jsonify({}), 200

    json_data = request.get_json(silent=True) if request.is_json else None
    mode = (
        (json_data.get("mode") if json_data else None)
        or request.form.get("mode")
        or request.args.get("mode")
        or "integrated"
    )

    # Landmark testing path
    if json_data and ("vector" in json_data or (
        isinstance(json_data.get("frames"), list)
        and json_data["frames"]
        and isinstance(json_data["frames"][0], (list, tuple))
    )):
        frames = (
            [json_data["vector"]]
            if "vector" in json_data
            else json_data.get("frames", [])
        )
        try:
            result = cgm.predict_landmark_frames(frames=frames, mode=mode)
            return jsonify(result), 200
        except RuntimeError as e:
            return jsonify({"error": str(e)}), 400
        except ValueError as e:
            return jsonify({"error": str(e)}), 400
        except Exception as e:
            logger.error(f"Custom landmark prediction failed: {e}")
            return jsonify({"error": f"Prediction failed: {str(e)}"}), 500

    # Image testing path (HF ResNet18 + custom head)
    try:
        frames_bytes = _extract_request_image_frames()
    except ValueError as e:
        return jsonify({"error": str(e)}), 400

    if not frames_bytes:
        return jsonify({
            "error": "No test input provided. Send 'image'/'images' or landmark 'vector'/'frames'."
        }), 400

    try:
        result = cgm.predict_integrated_images(frames_bytes=frames_bytes, mode=mode)
    except RuntimeError as e:
        return jsonify({"error": str(e)}), 400
    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    except Exception as e:
        logger.error(f"Custom image prediction failed: {e}")
        return jsonify({"error": f"Prediction failed: {str(e)}"}), 500

    return jsonify(result), 200
