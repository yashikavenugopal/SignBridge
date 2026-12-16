from flask import Blueprint, request, jsonify
import storage

emergency_bp = Blueprint("emergency", __name__)


@emergency_bp.route("/emergency/profile", methods=["GET", "POST", "OPTIONS"])
def emergency_profile():
    if request.method == "OPTIONS":
        return jsonify({}), 200

    user_id = (request.args.get("user_id") or "default").strip() or "default"
    if request.method == "GET":
        return jsonify({
            "profile": storage.get_emergency_profile(user_id),
            "recent_alerts": storage.list_emergency_alerts(user_id, limit=5),
        }), 200

    data = request.get_json(silent=True) or {}
    full_name = str(data.get("full_name", "")).strip()
    blood_type = str(data.get("blood_type", "")).strip()
    medical_conditions = str(data.get("medical_conditions", "")).strip()
    emergency_notes = str(data.get("emergency_notes", "")).strip()
    raw_contacts = data.get("contacts") or []
    if not isinstance(raw_contacts, list):
        return jsonify({"error": "'contacts' must be a list."}), 400

    cleaned_contacts = []
    for c in raw_contacts[:5]:
        if isinstance(c, dict) and (c.get("name") or c.get("phone")):
            cleaned_contacts.append({
                "name": str(c.get("name", "")).strip(),
                "relation": str(c.get("relation", "")).strip(),
                "phone": str(c.get("phone", "")).strip(),
            })

    profile = storage.save_emergency_profile(
        user_id=user_id,
        full_name=full_name,
        blood_type=blood_type,
        medical_conditions=medical_conditions,
        emergency_notes=emergency_notes,
        contacts=cleaned_contacts,
    )
    return jsonify({"profile": profile}), 200


@emergency_bp.route("/emergency/alert", methods=["POST", "OPTIONS"])
def create_emergency_alert():
    if request.method == "OPTIONS":
        return jsonify({}), 200

    data = request.get_json(silent=True) or {}
    user_id = str(data.get("user_id") or "default").strip() or "default"
    alert_type = str(data.get("alert_type") or "sos").strip().lower()
    message = str(data.get("message") or "Deaf/Mute SOS Assistance Requested").strip()
    lat = data.get("latitude")
    lon = data.get("longitude")
    loc_label = str(data.get("location_label") or "").strip() or None

    profile = storage.get_emergency_profile(user_id)
    record = storage.record_emergency_alert(
        user_id=user_id,
        alert_type=alert_type,
        message=message,
        latitude=float(lat) if lat is not None else None,
        longitude=float(lon) if lon is not None else None,
        location_label=loc_label,
        contacts=profile.get("contacts", []),
    )
    return jsonify({
        "alert": record,
        "profile": profile,
        "note": "Alert logged locally. Use device phone/SMS actions to contact emergency services or saved responders.",
    }), 201
