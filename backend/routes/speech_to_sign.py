"""
routes/speech_to_sign.py — Speech-to-Sign grammar transformation & visual asset resolution.

Endpoints:
  POST /speech-to-sign            — Convert spoken text into dialect-aware glosses + visual sign sequence
  GET  /speech-to-sign/vocabulary — Inspect supported sign assets for the configured dialect
"""

import logging
from flask import Blueprint, request, jsonify

from gemini_client import text_to_sign_gloss
import sign_library

logger = logging.getLogger(__name__)

speech_to_sign_bp = Blueprint("speech_to_sign", __name__)


@speech_to_sign_bp.route("/speech-to-sign", methods=["POST", "OPTIONS"])
def translate_speech_to_sign():
    """
    POST /speech-to-sign
    Body: {
      "text": "Hello, how are you?",
      "dialect": "Indian Sign Language (ISL)" | "American Sign Language (ASL)" | ...,
      "allow_fingerspelling": true
    }
    """
    if request.method == "OPTIONS":
        return jsonify({}), 200

    data = request.get_json(silent=True) or {}
    text = (data.get("text") or "").strip()
    dialect = (data.get("dialect") or "Indian Sign Language (ISL)").strip()
    allow_fingerspelling = bool(data.get("allow_fingerspelling", True))

    if not text:
        return jsonify({"error": "Missing or empty 'text' field."}), 400

    try:
        vocab = sign_library.get_available_vocabulary(dialect)
        grammar = text_to_sign_gloss(
            text=text,
            dialect=dialect,
            available_signs=vocab["word_signs"],
        )
        sequence = sign_library.resolve_gloss_sequence(
            glosses=grammar["glosses"],
            dialect=dialect,
            allow_fingerspelling=allow_fingerspelling,
        )
    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    except Exception as e:
        logger.error(f"Speech-to-Sign translation failed: {e}")
        return jsonify({"error": f"Speech-to-Sign failed: {str(e)}"}), 500

    supported_count = sum(1 for item in sequence if item["status"] in ("supported", "fingerspelled"))
    unsupported_tokens = [item["gloss"] for item in sequence if item["status"] == "unsupported"]

    return jsonify({
        "input_text": text,
        "dialect": dialect,
        "intent": grammar["intent"],
        "glosses": grammar["glosses"],
        "grammar_notes": grammar["grammar_notes"],
        "used_gemini": grammar["used_gemini"],
        "sequence": sequence,
        "summary": {
            "total_units": len(sequence),
            "visualized_units": supported_count,
            "unsupported_units": unsupported_tokens,
            "has_unsupported": len(unsupported_tokens) > 0,
        },
    }), 200


@speech_to_sign_bp.route("/speech-to-sign/vocabulary", methods=["GET"])
def speech_to_sign_vocabulary():
    """GET /speech-to-sign/vocabulary?dialect=... — returns verified sign assets for the dialect."""
    dialect = request.args.get("dialect", "Indian Sign Language (ISL)")
    return jsonify(sign_library.get_available_vocabulary(dialect)), 200
