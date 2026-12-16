from flask import Blueprint, request, jsonify
from gemini_client import reconstruct_sentence

sentence_bp = Blueprint('sentence', __name__)


@sentence_bp.route('/sentence', methods=['POST', 'OPTIONS'])
def build_sentence():
    if request.method == 'OPTIONS':
        return jsonify({}), 200

    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({'error': 'Request JSON body must be an object.'}), 400

    words = data.get('words', [])
    if not isinstance(words, list) or any(not isinstance(w, str) for w in words):
        return jsonify({'error': 'Invalid format. "words" must be a list of strings.'}), 400

    cleaned = [w.strip() for w in words if w.strip()]
    if not cleaned:
        return jsonify({'sentence': '', 'warning': 'No words provided'}), 200
    if len(cleaned) > 100:
        return jsonify({'error': 'Too many tokens (max 100 words per sentence request).'}), 400

    sentence = reconstruct_sentence(cleaned)
    return jsonify({'sentence': sentence}), 200
