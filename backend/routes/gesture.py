import logging
import threading
from flask import Blueprint, request, jsonify
import gesture_model as gm

logger = logging.getLogger(__name__)
gesture_bp = Blueprint("gesture", __name__)
_train_job_lock = threading.Lock()
_train_job_state = {"state": "idle", "error": None, "last_result": None}


@gesture_bp.route("/collect", methods=["POST", "OPTIONS"])
def collect():
    """
    POST /collect
    Body: { "label": "HELLO", "vector": [63 floats] }
    Stores one training sample.
    """
    if request.method == "OPTIONS":
        return jsonify({}), 200

    data   = request.get_json(silent=True) or {}
    label  = data.get("label", "").strip()
    vector = data.get("vector", [])

    if not label:
        return jsonify({"error": "Missing 'label' field"}), 400
    if not vector or len(vector) != 63:
        return jsonify({"error": f"'vector' must be a list of 63 floats, got {len(vector)}"}), 400

    try:
        result = gm.add_sample(label, vector)
    except ValueError as e:
        return jsonify({"error": str(e)}), 400

    return jsonify(result), 200


@gesture_bp.route("/train", methods=["POST", "OPTIONS"])
def train():
    """
    POST /train
    Optional JSON body: { "async": false }
    Trains ExtraTrees classifier on all collected samples synchronously by default,
    or in a background thread when async=true (returning 202).
    """
    if request.method == "OPTIONS":
        return jsonify({}), 200

    data = request.get_json(silent=True) or {}
    run_async = bool(data.get("async", False)) if isinstance(data, dict) else False

    if run_async:
        with _train_job_lock:
            if _train_job_state["state"] == "training":
                return jsonify({"status": "training", "message": "Training already in progress."}), 202
            _train_job_state["state"] = "training"
            _train_job_state["error"] = None

        def _worker():
            try:
                res = gm.train_model()
                with _train_job_lock:
                    _train_job_state["state"] = "trained"
                    _train_job_state["last_result"] = res
            except Exception as exc:
                with _train_job_lock:
                    _train_job_state["state"] = "failed"
                    _train_job_state["error"] = str(exc)

        threading.Thread(target=_worker, daemon=True).start()
        return jsonify({"status": "training", "async": True}), 202

    try:
        result = gm.train_model()
    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    except Exception as e:
        return jsonify({"error": f"Training failed: {str(e)}"}), 500

    return jsonify(result), 200


@gesture_bp.route("/classify", methods=["POST", "OPTIONS"])
def classify():
    """
    POST /classify
    Body: { "vector": [63 floats] }
    Returns { "label": "HELLO" | null, "confidence": 0.91, "threshold": 0.55 }
    label is null when confidence < threshold (unknown / ambiguous gesture).
    Returns 400 if no model has been trained yet.
    """
    if request.method == "OPTIONS":
        return jsonify({}), 200

    data = request.get_json(silent=True) or {}
    vector = data.get("vector", [])
    sequence = data.get("sequence") or data.get("frames")
    session_id = data.get("session_id")
    threshold_override = data.get("confidence_threshold")

    if not vector or len(vector) != 63:
        return jsonify({"error": f"'vector' must be a list of 63 floats, got {len(vector)}"}), 400

    try:
        result = gm.classify_vector(
            vector,
            session_id=session_id,
            threshold_override=threshold_override,
        )
        try:
            import custom_gesture_model as cgm
            if cgm.has_trained_landmark_model():
                frames_input = (
                    sequence
                    if isinstance(sequence, list) and len(sequence) >= 2
                    else [vector]
                )
                result["custom_gesture"] = cgm.predict_landmark_frames(
                    frames_input,
                    mode="custom_only",
                )
        except Exception as custom_err:
            logger.warning(f"Custom landmark classification check skipped: {custom_err}")
    except RuntimeError as e:
        return jsonify({"error": str(e)}), 400
    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    except Exception as e:
        return jsonify({"error": f"Classification failed: {str(e)}"}), 500

    return jsonify(result), 200


@gesture_bp.route("/classify/reset", methods=["POST", "OPTIONS"])
def classify_reset():
    """Reset temporal probability smoothing buffer for a session."""
    if request.method == "OPTIONS":
        return jsonify({}), 200
    data = request.get_json(silent=True) or {}
    gm.reset_smoothing(data.get("session_id", "default"))
    return jsonify({"status": "reset"}), 200


@gesture_bp.route("/gesture-status", methods=["GET"])
def gesture_status():
    """
    GET /gesture-status
    Returns model state, class list, total + per-class sample counts.
    Always returns 200 — safe to poll on app mount.
    """
    status = gm.get_status()
    with _train_job_lock:
        status["training_job"] = dict(_train_job_state)
    return jsonify(status), 200
