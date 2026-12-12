"""
routes/isl_trainer.py — Personal ISL Learning & Practice Trainer endpoints.

Endpoints:
  GET  /isl-trainer/curriculum — Categories & verified ISL reference signs
  POST /isl-trainer/evaluate   — Evaluate user webcam signing attempt (classifier + geometry)
  GET  /isl-trainer/progress   — Retrieve persisted learning progress & practice history
"""

import logging
from flask import Blueprint, request, jsonify

import isl_curriculum
import storage

logger = logging.getLogger(__name__)

isl_trainer_bp = Blueprint("isl_trainer", __name__)


@isl_trainer_bp.route("/isl-trainer/curriculum", methods=["GET"])
def get_isl_curriculum():
    return jsonify(isl_curriculum.get_curriculum()), 200


@isl_trainer_bp.route("/isl-trainer/evaluate", methods=["POST", "OPTIONS"])
def evaluate_isl_attempt():
    if request.method == "OPTIONS":
        return jsonify({}), 200

    data = request.get_json(silent=True) or {}
    target_sign = (data.get("target_sign") or "").strip()
    vector = data.get("vector") or []
    user_id = (data.get("user_id") or "default").strip() or "default"
    category = data.get("category")

    if not target_sign:
        return jsonify({"error": "Missing 'target_sign' field."}), 400
    if not isinstance(vector, list) or len(vector) != 63:
        return jsonify({"error": "'vector' must be a list of 63 floats."}), 400

    try:
        result = isl_curriculum.evaluate_practice_attempt(
            target_sign=target_sign,
            vector=vector,
            user_id=user_id,
            category=category,
        )
    except RuntimeError as e:
        return jsonify({"error": str(e)}), 400
    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    except Exception as e:
        logger.error(f"ISL practice evaluation failed: {e}")
        return jsonify({"error": f"Evaluation failed: {str(e)}"}), 500

    return jsonify(result), 200


@isl_trainer_bp.route("/isl-trainer/progress", methods=["GET"])
def get_isl_progress():
    user_id = (request.args.get("user_id") or "default").strip() or "default"
    return jsonify(storage.get_practice_progress(user_id=user_id)), 200
