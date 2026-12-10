import base64
from flask import Blueprint, request, jsonify
from gemini_client import describe_scene

describe_bp = Blueprint('describe', __name__)

@describe_bp.route('/describe', methods=['POST', 'OPTIONS'])
def describe():
    if request.method == 'OPTIONS':
        return jsonify({}), 200

    image_bytes = None

    # Handle multipart form file upload
    if 'file' in request.files:
        file = request.files['file']
        image_bytes = file.read()
    elif 'image' in request.files:
        file = request.files['image']
        image_bytes = file.read()
    else:
        # Handle JSON body with base64 encoded image
        data = request.get_json(silent=True) or {}
        image_data = data.get('image') or data.get('imageData') or data.get('file')
        if image_data:
            if ',' in image_data:
                image_data = image_data.split(',', 1)[1]
            # Strip whitespace and fix missing padding
            image_data = image_data.strip()
            missing_padding = len(image_data) % 4
            if missing_padding:
                image_data += '=' * (4 - missing_padding)
            try:
                image_bytes = base64.b64decode(image_data)
            except Exception as e:
                # Fallback to empty bytes so describe_scene returns fallback caption
                image_bytes = b""

    if not image_bytes:
        return jsonify({'error': 'No image file or base64 string provided in request'}), 400

    caption = describe_scene(image_bytes)
    return jsonify({'caption': caption}), 200
