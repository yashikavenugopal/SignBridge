import os
import logging
from flask import Flask, jsonify
from flask_cors import CORS

from routes.sentence import sentence_bp
from routes.describe import describe_bp
from routes.gesture import gesture_bp
from routes.fingerspell import fingerspell_bp
from routes.custom_gestures import custom_gestures_bp
from routes.speech_to_sign import speech_to_sign_bp
from routes.conversation import conversation_bp
from routes.isl_trainer import isl_trainer_bp
from routes.corrections import corrections_bp

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("SignBridge-Backend")

app = Flask(__name__)
CORS(app, resources={r"/*": {"origins": "*"}})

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


@app.route('/', methods=['GET'])
@app.route('/health', methods=['GET'])
def health_check():
    return jsonify({
        'status': 'online',
        'service': 'SignBridge AI Backend',
        'endpoints': [
            'POST /sentence',
            'POST /describe',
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
        ]
    }), 200



if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5001))
    logger.info(f"Starting SignBridge Flask server on port {port}...")
    app.run(host='0.0.0.0', port=port, debug=True)
