from flask import Blueprint, request, jsonify
from gemini_client import describe_scene
from request_utils import extract_single_image_bytes
from vision_navigator import (
    SAFETY_DISCLAIMER,
    analyze_navigation_frame,
    is_detector_ready,
)

describe_bp = Blueprint('describe', __name__)


@describe_bp.route('/describe', methods=['POST', 'OPTIONS'])
def describe():
    if request.method == 'OPTIONS':
        return jsonify({}), 200

    image_bytes, err_msg, status_code = extract_single_image_bytes(request)
    if err_msg and status_code == 413:
        return jsonify({'error': err_msg}), 413
    if not image_bytes:
        return jsonify({'error': err_msg or 'No image file or base64 string provided in request'}), 400

    caption = describe_scene(image_bytes)
    return jsonify({'caption': caption, 'description': caption}), 200


@describe_bp.route('/vision/status', methods=['GET', 'OPTIONS'])
def vision_status():
    if request.method == 'OPTIONS':
        return jsonify({}), 200

    return jsonify({
        'detector_ready': is_detector_ready(),
        'model': 'ssdlite320_mobilenet_v3_large',
        'lanes': ['left', 'centre', 'right'],
        'safety_disclaimer': SAFETY_DISCLAIMER,
    }), 200


@describe_bp.route('/vision/navigate', methods=['POST', 'OPTIONS'])
def vision_navigate():
    if request.method == 'OPTIONS':
        return jsonify({}), 200

    image_bytes, err_msg, status_code = extract_single_image_bytes(request)
    if err_msg:
        return jsonify({'error': err_msg}), status_code
    if not image_bytes:
        return jsonify({'error': 'No image file or base64 string provided in request'}), 400

    try:
        result = analyze_navigation_frame(image_bytes)
        return jsonify(result), 200
    except ValueError as exc:
        return jsonify({'error': str(exc)}), 400
    except Exception as exc:
        return jsonify({'error': f'Vision navigation failed: {exc}'}), 500
