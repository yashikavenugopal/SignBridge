import os
import time
import atexit
import logging
from flask import Flask, jsonify, request, g
from flask_cors import CORS

import storage

from routes.sentence import sentence_bp
from routes.describe import describe_bp
from routes.gesture import gesture_bp
from routes.fingerspell import fingerspell_bp
from routes.custom_gestures import custom_gestures_bp
from routes.speech_to_sign import speech_to_sign_bp
from routes.conversation import conversation_bp
from routes.isl_trainer import isl_trainer_bp
from routes.corrections import corrections_bp
from routes.isl_dictionary import isl_dictionary_bp
from routes.emergency import emergency_bp

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("SignBridge-Backend")

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 16 * 1024 * 1024  # 16 MB request cap
CORS(app, resources={r"/*": {"origins": "*"}})

atexit.register(storage.close_all_connections)


@app.before_request
def _track_request_start():
    g._req_t0 = time.perf_counter()


@app.after_request
def _log_request_timing(response):
    t0 = getattr(g, "_req_t0", None)
    if t0 is not None:
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        response.headers["X-Response-Time-Ms"] = f"{elapsed_ms:.1f}"
        if elapsed_ms >= 250.0:
            logger.info(f"Slow request {request.method} {request.path} -> {response.status_code} ({elapsed_ms:.1f}ms)")
    return response


@app.errorhandler(413)
def _handle_payload_too_large(_err):
    return jsonify({"error": "Request payload exceeds maximum 16 MB limit."}), 413


@app.errorhandler(500)
def _handle_internal_error(err):
    logger.error(f"Unhandled server error on {request.method} {request.path}: {err}")
    return jsonify({"error": "Internal server error."}), 500

# Register blueprints
app.register_blueprint(sentence_bp)
app.register_blueprint(describe_bp)
app.register_blueprint(gesture_bp)
app.register_blueprint(fingerspell_bp)
app.register_blueprint(custom_gestures_bp)
app.register_blueprint(speech_to_sign_bp)
app.register_blueprint(conversation_bp)
app.register_blueprint(isl_trainer_bp)
app.register_blueprint(corrections_bp)
app.register_blueprint(isl_dictionary_bp)
app.register_blueprint(emergency_bp)


@app.route('/', methods=['GET'])
@app.route('/health', methods=['GET'])
def health_check():
    return jsonify({
        'status': 'online',
        'service': 'SignBridge AI Backend',
        'endpoints': [
            'POST /sentence',
            'POST /describe',
            'POST /vision/navigate',
            'GET  /vision/status',
            'POST /collect',
            'POST /train',
            'POST /classify',
            'GET  /gesture-status',
            'POST /fingerspell',
            'GET  /fingerspell/status',
            'POST /custom-gestures',
            'POST /custom-gestures/samples',
            'POST /custom-gestures/train',
            'GET  /custom-gestures/status',
            'GET  /custom-gestures/labels',
            'POST /custom-gestures/test',
            'POST /speech-to-sign',
            'GET  /speech-to-sign/vocabulary',
            'GET  /conversation/history',
            'POST /conversation/messages',
            'DELETE /conversation/history',
            'GET  /isl-trainer/curriculum',
            'POST /isl-trainer/evaluate',
            'GET  /isl-trainer/progress',
            'POST /corrections/submit',
            'GET  /corrections',
            'POST /corrections/<id>/review',
            'POST /corrections/retrain',
            'GET  /models/versions',
            'POST /models/rollback',
            'GET  /isl-dictionary',
            'GET  /isl-dictionary/categories',
            'GET  /isl-dictionary/stats',
            'POST /isl-dictionary/import',
            'POST /isl-dictionary/<sign_id>/verify',
            'GET  /emergency/profile',
            'POST /emergency/profile',
            'POST /emergency/alert',
        ]
    }), 200



if __name__ == '__main__':
    try:
        import gesture_model as gm
        gm.ensure_validated_active_model()
    except Exception as exc:
        logger.warning(f"Startup gesture model sync skipped: {exc}")

    try:
        import isl_dictionary
        isl_dictionary.seed_dictionary_if_needed()
    except Exception as exc:
        logger.warning(f"Startup ISL dictionary sync skipped: {exc}")

    try:
        from vision_navigator import load_detector
        load_detector()
        logger.info("Vision obstacle detector loaded and ready.")
    except Exception as exc:
        logger.warning(f"Vision obstacle detector warmup skipped: {exc}")

    port = int(os.environ.get('PORT', 5001))
    debug_mode = os.environ.get('FLASK_DEBUG', '0') == '1'
    logger.info(f"Starting SignBridge Flask server on port {port} (debug={debug_mode})...")
    app.run(host='0.0.0.0', port=port, debug=debug_mode)
