from flask import Blueprint, request, jsonify
from gemini_client import reconstruct_sentence

sentence_bp = Blueprint('sentence', __name__)

@sentence_bp.route('/sentence', methods=['POST', 'OPTIONS'])
def build_sentence():
    if request.method == 'OPTIONS':
        return jsonify({}), 200

    data = request.get_json(silent=True) or {}
    words = data.get('words', [])

    if not isinstance(words, list):
        return jsonify({'error': 'Invalid format. "words" must be a list of strings.'}), 400

    if not words:
        return jsonify({'sentence': '', 'warning': 'No words provided'}), 200

    sentence = reconstruct_sentence(words)
    return jsonify({'sentence': sentence}), 200
