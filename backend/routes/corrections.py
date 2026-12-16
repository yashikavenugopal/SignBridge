"""
routes/corrections.py — Gesture correction, review, controlled retraining, and rollback endpoints.

Endpoints:
  POST /corrections/submit            — Confirm or correct a predicted gesture
  GET  /corrections                   — List corrections & status counts
  POST /corrections/<id>/review       — Approve or reject a pending correction
  POST /corrections/retrain           — Controlled retraining on original + approved samples
  GET  /models/versions               — List saved model versions & active version
  POST /models/rollback               — Rollback active model to a previous version
"""

import logging
import threading
from flask import Blueprint, request, jsonify

import gesture_model as gm
import model_versioning
import storage

logger = logging.getLogger(__name__)

corrections_bp = Blueprint("corrections", __name__)
_retrain_lock = threading.Lock()
_retrain_state = {"state": "idle", "error": None, "last_result": None}


@corrections_bp.route("/corrections/submit", methods=["POST", "OPTIONS"])
def submit_correction():
    if request.method == "OPTIONS":
        return jsonify({}), 200

    data = request.get_json(silent=True) or {}
    predicted_label = data.get("predicted_label")
    predicted_confidence = float(data.get("predicted_confidence", 0.0))
    is_correct = bool(data.get("is_correct", False))
    corrected_label = (
        (predicted_label or "") if is_correct else (data.get("corrected_label") or "")
    ).strip().upper()
    modality = (data.get("modality") or "landmark").strip().lower()
    vector = data.get("vector")

    if not corrected_label:
        return jsonify({"error": "Missing 'corrected_label' for gesture correction."}), 400
    if modality not in ("landmark", "image"):
        return jsonify({"error": "modality must be 'landmark' or 'image'."}), 400

    if modality == "landmark":
        try:
            arr = gm._validate_vector(vector)
        except ValueError as e:
            return jsonify({"error": str(e)}), 400
        clean_vec = [float(x) for x in arr]
        sample_hash = storage.compute_vector_hash(clean_vec)
    else:
        return jsonify({"error": "Image correction modality requires landmark vector in this flow."}), 400

    try:
        record = storage.insert_gesture_correction(
            predicted_label=predicted_label.strip().upper() if predicted_label else None,
            predicted_confidence=predicted_confidence,
            corrected_label=corrected_label,
            is_correct=is_correct,
            modality=modality,
            sample_hash=sample_hash,
            vector=clean_vec,
        )
    except ValueError as e:
        return jsonify({"error": str(e)}), 409
    except Exception as e:
        logger.error(f"Failed to submit correction: {e}")
        return jsonify({"error": f"Failed to submit correction: {str(e)}"}), 500

    return jsonify(record), 201


@corrections_bp.route("/corrections", methods=["GET"])
def get_corrections():
    status = request.args.get("status")
    return jsonify({
        "corrections": storage.list_corrections(status=status),
        "counts": storage.get_correction_counts(),
    }), 200


@corrections_bp.route("/corrections/<int:corr_id>/review", methods=["POST", "OPTIONS"])
def review_correction_endpoint(corr_id: int):
    if request.method == "OPTIONS":
        return jsonify({}), 200

    data = request.get_json(silent=True) or {}
    decision = (data.get("decision") or "").strip().lower()
    review_note = data.get("review_note") or ""

    try:
        updated = storage.review_correction(corr_id, decision=decision, review_note=review_note)
    except KeyError as e:
        return jsonify({"error": str(e)}), 404
    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    except Exception as e:
        logger.error(f"Correction review failed: {e}")
        return jsonify({"error": f"Review failed: {str(e)}"}), 500

    return jsonify(updated), 200


@corrections_bp.route("/corrections/retrain", methods=["POST", "OPTIONS"])
def retrain_from_corrections():
    if request.method == "OPTIONS":
        return jsonify({}), 200

    data = request.get_json(silent=True) or {}
    force = bool(data.get("force", False))
    notes = (data.get("notes") or "").strip()
    run_async = bool(data.get("async", False))

    if run_async:
        with _retrain_lock:
            if _retrain_state["state"] == "training":
                return jsonify({"status": "training", "message": "Retraining already in progress."}), 202
            _retrain_state["state"] = "training"
            _retrain_state["error"] = None

        def _worker():
            try:
                res = model_versioning.controlled_retrain(force=force, notes=notes)
                with _retrain_lock:
                    _retrain_state["state"] = "done"
                    _retrain_state["last_result"] = res
            except Exception as exc:
                with _retrain_lock:
                    _retrain_state["state"] = "failed"
                    _retrain_state["error"] = str(exc)

        threading.Thread(target=_worker, daemon=True).start()
        return jsonify({"status": "training", "async": True}), 202

    try:
        result = model_versioning.controlled_retrain(force=force, notes=notes)
    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    except Exception as e:
        logger.error(f"Controlled retrain failed: {e}")
        return jsonify({"error": f"Controlled retrain failed: {str(e)}"}), 500

    if not result.get("promoted", False):
        return jsonify(result), 409
    return jsonify(result), 200


@corrections_bp.route("/corrections/retrain/status", methods=["GET"])
def retrain_status():
    with _retrain_lock:
        return jsonify(dict(_retrain_state)), 200


@corrections_bp.route("/models/versions", methods=["GET"])
def get_model_versions():
    model_versioning.ensure_baseline_version()
    return jsonify({
        "versions": storage.list_model_versions("landmark"),
    }), 200


@corrections_bp.route("/models/rollback", methods=["POST", "OPTIONS"])
def rollback_model_version():
    if request.method == "OPTIONS":
        return jsonify({}), 200

    data = request.get_json(silent=True) or {}
    version_id = data.get("version_id")
    if version_id is None:
        return jsonify({"error": "Missing 'version_id' field."}), 400

    try:
        res = model_versioning.rollback_version(int(version_id))
    except KeyError as e:
        return jsonify({"error": str(e)}), 404
    except FileNotFoundError as e:
        return jsonify({"error": str(e)}), 404
    except Exception as e:
        logger.error(f"Rollback failed: {e}")
        return jsonify({"error": f"Rollback failed: {str(e)}"}), 500

    return jsonify(res), 200
