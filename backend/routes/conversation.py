"""
routes/conversation.py — Persistent Two-Way Conversation session endpoints.

Endpoints:
  GET    /conversation/history   — Load persisted conversation messages for a session
  POST   /conversation/messages  — Persist a signed/typed/spoken conversation message
  DELETE /conversation/history   — Clear persisted conversation history for a session
"""

from flask import Blueprint, request, jsonify
import storage

conversation_bp = Blueprint("conversation", __name__)


@conversation_bp.route("/conversation/history", methods=["GET", "DELETE", "OPTIONS"])
def conversation_history():
    if request.method == "OPTIONS":
        return jsonify({}), 200

    session_id = (request.args.get("session_id") or "default").strip() or "default"

    if request.method == "DELETE":
        storage.clear_conversation_messages(session_id)
        return jsonify({"status": "cleared", "session_id": session_id}), 200

    messages = storage.get_conversation_messages(session_id=session_id)
    return jsonify({"session_id": session_id, "messages": messages}), 200


@conversation_bp.route("/conversation/messages", methods=["POST", "OPTIONS"])
def save_conversation_message():
    if request.method == "OPTIONS":
        return jsonify({}), 200

    data = request.get_json(silent=True) or {}
    session_id = (data.get("session_id") or "default").strip() or "default"
    sender = (data.get("sender") or "").strip().lower()
    mode = (data.get("mode") or "typed").strip().lower()
    dialect = (data.get("dialect") or "Indian Sign Language (ISL)").strip()
    raw_text = (data.get("raw_text") or "").strip()
    glosses = data.get("glosses") or []
    isl_summary = data.get("isl_summary")

    if sender not in ("hearing", "deaf"):
        return jsonify({"error": "sender must be 'hearing' or 'deaf'."}), 400
    if not raw_text:
        return jsonify({"error": "raw_text must not be empty."}), 400

    saved = storage.save_conversation_message(
        session_id=session_id,
        sender=sender,
        mode=mode,
        dialect=dialect,
        raw_text=raw_text,
        glosses=glosses if isinstance(glosses, list) else [],
        isl_summary=isl_summary if isinstance(isl_summary, dict) else None,
    )
    return jsonify(saved), 201
