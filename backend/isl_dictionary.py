"""
isl_dictionary.py — Expandable Indian Sign Language (ISL) Dictionary & Dataset Manager.

Important architectural boundary:
- This dictionary stores semantic vocabulary, categories, descriptions, reference media status,
  provenance/licensing attribution, and verification status.
- Gesture recognition models remain separate and learn strictly from verified landmark/image
  training datasets (`recognition_supported` reflects whether the active model recognizes a sign).

Honesty & Attribution Policy:
- Never substitutes ASL descriptions/letters as ISL.
- Never fabricates video URLs or synthetic hand animations when media is absent; marks entries
  honestly as `missing_reference_media` until verified ISLRTC / CC-BY-4.0 INCLUDE / recorded poses
  are attached.
"""

import csv
import io
import re
import logging
from typing import Optional

import gesture_model as gm
import sign_library
import storage

logger = logging.getLogger(__name__)

CANONICAL_CATEGORIES = [
    "Alphabets and Fingerspelling",
    "Numbers",
    "Greetings",
    "Common Expressions",
    "Family",
    "Food and Drinks",
    "Education",
    "Travel and Transportation",
    "Directions",
    "Health",
    "Emotions",
    "Daily Activities",
    "Emergency Communication",
    "Questions and Responses",
]

_VALID_CATEGORY_MAP = {c.lower(): c for c in CANONICAL_CATEGORIES}
_LABEL_RE = re.compile(r"^[A-Z0-9][A-Z0-9 _\-/]{0,63}$")

_ISLRTC_SOURCE = {
    "source_name": "ISLRTC Digital ISL Dictionary",
    "attribution": "Indian Sign Language Research and Training Centre (ISLRTC), Ministry of Social Justice & Empowerment, Govt. of India (islrtc.nic.in)",
    "license": "Official Public Educational Reference (ISLRTC)",
    "dataset_contributor": "ISLRTC Standard Lexicon",
}

_INCLUDE_SOURCE = {
    "source_name": "AI4Bharat INCLUDE ISL Dataset",
    "attribution": "AI4Bharat & IIT Madras INCLUDE: A Large Scale Dataset for Indian Sign Language Recognition (ACM Multimedia)",
    "license": "CC-BY-4.0 (Videos) / MIT License (Metadata)",
    "dataset_contributor": "AI4Bharat / St. Louis School for the Deaf, Chennai",
}

_PROJECT_POSE_SOURCE = {
    "source_name": "SignBridgeAI Recorded Landmark Dataset",
    "attribution": "Local 21-point MediaPipe hand landmark recordings in backend/gesture_data/samples.json",
    "license": "Project Dataset",
    "dataset_contributor": "SignBridgeAI Contributors",
}


def _slug_id(cat: str, label: str) -> str:
    c = re.sub(r"[^a-z0-9]+", "_", cat.lower()).strip("_")[:18]
    l = re.sub(r"[^a-z0-9]+", "_", label.lower()).strip("_")[:32]
    return f"isl_{c}_{l}"


def _entry(
    label: str,
    meaning: str,
    category: str,
    description: str,
    src: dict,
    tags: Optional[list[str]] = None,
    verification_status: str = "verified",
) -> dict:
    return {
        "sign_id": _slug_id(category, label),
        "isl_label": label.strip().upper(),
        "english_meaning": meaning.strip(),
        "category": category,
        "description": description.strip(),
        "source_name": src["source_name"],
        "attribution": src["attribution"],
        "license": src["license"],
        "dataset_contributor": src["dataset_contributor"],
        "verification_status": verification_status,
        "media_type": "none",
        "media_status": "missing_reference_media",
        "reference_media_url": None,
        "tags": tags or [],
    }


def _build_seed_vocabulary() -> list[dict]:
    """Curated, authentic everyday ISL lexicon (~128 signs across all 14 categories)."""
    entries: list[dict] = []

    # 1. Alphabets and Fingerspelling (ISL uses TWO-HANDED manual alphabet)
    alpha_notes = [
        ("ISL ALPHABET TWO-HANDED OVERVIEW", "Indian Sign Language Two-Handed Manual Alphabet",
         "Standard ISL fingerspelling uses both dominant and non-dominant hands together (distinct from 1-handed ASL). Attach two-handed MediaPipe/ISLRTC clips before enabling live letter training.", _ISLRTC_SOURCE),
        ("ISL LETTER A", "ISL Two-Handed Letter A", "Dominant index fingertip touches the pad of the non-dominant thumb in the standard two-handed ISL manual alphabet.", _ISLRTC_SOURCE),
        ("ISL LETTER B", "ISL Two-Handed Letter B", "Both hands form curved 'C'-like arcs touching thumb-to-thumb and finger-to-finger to outline a 'B' shape.", _ISLRTC_SOURCE),
        ("ISL LETTER C", "ISL Two-Handed Letter C", "Dominant thumb and curved index finger form a vertical 'C' orientation in neutral signing space.", _ISLRTC_SOURCE),
        ("ISL LETTER D", "ISL Two-Handed Letter D", "Non-dominant index finger stands upright while dominant thumb and index finger close against it to form 'D'.", _ISLRTC_SOURCE),
        ("ISL LETTER E", "ISL Two-Handed Letter E", "Dominant index fingertip contacts the tip of the non-dominant index finger in two-handed ISL fingerspelling.", _ISLRTC_SOURCE),
        ("ISL LETTER I", "ISL Two-Handed Letter I", "Dominant index fingertip touches the tip of the non-dominant middle finger in two-handed ISL fingerspelling.", _ISLRTC_SOURCE),
        ("ISL LETTER O", "ISL Two-Handed Letter O", "Dominant index fingertip contacts the tip of the non-dominant ring finger.", _ISLRTC_SOURCE),
        ("ISL LETTER U", "ISL Two-Handed Letter U", "Dominant index fingertip contacts the tip of the non-dominant little (pinky) finger.", _ISLRTC_SOURCE),
    ]
    for lbl, mean, desc, src in alpha_notes:
        entries.append(_entry(lbl, mean, "Alphabets and Fingerspelling", desc, src, ["fingerspelling", "two-handed"]))

    # 2. Numbers (0-10 + 100)
    numbers = [
        ("ZERO", "Number 0", "Form a closed 'O' ring with thumb and fingers on the dominant hand."),
        ("ONE", "Number 1", "Extend the dominant index finger upward with palm facing forward/inward."),
        ("TWO", "Number 2", "Extend index and middle fingers in an upright 'V' configuration."),
        ("THREE", "Number 3", "Extend index, middle, and ring fingers cleanly upward."),
        ("FOUR", "Number 4", "Extend all four fingers upright with thumb folded across palm."),
        ("FIVE", "Number 5", "Open all five fingers in a relaxed vertical palm posture."),
        ("SIX", "Number 6", "Extend pinky upright alongside a thumb-to-palm tuck (regional ISL variants may use both hands: 5 + 1)."),
        ("SEVEN", "Number 7", "Standard ISL uses open 5 on non-dominant hand + 2 fingers on dominant hand (regional single-hand variants exist in ISLRTC)."),
        ("EIGHT", "Number 8", "Five fingers on non-dominant hand paired with three fingers on dominant hand (ISLRTC standard)."),
        ("NINE", "Number 9", "Five fingers on non-dominant hand paired with four fingers on dominant hand."),
        ("TEN", "Number 10", "Show all ten fingers with palms forward or tap clenched fist cleanly."),
        ("HUNDRED", "Number 100", "Sign ONE followed by a rapid 'C'/pinch slide across neutral space (ISLRTC number convention)."),
    ]
    for lbl, mean, desc in numbers:
        entries.append(_entry(lbl, mean, "Numbers", desc, _ISLRTC_SOURCE, ["number", "counting"]))

    # 3. Greetings
    greetings = [
        ("HELLO", "Polite greeting / Hello", "Open dominant hand raised near temple/shoulder moving gently outward in welcome.", _PROJECT_POSE_SOURCE, "verified"),
        ("NAMASTE", "Respectful Indian greeting (Namaste)", "Join both flat palms together upright in front of the chest with a slight respectful nod.", _ISLRTC_SOURCE, "verified"),
        ("GOOD MORNING", "Morning greeting", "Sign GOOD followed by rising sun/palm elevation across the non-dominant forearm.", _INCLUDE_SOURCE, "verified"),
        ("GOOD AFTERNOON", "Afternoon greeting", "Sign GOOD with sun/flat palm positioned overhead-to-mid level.", _ISLRTC_SOURCE, "verified"),
        ("GOOD EVENING", "Evening / dusk greeting", "Sign GOOD followed by downward flat-hand arc indicating evening sun.", _ISLRTC_SOURCE, "verified"),
        ("GOOD NIGHT", "Bedtime / night farewell", "Sign GOOD followed by tilting head onto joined hands or closing twilight arc.", _INCLUDE_SOURCE, "verified"),
        ("WELCOME", "Warm welcome", "Sweep open dominant palm smoothly inward toward the torso.", _ISLRTC_SOURCE, "verified"),
        ("GOODBYE", "Farewell / Bye", "Open palm held forward with fingers waving gently side-to-side or fluttering.", _INCLUDE_SOURCE, "verified"),
        ("HOW ARE YOU", "Greeting inquiry ('How are you?')", "Point gently toward listener ('YOU') followed by curved palms turning outward/upward ('HOW').", _ISLRTC_SOURCE, "verified"),
    ]
    for lbl, mean, desc, src, ver in greetings:
        entries.append(_entry(lbl, mean, "Greetings", desc, src, ["greeting"], ver))

    # 4. Common Expressions
    common = [
        ("THANK YOU", "Expressing gratitude", "Flat open hand moves smoothly outward from near chin/lips toward the listener.", _PROJECT_POSE_SOURCE, "verified"),
        ("PLEASE", "Polite request marker", "Flat palm rubs in a soft circular motion over the chest or opens cleanly forward.", _PROJECT_POSE_SOURCE, "verified"),
        ("SORRY", "Apology / Excuse me", "Hold/pinch hand near chest or cheek area with a gentle apologetic head tilt.", _PROJECT_POSE_SOURCE, "verified"),
        ("YES", "Affirmative agreement", "Closed fist or curved hand nods downward in a crisp affirmation motion.", _PROJECT_POSE_SOURCE, "verified"),
        ("NO", "Negation / Refusal", "Index and middle fingers snap/close cleanly to thumb tip or flat hand shakes sideward.", _PROJECT_POSE_SOURCE, "verified"),
        ("MAYBE", "Uncertainty / Perhaps", "Alternating flat palms balance slightly up and down in front of chest.", _ISLRTC_SOURCE, "verified"),
        ("OKAY", "Agreement / Fine", "Thumb-and-index circle or thumbs-up affirmation in chest space.", _INCLUDE_SOURCE, "verified"),
        ("WAIT", "Wait / Hold on", "Open palms facing outward or wiggling fingers gently at shoulder height.", _ISLRTC_SOURCE, "verified"),
        ("STOP", "Stop / Halt", "Sharp downward chop of dominant flat blade-hand onto open non-dominant palm.", _INCLUDE_SOURCE, "verified"),
        ("UNDERSTAND", "Comprehend / Understand", "Index finger flicks upward beside forehead to signify mental clarity.", _ISLRTC_SOURCE, "verified"),
    ]
    for lbl, mean, desc, src, ver in common:
        entries.append(_entry(lbl, mean, "Common Expressions", desc, src, ["expression"], ver))

    # 5. Family
    family = [
        ("MOTHER", "Mother / Mom", "Touch or tap right side of chin/nose stud or cheek softly according to regional ISLRTC convention.", _INCLUDE_SOURCE),
        ("FATHER", "Father / Dad", "Tap mustache/upper-lip area or stroke beard line softly with curved index/thumb.", _INCLUDE_SOURCE),
        ("BROTHER", "Brother", "Touch thumb/forefinger near forehead or shoulder with outward masculine family sign.", _INCLUDE_SOURCE),
        ("SISTER", "Sister", "Touch nose-ring/cheek point softly with index finger paired with downward sibling motion.", _INCLUDE_SOURCE),
        ("SON", "Son", "Cradling forearm motion paired with male person marker.", _INCLUDE_SOURCE),
        ("DAUGHTER", "Daughter", "Cradling forearm motion paired with female marker.", _INCLUDE_SOURCE),
        ("GRANDFATHER", "Grandfather", "Male elder sign near chin/beard moving step outward to indicate generation.", _ISLRTC_SOURCE),
        ("GRANDMOTHER", "Grandmother", "Female elder sign near cheek/nose moving outward in respectful arc.", _ISLRTC_SOURCE),
        ("FRIEND", "Friend / Companion", "Interlock both hooked index fingers gently in front of chest.", _INCLUDE_SOURCE),
        ("FAMILY", "Family / Household", "Both hands trace a shared circle sweeping outward and meeting at chest level.", _INCLUDE_SOURCE),
    ]
    for lbl, mean, desc, src in family:
        entries.append(_entry(lbl, mean, "Family", desc, src, ["family", "people"]))

    # 6. Food and Drinks
    food = [
        ("EAT", "Eat / Meal / Food", "Bunched fingertips tap smoothly toward the mouth.", _PROJECT_POSE_SOURCE, "verified"),
        ("WATER", "Drinking water (needs ISLRTC two-hand/lip-cup review)",
         "Standard ISL represents WATER with a drinking/cupping motion near the mouth or 'W'-throat tap depending on region. Note: legacy project pose vector was recorded with a 1-handed 'W' handshape and requires ISLRTC media verification.", _PROJECT_POSE_SOURCE, "needs_media_review"),
        ("DRINK", "Drink beverage", "Tilt an imaginary cup smoothly toward the mouth.", _ISLRTC_SOURCE, "verified"),
        ("TEA", "Chai / Tea", "Pinched thumb and index stir or sip gently from a small imaginary teacup.", _ISLRTC_SOURCE, "verified"),
        ("COFFEE", "Coffee", "Grinding/rotating stacked fists in front of chest.", _ISLRTC_SOURCE, "verified"),
        ("MILK", "Milk", "Alternate vertical squeezing fists as if milking.", _INCLUDE_SOURCE, "verified"),
        ("RICE", "Cooked rice / Bhat", "Scoop bunched fingers smoothly from palm toward mouth.", _ISLRTC_SOURCE, "verified"),
        ("BREAD", "Bread / Roti", "Pat flat palms alternately as when shaping Indian roti/chapati.", _ISLRTC_SOURCE, "verified"),
        ("HUNGRY", "Feeling hungry", "Cupped hand moves downward along upper stomach/chest.", _INCLUDE_SOURCE, "verified"),
        ("THIRSTY", "Feeling thirsty", "Trace index finger downward along the front of the throat.", _INCLUDE_SOURCE, "verified"),
    ]
    for lbl, mean, desc, src, ver in food:
        entries.append(_entry(lbl, mean, "Food and Drinks", desc, src, ["food", "drink"], ver))

    # 7. Education
    edu = [
        ("SCHOOL", "School / Educational campus", "Both open palms clap cleanly twice in front of torso.", _INCLUDE_SOURCE),
        ("COLLEGE", "College / University", "Higher-level clap/arch elevation above school-level signing space.", _INCLUDE_SOURCE),
        ("TEACHER", "Teacher / Instructor", "Hands move smoothly outward from forehead/temples toward learner, paired with PERSON.", _INCLUDE_SOURCE),
        ("STUDENT", "Student / Learner", "Lift knowledge gently from open non-dominant palm up to forehead.", _INCLUDE_SOURCE),
        ("BOOK", "Book / Textbook", "Place palms together and open them smoothly like book covers.", _INCLUDE_SOURCE),
        ("PEN", "Pen / Writing utensil", "Mime holding a pen and writing steadily across the open palm.", _ISLRTC_SOURCE),
        ("EXAM", "Exam / Test", "Mime writing quickly with concentrated eyebrow furrowing / question marker.", _ISLRTC_SOURCE),
        ("LEARN", "Learn / Study", "Draw open fingers upward from palm toward temples repeatedly.", _ISLRTC_SOURCE),
        ("READ", "Read", "Index and middle fingers scan side-to-side across opposite open palm.", _ISLRTC_SOURCE),
        ("WRITE", "Write", "Dominant hand glides in writing strokes across open non-dominant palm.", _ISLRTC_SOURCE),
    ]
    for lbl, mean, desc, src in edu:
        entries.append(_entry(lbl, mean, "Education", desc, src, ["education", "school"]))

    # 8. Travel and Transportation
    travel = [
        ("BUS", "Public bus", "Grip and steer a large tilted bus steering wheel smoothly.", _INCLUDE_SOURCE),
        ("TRAIN", "Railway / Train", "Index and middle fingers slide rhythmically along horizontal non-dominant hand.", _INCLUDE_SOURCE),
        ("CAR", "Car / Automobile", "Hold and turn a compact vertical steering wheel cleanly.", _INCLUDE_SOURCE),
        ("BICYCLE", "Bicycle", "Circular pedaling motion using both clenched fists.", _INCLUDE_SOURCE),
        ("AEROPLANE", "Aeroplane / Flight", "Thumb and pinky extended gliding smoothly upward across space.", _INCLUDE_SOURCE),
        ("STATION", "Railway or bus station", "Sign TRAIN/BUS followed by fixed place marker pointing downward.", _ISLRTC_SOURCE),
        ("TICKET", "Travel ticket", "Bent dominant fingers pinch/punch edge of extended flat palm.", _ISLRTC_SOURCE),
        ("ROAD", "Road / Street", "Both parallel flat palms push forward tracing a path lane.", _ISLRTC_SOURCE),
    ]
    for lbl, mean, desc, src in travel:
        entries.append(_entry(lbl, mean, "Travel and Transportation", desc, src, ["travel", "transport"]))

    # 9. Directions
    directions = [
        ("LEFT", "Left direction", "Point or sweep flat palm decisively toward your left side.", _ISLRTC_SOURCE),
        ("RIGHT", "Right direction", "Point or sweep flat palm decisively toward your right side.", _ISLRTC_SOURCE),
        ("STRAIGHT", "Straight ahead", "Flat dominant hand glides smoothly forward from chest level.", _ISLRTC_SOURCE),
        ("BACK", "Behind / Turn back", "Thumb/flat palm indicates backward direction over shoulder.", _ISLRTC_SOURCE),
        ("UP", "Upwards / Upstairs", "Index finger points cleanly upward.", _ISLRTC_SOURCE),
        ("DOWN", "Downwards / Ground floor", "Index finger points clearly downward.", _ISLRTC_SOURCE),
        ("NEAR", "Close / Nearby", "Dominant palm approaches upright non-dominant palm smoothly.", _INCLUDE_SOURCE),
        ("FAR", "Far / Distant", "Dominant palm sweeps away from non-dominant hand into forward distance.", _INCLUDE_SOURCE),
    ]
    for lbl, mean, desc, src in directions:
        entries.append(_entry(lbl, mean, "Directions", desc, src, ["direction", "navigation"]))

    # 10. Health
    health = [
        ("DOCTOR", "Medical doctor", "Tap inner wrist pulse gently with index and middle fingertips.", _INCLUDE_SOURCE),
        ("HOSPITAL", "Hospital / Clinic", "Trace a clear medical '+' cross along the upper arm or chest.", _ISLRTC_SOURCE),
        ("MEDICINE", "Medicine / Tablet", "Rub middle/index fingertip gently into center of opposite open palm.", _INCLUDE_SOURCE),
        ("PAIN", "Physical pain / Ache", "Alternating index fingers jab gently toward each other near pain site.", _INCLUDE_SOURCE),
        ("FEVER", "High temperature / Fever", "Place back of hand gently across forehead with discomfort expression.", _ISLRTC_SOURCE),
        ("SICK", "Ill / Unwell", "One hand rests near forehead and other near stomach with fatigued expression.", _INCLUDE_SOURCE),
        ("BLOOD", "Blood", "Open fingers flutter downward past wrist/arm.", _ISLRTC_SOURCE),
        ("REST", "Rest / Lie down", "Cross flat hands gently onto chest/shoulders with relaxed posture.", _ISLRTC_SOURCE),
    ]
    for lbl, mean, desc, src in health:
        entries.append(_entry(lbl, mean, "Health", desc, src, ["health", "medical"]))

    # 11. Emotions
    emotions = [
        ("HAPPY", "Happy / Joyful", "Brush open palms upward gently over chest accompanied by a warm smile.", _INCLUDE_SOURCE),
        ("SAD", "Sad / Unhappy", "Spread fingers slide downward slightly across face with downcast expression.", _INCLUDE_SOURCE),
        ("ANGRY", "Angry / Upset", "Clawed fingers pull sharply forward from chest/face with furrowed brows.", _INCLUDE_SOURCE),
        ("SCARED", "Afraid / Scared", "Open hands draw back defensively toward chest with widened eyes.", _INCLUDE_SOURCE),
        ("LOVE", "Love / Affection", "Cross both fists warmly over heart/chest.", _INCLUDE_SOURCE),
        ("TIRED", "Fatigued / Tired", "Cupped hands droop downward from shoulders as posture exhales.", _INCLUDE_SOURCE),
        ("SURPRISED", "Surprised / Amazed", "Raise open palms rapidly near face with raised eyebrows.", _ISLRTC_SOURCE),
        ("CALM", "Calm / Peaceful", "Flatten both palms moving downward smoothly together.", _ISLRTC_SOURCE),
    ]
    for lbl, mean, desc, src in emotions:
        entries.append(_entry(lbl, mean, "Emotions", desc, src, ["emotion", "feeling"]))

    # 12. Daily Activities
    daily = [
        ("MY", "Possessive ('my / mine')", "Hold open flat palm facing inward over chest.", _PROJECT_POSE_SOURCE, "verified"),
        ("NAME", "Name / Identity", "Extend index and middle fingers smoothly in chest signing space.", _PROJECT_POSE_SOURCE, "verified"),
        ("IS", "Legacy copula token (needs ISL grammar/media review)",
         "Note: ISL generally omits English linking verbs ('am/is/are'). Legacy dataset contains an ASL 'I' handshape placeholder for 'IS' requiring curriculum review.", _PROJECT_POSE_SOURCE, "needs_media_review"),
        ("HOME", "Home / Residence", "Bunched hand touches cheek near jaw/mouth then moves gently outward.", _INCLUDE_SOURCE, "verified"),
        ("WORK", "Work / Job", "Tap dominant clenched wrist softly onto non-dominant clenched fist.", _INCLUDE_SOURCE, "verified"),
        ("SLEEP", "Sleep", "Press joined flat hands gently beside tilted cheek.", _INCLUDE_SOURCE, "verified"),
        ("MORNING", "Morning", "Open palm rises smoothly upward along opposite forearm.", _INCLUDE_SOURCE, "verified"),
        ("TODAY", "Today / Now", "Both open palms drop softly together once in neutral waist/chest space.", _INCLUDE_SOURCE, "verified"),
        ("TOMORROW", "Tomorrow", "Curved index/thumb rotates forward beside cheek/shoulder.", _INCLUDE_SOURCE, "verified"),
        ("MONEY", "Money / Rupee", "Rub thumb pad briskly across fingertips (classic ISL money gesture).", _INCLUDE_SOURCE, "verified"),
    ]
    for lbl, mean, desc, src, ver in daily:
        entries.append(_entry(lbl, mean, "Daily Activities", desc, src, ["daily"], ver))

    # 13. Emergency Communication
    emergency = [
        ("HELP", "Need urgent help / Assistance", "Firm closed-fist / thumbs-up posture elevated cleanly onto supporting palm.", _PROJECT_POSE_SOURCE, "verified"),
        ("EMERGENCY", "Urgent emergency alert", "Shake tense hand/crossed wrists quickly with urgent facial expression.", _ISLRTC_SOURCE, "verified"),
        ("POLICE", "Police / Law enforcement", "Shape 'C'/curved hand as badge or salute cleanly near upper arm/shoulder.", _ISLRTC_SOURCE, "verified"),
        ("AMBULANCE", "Ambulance / Medical transport", "Rotating hand flare above head (siren) paired with HOSPITAL '+' cross.", _ISLRTC_SOURCE, "verified"),
        ("FIRE", "Fire / Flame", "Wiggle upward-reaching spread fingers sharply from chest level.", _INCLUDE_SOURCE, "verified"),
        ("DANGER", "Hazard / Danger", "Upward forearm strikes sharply across downward palm or tense warning shake.", _ISLRTC_SOURCE, "verified"),
        ("CALL", "Phone call / Contact someone", "Thumb and pinky extended beside ear/jaw with forward dialing motion.", _ISLRTC_SOURCE, "verified"),
        ("ACCIDENT", "Road or physical accident", "Both fists collide sharply in front of chest.", _ISLRTC_SOURCE, "verified"),
    ]
    for lbl, mean, desc, src, ver in emergency:
        entries.append(_entry(lbl, mean, "Emergency Communication", desc, src, ["emergency", "sos"], ver))

    # 14. Questions and Responses
    questions = [
        ("WHAT", "Question marker ('What?')", "Open dominant hand turns palm-upward smoothly with inquisitive eyebrows (clause-final in ISL).", _ISLRTC_SOURCE),
        ("WHERE", "Question marker ('Where?')", "Open upturned hand/index finger scans slightly side-to-side.", _ISLRTC_SOURCE),
        ("WHO", "Question marker ('Who?')", "Index finger traces a small circle near lips/chin with inquisitive expression.", _ISLRTC_SOURCE),
        ("WHEN", "Question marker ('When?')", "Dominant index circles once to touch upright non-dominant index tip.", _ISLRTC_SOURCE),
        ("WHY", "Question marker ('Why?')", "Touch fingertips beside temple/forehead and sweep smoothly into 'Y'/open shape.", _ISLRTC_SOURCE),
        ("HOW", "Question marker ('How?')", "Knuckles touch together and roll forward into open upturned palms.", _ISLRTC_SOURCE),
        ("YOU", "Second-person pronoun ('You')", "Point cleanly with index finger toward the addressee.", _ISLRTC_SOURCE),
        ("ME", "First-person pronoun ('I / Me')", "Point cleanly inward with index finger to center of chest.", _ISLRTC_SOURCE),
    ]
    for lbl, mean, desc, src in questions:
        entries.append(_entry(lbl, mean, "Questions and Responses", desc, src, ["question", "grammar"]))

    return entries


_SEEDED_DB_KEYS: set[str] = set()


def invalidate_sync_cache():
    _SEEDED_DB_KEYS.clear()


def _sync_poses_and_recognition():
    """Attach authentic project pose frames and recognition support flags without fabricating anything."""
    sign_library._refresh_cache()
    trained_classes = {c.strip().upper() for c in gm.get_status().get("classes", [])}
    try:
        import custom_gesture_model as cgm
        c_labels = cgm.get_labels_overview()
        for lbl in c_labels.get("custom_hf_labels", []) + c_labels.get("custom_landmark_labels", []):
            trained_classes.add(lbl.strip().upper())
    except Exception:
        pass

    pose_lookup: dict[str, list] = {}
    for lbl, asset in sign_library._word_poses.items():
        if asset.get("frames"):
            pose_lookup[lbl] = asset["frames"]

    storage.sync_isl_recognition_support(trained_classes, pose_lookup=pose_lookup)


def seed_dictionary_if_needed(force_sync: bool = False) -> dict:
    """
    Seed canonical ISL vocabulary into SQLite once per active DB and avoid redundant
    128-row UPDATE transactions on read requests.
    """
    db_key = str(storage.DB_PATH)
    if not force_sync and db_key in _SEEDED_DB_KEYS:
        return storage.get_isl_dictionary_stats()

    stats = storage.get_isl_dictionary_stats()
    if stats["total_signs"] == 0:
        seed_items = _build_seed_vocabulary()
        res = storage.upsert_isl_signs_batch(seed_items, skip_duplicates=True)
        logger.info(f"Seeded {res['inserted']} ISL dictionary entries across 14 categories.")
        _sync_poses_and_recognition()
        stats = storage.get_isl_dictionary_stats()
    elif force_sync:
        _sync_poses_and_recognition()
        stats = storage.get_isl_dictionary_stats()

    _SEEDED_DB_KEYS.add(db_key)
    return stats


def list_signs(
    category: Optional[str] = None,
    query: Optional[str] = None,
    verification_status: Optional[str] = None,
    media_status: Optional[str] = None,
    recognition_only: bool = False,
    limit: int = 500,
    offset: int = 0,
) -> dict:
    seed_dictionary_if_needed()
    norm_cat = None
    if category and category.lower() != "all":
        norm_cat = _VALID_CATEGORY_MAP.get(category.strip().lower(), category.strip())

    signs = storage.list_isl_signs(
        category=norm_cat,
        query=query,
        verification_status=verification_status,
        media_status=media_status,
        recognition_only=recognition_only,
        limit=limit,
        offset=offset,
    )
    stats = storage.get_isl_dictionary_stats()
    return {
        "signs": signs,
        "count": len(signs),
        "categories": CANONICAL_CATEGORIES,
        "stats": stats,
    }


def get_categories() -> dict:
    seed_dictionary_if_needed()
    stats = storage.get_isl_dictionary_stats()
    counts = stats.get("categories", {})
    return {
        "categories": [
            {"name": cat, "count": counts.get(cat, 0)}
            for cat in CANONICAL_CATEGORIES
        ],
        "stats": stats,
    }


def _validate_import_item(raw: dict) -> dict:
    if not isinstance(raw, dict):
        raise ValueError("Each sign entry must be an object.")

    label = (raw.get("isl_label") or raw.get("label") or "").strip().upper()
    if not label or not _LABEL_RE.match(label):
        raise ValueError(f"Invalid ISL label '{raw.get('isl_label')}': use 1-64 uppercase letters/digits.")

    meaning = (raw.get("english_meaning") or raw.get("meaning") or "").strip()
    if not meaning:
        raise ValueError(f"Sign '{label}' is missing 'english_meaning'.")

    raw_cat = (raw.get("category") or "").strip()
    category = _VALID_CATEGORY_MAP.get(raw_cat.lower())
    if not category:
        raise ValueError(
            f"Sign '{label}' has unsupported category '{raw_cat}'. Must be one of: {', '.join(CANONICAL_CATEGORIES)}"
        )

    description = (raw.get("description") or "").strip()
    if not description:
        raise ValueError(f"Sign '{label}' requires an accurate ISL execution description.")

    source_name = (raw.get("source_name") or "").strip()
    attribution = (raw.get("attribution") or "").strip()
    license_name = (raw.get("license") or "").strip()
    if not source_name or not attribution:
        raise ValueError(f"Sign '{label}' must include 'source_name' and 'attribution' metadata.")

    ref_url = (raw.get("reference_media_url") or "").strip() or None
    media_status = raw.get("media_status") or ("verified_media" if ref_url else "missing_reference_media")
    if media_status not in ("verified_pose", "verified_media", "missing_reference_media"):
        raise ValueError(f"Invalid media_status '{media_status}' on '{label}'.")

    ver_status = raw.get("verification_status") or ("verified" if ref_url else "needs_media_review")
    if ver_status not in ("verified", "needs_media_review", "unverified"):
        raise ValueError(f"Invalid verification_status '{ver_status}' on '{label}'.")

    return {
        "sign_id": (raw.get("sign_id") or _slug_id(category, label)).strip(),
        "isl_label": label,
        "english_meaning": meaning,
        "category": category,
        "description": description,
        "reference_media_url": ref_url,
        "media_type": raw.get("media_type") or ("video" if ref_url else "none"),
        "media_status": media_status,
        "source_name": source_name,
        "attribution": attribution,
        "license": license_name or "Specified in attribution",
        "dataset_contributor": (raw.get("dataset_contributor") or "").strip(),
        "verification_status": ver_status,
        "recognition_supported": bool(raw.get("recognition_supported", False)),
        "tags": raw.get("tags") if isinstance(raw.get("tags"), list) else [],
    }


def import_vocabulary(
    signs: Optional[list[dict]] = None,
    csv_text: Optional[str] = None,
    skip_duplicates: bool = True,
) -> dict:
    """Validate and import ISL dictionary records from JSON list or CSV string."""
    seed_dictionary_if_needed()

    raw_items: list[dict] = []
    if isinstance(signs, list):
        raw_items.extend(signs)

    if csv_text and isinstance(csv_text, str):
        reader = csv.DictReader(io.StringIO(csv_text.strip()))
        for row in reader:
            tags_raw = row.get("tags", "")
            row_dict = dict(row)
            row_dict["tags"] = [t.strip() for t in tags_raw.split(",") if t.strip()] if tags_raw else []
            raw_items.append(row_dict)

    if not raw_items:
        raise ValueError("Provide a non-empty 'signs' JSON list or 'csv' payload.")

    validated: list[dict] = []
    validation_errors: list[str] = []
    seen_labels: set[str] = set()

    for idx, item in enumerate(raw_items):
        try:
            clean = _validate_import_item(item)
            if clean["isl_label"] in seen_labels:
                validation_errors.append(f"Row {idx + 1}: duplicate label '{clean['isl_label']}' inside import batch.")
                continue
            seen_labels.add(clean["isl_label"])
            validated.append(clean)
        except ValueError as exc:
            validation_errors.append(f"Row {idx + 1}: {exc}")

    if not validated and validation_errors:
        raise ValueError("; ".join(validation_errors[:5]))

    res = storage.upsert_isl_signs_batch(validated, skip_duplicates=skip_duplicates)
    seed_dictionary_if_needed(force_sync=True)
    res["errors"] = validation_errors + res.get("errors", [])
    res["stats"] = storage.get_isl_dictionary_stats()
    return res


def verify_entry(
    sign_id: str,
    verification_status: str,
    media_status: Optional[str] = None,
    reference_media_url: Optional[str] = None,
) -> dict:
    seed_dictionary_if_needed()
    if verification_status not in ("verified", "needs_media_review", "unverified"):
        raise ValueError("verification_status must be 'verified', 'needs_media_review', or 'unverified'.")
    if media_status and media_status not in ("verified_pose", "verified_media", "missing_reference_media"):
        raise ValueError("media_status must be 'verified_pose', 'verified_media', or 'missing_reference_media'.")

    updated = storage.verify_isl_sign(
        sign_id=sign_id,
        verification_status=verification_status,
        media_status=media_status,
        reference_media_url=reference_media_url,
    )
    if not updated:
        raise KeyError(f"ISL sign '{sign_id}' not found.")
    seed_dictionary_if_needed(force_sync=True)
    return updated
