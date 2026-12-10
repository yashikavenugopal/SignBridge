from flask import Blueprint, request, jsonify
import gesture_model as gm

gesture_bp = Blueprint("gesture", __name__)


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
    No body required. Trains RandomForest on all collected samples.
    Returns { status, samples, classes } or { error }.
    """
    if request.method == "OPTIONS":
        return jsonify({}), 200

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

    data   = request.get_json(silent=True) or {}
    vector = data.get("vector", [])

    if not vector or len(vector) != 63:
        return jsonify({"error": f"'vector' must be a list of 63 floats, got {len(vector)}"}), 400

    try:
        result = gm.classify_vector(vector)
    except RuntimeError as e:
        return jsonify({"error": str(e)}), 400
    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    except Exception as e:
        return jsonify({"error": f"Classification failed: {str(e)}"}), 500

    return jsonify(result), 200


@gesture_bp.route("/gesture-status", methods=["GET"])
def gesture_status():
    """
    GET /gesture-status
    Returns model state, class list, total + per-class sample counts.
    Always returns 200 — safe to poll on app mount.
    """
    return jsonify(gm.get_status()), 200
