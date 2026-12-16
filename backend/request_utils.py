"""
request_utils.py — Shared request validation and image extraction utilities.

Eliminates duplicated multipart/base64 extraction logic across route blueprints,
enforces payload size limits before PIL decoding, and standardizes 400/413 errors.
"""

import base64
import binascii
from typing import Optional
from flask import Request

MAX_IMAGE_BYTES = 4 * 1024 * 1024  # 4 MB per single frame
MAX_BATCH_FRAMES = 60


class PayloadTooLargeError(ValueError):
    """Raised when an incoming image exceeds MAX_IMAGE_BYTES."""


def decode_base64_image(raw_str: str, max_bytes: int = MAX_IMAGE_BYTES) -> bytes:
    if not isinstance(raw_str, str) or not raw_str.strip():
        raise ValueError("Empty base64 image string.")
    img_str = raw_str.strip()
    if "," in img_str:
        img_str = img_str.split(",", 1)[1].strip()
    # Quick rough pre-check before allocating decoded buffer
    if (len(img_str) * 3) // 4 > max_bytes + 64:
        raise PayloadTooLargeError(f"Encoded image exceeds {max_bytes // (1024 * 1024)} MB limit.")

    missing = len(img_str) % 4
    if missing:
        img_str += "=" * (4 - missing)
    try:
        decoded = base64.b64decode(img_str, validate=False)
    except (binascii.Error, ValueError) as exc:
        raise ValueError(f"Invalid base64 image encoding: {exc}") from exc

    if not decoded:
        raise ValueError("Decoded image payload is empty.")
    if len(decoded) > max_bytes:
        raise PayloadTooLargeError(f"Image size ({len(decoded)} bytes) exceeds {max_bytes} byte limit.")
    return decoded


def extract_single_image_bytes(req: Request, max_bytes: int = MAX_IMAGE_BYTES) -> tuple[Optional[bytes], Optional[str], int]:
    """
    Extract one image byte payload from multipart ('file'/'image') or JSON base64.
    Returns (image_bytes, error_message, http_status).
    """
    for field in ("file", "image"):
        if field in req.files:
            raw = req.files[field].read(max_bytes + 1)
            if len(raw) > max_bytes:
                return None, f"Uploaded image exceeds {max_bytes // (1024 * 1024)} MB limit.", 413
            if not raw:
                return None, "Uploaded image file is empty.", 400
            return raw, None, 200

    data = req.get_json(silent=True)
    if data is None:
        return None, None, 400
    if not isinstance(data, dict):
        return None, "JSON request body must be an object.", 400

    image_data = data.get("image") or data.get("imageData") or data.get("file")
    if not image_data:
        return None, None, 400

    try:
        decoded = decode_base64_image(image_data, max_bytes=max_bytes)
        return decoded, None, 200
    except PayloadTooLargeError as exc:
        return None, str(exc), 413
    except ValueError as exc:
        return None, str(exc), 400


def extract_multi_image_frames(req: Request, max_bytes: int = MAX_IMAGE_BYTES) -> list[bytes]:
    """Extract 1..N image byte payloads from multipart or JSON ('images'/'frames'/'image')."""
    frames: list[bytes] = []

    for field in ("images", "frames"):
        if field in req.files:
            for f in req.files.getlist(field)[: MAX_BATCH_FRAMES + 1]:
                raw = f.read(max_bytes + 1)
                if len(raw) > max_bytes:
                    raise PayloadTooLargeError(f"Frame exceeds {max_bytes // (1024 * 1024)} MB limit.")
                if raw:
                    frames.append(raw)
    if not frames:
        for field in ("image", "file"):
            if field in req.files:
                for f in req.files.getlist(field)[: MAX_BATCH_FRAMES + 1]:
                    raw = f.read(max_bytes + 1)
                    if len(raw) > max_bytes:
                        raise PayloadTooLargeError(f"Frame exceeds {max_bytes // (1024 * 1024)} MB limit.")
                    if raw:
                        frames.append(raw)
                if frames:
                    break

    if len(frames) > MAX_BATCH_FRAMES:
        raise ValueError(f"Too many frames ({len(frames)}); maximum {MAX_BATCH_FRAMES}.")
    if frames:
        return frames

    data = req.get_json(silent=True) or {}
    if not isinstance(data, dict):
        raise ValueError("Request JSON must be an object.")

    raw_list = data.get("images") or data.get("frames")
    if isinstance(raw_list, list) and raw_list:
        if len(raw_list) > MAX_BATCH_FRAMES:
            raise ValueError(f"Too many frames ({len(raw_list)}); maximum {MAX_BATCH_FRAMES}.")
        return [decode_base64_image(item, max_bytes=max_bytes) for item in raw_list]

    single = data.get("image") or data.get("imageData")
    if single:
        return [decode_base64_image(single, max_bytes=max_bytes)]

    return []
