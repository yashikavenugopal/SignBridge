"""
routes/fingerspell.py — POST /fingerspell

Accepts a webcam JPEG (multipart or base64 JSON) of a hand showing an ASL letter.
Returns { "letter": "A", "confidence": 0.98, "top3": [["A", 0.98], ["B", 0.01], ...] }

Model: huzaifanasirrr/realtime-sign-language-translator
Architecture: ResNet18 with custom FC head (512 → 512 → 26)
Val accuracy: 99.7% on 26 ASL letter classes
"""

import io
import base64
import logging

import torch
import torch.nn as nn
from torchvision import models, transforms
from PIL import Image
from flask import Blueprint, request, jsonify
from huggingface_hub import hf_hub_download
from typing import Optional
logger = logging.getLogger(__name__)

fingerspell_bp = Blueprint("fingerspell", __name__)

# ── Labels: A-Z in training order ────────────────────────────────────────────
LABELS = [chr(65 + i) for i in range(26)]  # ["A", "B", ..., "Z"]
CONFIDENCE_THRESHOLD = 0.45  # Requires 45%+ confidence to filter out noise & hallucinations



# ── Model architecture (must match checkpoint exactly) ────────────────────────
class SignLanguageModel(nn.Module):
    def __init__(self, num_classes: int = 26):
        super().__init__()
        self.model = models.resnet18(weights=None)
        self.model.fc = nn.Sequential(
            nn.Dropout(0.5),
            nn.Linear(512, 512),
            nn.ReLU(),
            nn.Dropout(0.3),
            nn.Linear(512, num_classes),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.model(x)


# ── ImageNet preprocessing (matches model training) ──────────────────────────
_transform = transforms.Compose([
    transforms.Resize((224, 224)),
    transforms.ToTensor(),
    transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
])


# ── Load model once at import time ────────────────────────────────────────────
_device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
_model: Optional[SignLanguageModel]  = None

def _load_model() -> SignLanguageModel:
    global _model
    if _model is not None:
        return _model

    logger.info("Downloading / loading fingerspell model from Hugging Face cache...")
    model_path = hf_hub_download(
        repo_id="huzaifanasirrr/realtime-sign-language-translator",
        filename="best_model.pth",
    )
    checkpoint = torch.load(model_path, map_location=_device, weights_only=False)
    m = SignLanguageModel(num_classes=26)
    m.load_state_dict(checkpoint["model_state_dict"])
    m.to(_device)
    m.eval()
    _model = m
    logger.info(f"Fingerspell model ready on {_device} (val_acc={checkpoint.get('val_acc', '?'):.2f}%)")
    return _model


# Load eagerly so the first request isn't slow
try:
    _load_model()
except Exception as e:
    logger.warning(f"Could not pre-load fingerspell model: {e}")


def get_model_and_device():
    """Return the singleton pretrained ResNet18 model and compute device."""
    return _load_model(), _device


def get_preprocess_transform():
    """Return the exact ImageNet preprocessing transform used by the HF model."""
    return _transform


def extract_embedding_from_pil(img: Image.Image) -> torch.Tensor:
    """
    Extract a 512-dim visual embedding from the pretrained ResNet18 backbone
    (prior to the 26-class FC head) without modifying pretrained weights.
    """
    model = _load_model()
    rgb_img = img.convert("RGB")
    tensor = _transform(rgb_img).unsqueeze(0).to(_device)

    with torch.no_grad():
        resnet = model.model
        x = resnet.conv1(tensor)
        x = resnet.bn1(x)
        x = resnet.relu(x)
        x = resnet.maxpool(x)
        x = resnet.layer1(x)
        x = resnet.layer2(x)
        x = resnet.layer3(x)
        x = resnet.layer4(x)
        x = resnet.avgpool(x)
        emb = torch.flatten(x, 1)[0]

    return emb.detach().cpu()


def _predict(image_bytes: bytes) -> dict:
    model = _load_model()
    img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    tensor = _transform(img).unsqueeze(0).to(_device)

    with torch.no_grad():
        output = model(tensor)
        probs  = torch.softmax(output, dim=1)[0]

    top3_vals, top3_idxs = probs.topk(3)
    top3 = [[LABELS[i.item()], round(v.item(), 4)] for v, i in zip(top3_vals, top3_idxs)]

    best_idx    = top3_idxs[0].item()
    best_conf   = round(top3_vals[0].item(), 4)
    best_letter = LABELS[best_idx] if best_conf >= CONFIDENCE_THRESHOLD else None

    return {
        "letter":     best_letter,
        "confidence": best_conf,
        "threshold":  CONFIDENCE_THRESHOLD,
        "top3":       top3,
    }


# ── Flask endpoint ────────────────────────────────────────────────────────────
@fingerspell_bp.route("/fingerspell", methods=["POST", "OPTIONS"])
def fingerspell():
    """
    POST /fingerspell
    Accepts multipart: field 'image' or 'file'
    Or JSON: { "image": "data:image/jpeg;base64,..." }
    Returns: { "letter": "A" | null, "confidence": 0.98, "top3": [...] }
    """
    if request.method == "OPTIONS":
        return jsonify({}), 200

    image_bytes: bytes | None = None

    # Multipart upload
    for field in ("image", "file"):
        if field in request.files:
            image_bytes = request.files[field].read()
            break

    # JSON base64 fallback
    if image_bytes is None:
        data = request.get_json(silent=True) or {}
        img_str = data.get("image") or data.get("imageData")
        if img_str:
            if "," in img_str:
                img_str = img_str.split(",", 1)[1]
            img_str = img_str.strip()
            missing = len(img_str) % 4
            if missing:
                img_str += "=" * (4 - missing)
            try:
                image_bytes = base64.b64decode(img_str)
            except Exception as e:
                return jsonify({"error": f"Invalid base64: {e}"}), 400

    if not image_bytes:
        return jsonify({"error": "No image provided. Send multipart 'image' field or JSON 'image' base64."}), 400

    try:
        result = _predict(image_bytes)
        # Non-breaking integration: attach custom gesture prediction if a custom HF model is trained
        try:
            import custom_gesture_model as cgm
            if cgm.has_trained_hf_model():
                result["custom_gesture"] = cgm.predict_hf_from_bytes(image_bytes)
        except Exception as custom_err:
            logger.debug(f"Custom gesture check skipped: {custom_err}")
    except Exception as e:
        logger.error(f"Fingerspell prediction failed: {e}")
        return jsonify({"error": f"Prediction failed: {str(e)}"}), 500

    return jsonify(result), 200


@fingerspell_bp.route("/fingerspell/status", methods=["GET"])
def fingerspell_status():
    """GET /fingerspell/status — quick health check for the fingerspell model."""
    ready = _model is not None
    return jsonify({
        "model_ready": ready,
        "labels": LABELS,
        "num_classes": len(LABELS),
        "device": str(_device),
        "confidence_threshold": CONFIDENCE_THRESHOLD,
    }), 200
