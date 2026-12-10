import os
import logging
from flask import Flask, jsonify
from flask_cors import CORS

from routes.sentence import sentence_bp
from routes.describe import describe_bp
from routes.gesture import gesture_bp
from routes.fingerspell import fingerspell_bp

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("SignBridge-Backend")

app = Flask(__name__)
CORS(app, resources={r"/*": {"origins": "*"}})

# Register blueprints
app.register_blueprint(sentence_bp)
app.register_blueprint(describe_bp)
app.register_blueprint(gesture_bp)
app.register_blueprint(fingerspell_bp)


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
        ]
    }), 200



if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5001))
    logger.info(f"Starting SignBridge Flask server on port {port}...")
    app.run(host='0.0.0.0', port=port, debug=True)
