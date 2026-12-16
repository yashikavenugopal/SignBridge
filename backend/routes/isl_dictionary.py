from flask import Blueprint, request, jsonify
import isl_dictionary

isl_dictionary_bp = Blueprint("isl_dictionary", __name__)


@isl_dictionary_bp.route("/isl-dictionary", methods=["GET"])
def get_isl_dictionary():
    """
    GET /isl-dictionary?category=...&q=...&verification_status=...&media_status=...&recognition_only=true
    """
    category = request.args.get("category")
    query = request.args.get("q")
    verification_status = request.args.get("verification_status")
    media_status = request.args.get("media_status")
    recognition_only = request.args.get("recognition_only", "").strip().lower() in ("1", "true", "yes")
    try:
        limit = int(request.args.get("limit", 500))
        offset = int(request.args.get("offset", 0))
    except (TypeError, ValueError):
        return jsonify({"error": "limit and offset must be integers."}), 400
    try:
        data = isl_dictionary.list_signs(
            category=category,
            query=query,
            verification_status=verification_status,
            media_status=media_status,
            recognition_only=recognition_only,
            limit=limit,
            offset=offset,
        )
        return jsonify(data), 200
    except Exception as exc:
        return jsonify({"error": f"Failed loading ISL dictionary: {exc}"}), 500


@isl_dictionary_bp.route("/isl-dictionary/categories", methods=["GET"])
def get_isl_dictionary_categories():
    try:
        return jsonify(isl_dictionary.get_categories()), 200
    except Exception as exc:
        return jsonify({"error": f"Failed loading categories: {exc}"}), 500


@isl_dictionary_bp.route("/isl-dictionary/stats", methods=["GET"])
def get_isl_dictionary_stats():
    try:
        return jsonify(isl_dictionary.seed_dictionary_if_needed()), 200
    except Exception as exc:
        return jsonify({"error": f"Failed loading stats: {exc}"}), 500


@isl_dictionary_bp.route("/isl-dictionary/import", methods=["POST", "OPTIONS"])
def import_isl_dictionary():
    if request.method == "OPTIONS":
        return jsonify({}), 200

    data = request.get_json(silent=True) or {}
    signs = data.get("signs")
    csv_text = data.get("csv")
    skip_duplicates = bool(data.get("skip_duplicates", True))

    if "file" in request.files:
        file_obj = request.files["file"]
        raw_text = file_obj.read().decode("utf-8", errors="replace")
        if (file_obj.filename or "").lower().endswith(".csv"):
            csv_text = raw_text
        else:
            import json
            parsed = json.loads(raw_text)
            signs = parsed if isinstance(parsed, list) else parsed.get("signs")

    try:
        res = isl_dictionary.import_vocabulary(
            signs=signs,
            csv_text=csv_text,
            skip_duplicates=skip_duplicates,
        )
        return jsonify(res), 200
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400
    except Exception as exc:
        return jsonify({"error": f"Import failed: {exc}"}), 500


@isl_dictionary_bp.route("/isl-dictionary/<sign_id>/verify", methods=["POST", "OPTIONS"])
def verify_isl_dictionary_entry(sign_id: str):
    if request.method == "OPTIONS":
        return jsonify({}), 200

    data = request.get_json(silent=True) or {}
    ver_status = (data.get("verification_status") or "").strip().lower()
    if not ver_status:
        return jsonify({"error": "verification_status is required"}), 400

    try:
        updated = isl_dictionary.verify_entry(
            sign_id=sign_id,
            verification_status=ver_status,
            media_status=data.get("media_status"),
            reference_media_url=data.get("reference_media_url"),
        )
        return jsonify(updated), 200
    except KeyError as exc:
        return jsonify({"error": str(exc)}), 404
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400
    except Exception as exc:
        return jsonify({"error": f"Verification failed: {exc}"}), 500
