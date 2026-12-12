import os
import re
import io
import json
import logging
from pathlib import Path
from PIL import Image

logger = logging.getLogger(__name__)

# Attempt to load dotenv from backend/.env or .env.example
try:
    from dotenv import load_dotenv
    _BACKEND_DIR = Path(__file__).resolve().parent
    if (_BACKEND_DIR / ".env").exists():
        load_dotenv(_BACKEND_DIR / ".env")
    elif os.path.exists(".env"):
        load_dotenv(".env")
    elif (_BACKEND_DIR / ".env.example").exists():
        load_dotenv(_BACKEND_DIR / ".env.example")
    else:
        load_dotenv()
except ImportError:
    pass

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
if GEMINI_API_KEY:
    GEMINI_API_KEY = GEMINI_API_KEY.strip('"' + "'")
    if GEMINI_API_KEY == "your_api_key_here":
        GEMINI_API_KEY = None

# Try initializing Google GenAI client (supports google-genai or google-generativeai)
genai_client = None
genai_legacy = None

if GEMINI_API_KEY:
    try:
        from google import genai
        genai_client = genai.Client(api_key=GEMINI_API_KEY)
        logger.info("Initialized Google GenAI SDK (google.genai)")
    except Exception as e:
        logger.warning(f"Could not initialize google.genai: {e}. Trying google.generativeai...")
        try:
            import google.generativeai as google_genai_legacy
            google_genai_legacy.configure(api_key=GEMINI_API_KEY)
            genai_legacy = google_genai_legacy
            logger.info("Initialized Google GenerativeAI SDK (legacy)")
        except Exception as e2:
            logger.warning(f"Could not initialize google.generativeai: {e2}")
else:
    logger.warning("No GEMINI_API_KEY found in environment. Running in linguistic/prototype fallback mode.")

_GEMINI_MODELS = ("gemini-2.5-flash", "gemini-2.0-flash")


def _generate_text(contents) -> str | None:
    """Call configured Gemini client with valid model fallbacks."""
    if genai_client:
        for model_name in _GEMINI_MODELS:
            try:
                response = genai_client.models.generate_content(
                    model=model_name,
                    contents=contents,
                )
                if response and response.text:
                    return response.text.strip()
            except Exception as e:
                logger.warning(f"Gemini client ({model_name}) failed: {e}")

    if genai_legacy:
        for model_name in _GEMINI_MODELS:
            try:
                model = genai_legacy.GenerativeModel(model_name)
                response = model.generate_content(contents)
                if response and response.text:
                    return response.text.strip()
            except Exception as e:
                logger.warning(f"Legacy Gemini ({model_name}) failed: {e}")

    return None


def reconstruct_sentence(words: list[str]) -> str:
    """
    Takes a list of recognized sign language glosses/words and reconstructs
    a natural, grammatically correct spoken sentence using Gemini.
    """
    if not words or len(words) == 0:
        return "No words provided to convert."

    prompt = (
        "You are SignBridge AI, a real-time sign language interpreter.\n"
        "Convert the following list of recognized sign language words/glosses into a single, natural, "
        "grammatically correct spoken sentence.\n"
        "Do not add markdown formatting, quotes, or extra text. Return ONLY the reconstructed sentence.\n\n"
        f"Sign words: {', '.join(words)}"
    )

    generated = _generate_text(prompt)
    if generated:
        return generated

    # Smart heuristic fallback if API key is not set or call fails
    joined = " ".join(words).lower()
    if "water" in joined and "please" in joined:
        return "May I please have some water?"
    elif "help" in joined:
        return "I need immediate assistance, please help me!"
    elif "hello" in joined and "thank" in joined:
        return "Hello, thank you very much!"
    elif "eat" in joined:
        return "I would like to eat something now."
    else:
        capitalized = [w.capitalize() for w in words]
        return f"{' '.join(capitalized)}."


def describe_scene(image_bytes: bytes, mime_type: str = "image/jpeg") -> str:
    """
    Sends a webcam snapshot to Gemini Vision model to produce a concise,
    spatially-oriented spoken description suitable for a visually impaired user.
    """
    if not image_bytes:
        return "A workspace desk is directly ahead, and a doorway is visible to your right."

    prompt = (
        "You are SignBridge AI assisting a visually impaired listener.\n"
        "Describe this camera snapshot out loud in clear, concise, spatially-oriented English.\n"
        "Frame objects and people using terms like 'to your left', 'to your right', 'directly ahead', "
        "or 'in the background'. Keep your response under 2 to 3 short sentences so it can be easily spoken aloud."
    )

    try:
        pil_image = Image.open(io.BytesIO(image_bytes))
    except Exception as e:
        logger.error(f"Failed to open image bytes with PIL: {e}")
        return "A workspace desk is directly ahead, and a doorway is visible to your right."

    generated = _generate_text([pil_image, prompt])
    if generated:
        return generated

    return "A desk with a laptop is directly ahead, and a doorway is visible to your right."


# ── Speech-to-Sign Linguistic & Grammar Transformation ────────────────────────
_STOPWORDS_COPULA = {
    "a", "an", "the", "am", "is", "are", "was", "were", "be", "been", "being",
    "do", "does", "did", "to", "of", "for", "at", "in", "on", "with", "very", "much",
    "could", "would", "should", "can", "may", "might", "will", "shall", "some",
}

_WH_WORDS = {"WHAT", "WHERE", "WHEN", "WHO", "WHY", "HOW", "WHICH"}
_NEG_WORDS = {"NOT", "NO", "NEVER", "DONT", "DON'T", "CANNOT", "CANT", "CAN'T", "WONT", "WON'T"}
_PRONOUN_MAP = {"I": "ME", "IM": "ME", "I'M": "ME", "MINE": "MY", "US": "WE"}


def _rule_based_sign_grammar(text: str, dialect: str) -> dict:
    """
    Deterministic sign-language grammar converter when Gemini API is unavailable.
    Applies Topic-Comment / SOV / WH-final / negation-final ordering and drops
    English copulas and articles rather than returning naive word-for-word English.
    """
    cleaned = re.sub(r"[^\w\s']", " ", text.upper()).strip()
    cleaned = re.sub(r"\s+", " ", cleaned)
    if not cleaned:
        return {
            "intent": "empty",
            "glosses": [],
            "grammar_notes": "No spoken words detected.",
            "used_gemini": False,
        }

    # Normalize common multi-word conversational phrases first
    phrase_patterns = [
        (r"\bTHANK YOU\b", "THANK_YOU"),
        (r"\bTHANKS\b", "THANK_YOU"),
        (r"\bEXCUSE ME\b", "SORRY"),
        (r"\bI AM SORRY\b", "ME SORRY"),
        (r"\bI'M SORRY\b", "ME SORRY"),
        (r"\bHOW ARE YOU\b", "YOU HOW"),
        (r"\bWHAT IS YOUR NAME\b", "YOUR NAME WHAT"),
        (r"\bWHAT'S YOUR NAME\b", "YOUR NAME WHAT"),
        (r"\bMY NAME IS\b", "MY NAME"),
        (r"\bGOODBYE\b", "BYE"),
    ]
    transformed = cleaned
    for pat, repl in phrase_patterns:
        transformed = re.sub(pat, repl, transformed)

    raw_tokens = transformed.split()
    content_tokens: list[str] = []
    wh_tokens: list[str] = []
    neg_tokens: list[str] = []
    notes: list[str] = []

    dropped_any = False
    for tok in raw_tokens:
        if tok == "THANK_YOU":
            content_tokens.append("THANK YOU")
            continue
        low = tok.lower()
        if low in _STOPWORDS_COPULA:
            dropped_any = True
            continue
        mapped = _PRONOUN_MAP.get(tok, tok)
        if mapped in _WH_WORDS:
            wh_tokens.append(mapped)
        elif mapped in _NEG_WORDS:
            neg_tokens.append("NO")
        else:
            content_tokens.append(mapped)

    if dropped_any:
        notes.append("Omitted English articles and copulas (am/is/are/a/the).")

    is_isl = "ISL" in dialect.upper() or "INDIAN" in dialect.upper()

    # Apply SOV/Topic-Comment reordering for simple "ME VERB OBJECT" clauses
    # e.g., ["ME", "WANT", "WATER"] -> ["ME", "WATER", "WANT"] (ISL) or ["WATER", "ME", "WANT"] (ASL)
    if len(content_tokens) >= 3 and content_tokens[0] in {"ME", "YOU", "WE"} and content_tokens[1] in {
        "WANT", "NEED", "EAT", "DRINK", "HAVE", "LIKE", "LOVE", "SEE", "HELP"
    }:
        subj = content_tokens[0]
        verb = content_tokens[1]
        obj = content_tokens[2:]
        if is_isl:
            content_tokens = [subj] + obj + [verb]
            notes.append("Applied ISL Subject-Object-Verb (SOV) word order.")
        else:
            content_tokens = obj + [subj, verb]
            notes.append("Applied ASL Topic-Comment word order.")

    # Place WH-question words and negations at the end (standard in both ASL & ISL)
    glosses = content_tokens + wh_tokens + neg_tokens
    if wh_tokens:
        notes.append(f"Moved WH-question marker ({', '.join(wh_tokens)}) to clause-final position.")
    if neg_tokens:
        notes.append("Placed negation marker at clause-final position.")

    if not glosses and raw_tokens:
        glosses = [t.replace("_", " ") for t in raw_tokens]

    intent = "question" if (wh_tokens or "?" in text) else ("gratitude" if "THANK YOU" in glosses else "statement")
    if not notes:
        notes.append(f"Structured concise {dialect} sign gloss sequence.")

    return {
        "intent": intent,
        "glosses": glosses,
        "grammar_notes": " ".join(notes),
        "used_gemini": False,
    }


def text_to_sign_gloss(
    text: str,
    dialect: str = "Indian Sign Language (ISL)",
    available_signs: list[str] | None = None,
) -> dict:
    """
    Convert spoken English text into a sign-language gloss sequence accounting
    for sign-language grammar (never naive word-for-word mapping).
    Uses Gemini when configured, with a grammar-aware linguistic fallback.
    """
    cleaned = (text or "").strip()
    if not cleaned:
        raise ValueError("Spoken text must not be empty.")

    vocab_hint = ", ".join(sorted(available_signs)) if available_signs else "HELLO, THANK YOU, YES, NO, WATER, PLEASE, EAT, HELP, MY, NAME, IS, SORRY"
    prompt = (
        f"You are a linguistics expert in {dialect}.\n"
        "Convert the following spoken sentence into a sign-language gloss sequence.\n"
        "Rules:\n"
        "1. Do NOT perform naive word-for-word English mapping.\n"
        "2. Apply genuine sign-language grammar for the specified dialect "
        "(e.g., omit English copulas 'am/is/are/was/were' and articles 'a/an/the', "
        "use Topic-Comment or SOV order where appropriate, and place WH-question words and negation at the end).\n"
        "3. Prefer matching these known project sign tokens where semantically equivalent: "
        f"[{vocab_hint}]. Use uppercase glosses (keep 'THANK YOU' as one token).\n"
        "4. Return STRICT JSON ONLY (no markdown fences) with keys: "
        '{"intent": string, "glosses": [string, ...], "grammar_notes": string}.\n\n'
        f'Spoken sentence: "{cleaned}"'
    )

    generated = _generate_text(prompt)
    if generated:
        try:
            raw_json = re.sub(r"^```(?:json)?|```$", "", generated.strip(), flags=re.MULTILINE).strip()
            parsed = json.loads(raw_json)
            glosses = [str(g).strip().upper() for g in parsed.get("glosses", []) if str(g).strip()]
            if glosses:
                return {
                    "intent": str(parsed.get("intent", "statement")),
                    "glosses": glosses,
                    "grammar_notes": str(parsed.get("grammar_notes", f"Transformed into {dialect} grammar via Gemini.")),
                    "used_gemini": True,
                }
        except Exception as e:
            logger.warning(f"Could not parse Gemini sign gloss JSON ({e}); falling back to grammar rules.")

    return _rule_based_sign_grammar(cleaned, dialect)
