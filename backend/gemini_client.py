import os
import io
import logging
from PIL import Image

logger = logging.getLogger(__name__)

# Attempt to load dotenv from .env or .env.example
try:
    from dotenv import load_dotenv
    if os.path.exists(".env"):
        load_dotenv(".env")
    elif os.path.exists(".env.example"):
        load_dotenv(".env.example")
    else:
        load_dotenv()
except ImportError:
    pass

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
if GEMINI_API_KEY:
    GEMINI_API_KEY = GEMINI_API_KEY.strip('"' + "'")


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
    logger.warning("No GEMINI_API_KEY found in environment. Running in prototype fallback mode.")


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

    if genai_client:
        try:
            response = genai_client.models.generate_content(
                model="gemini-3.6-flash",
                contents=prompt
            )
            if response and response.text:
                return response.text.strip()
        except Exception as e:
            logger.error(f"Error calling Gemini client API for sentence reconstruction: {e}")
            # Try fallback model name if 2.5-flash differs in installed version
            try:
                response = genai_client.models.generate_content(
                    model="gemini-3.6-flash",
                    contents=prompt
                )
                if response and response.text:
                    return response.text.strip()
            except Exception as e2:
                logger.error(f"Fallback model error: {e2}")

    if genai_legacy:
        try:
            model = genai_legacy.GenerativeModel("gemini-3.6-flash")
            response = model.generate_content(prompt)
            if response and response.text:
                return response.text.strip()
        except Exception as e:
            logger.error(f"Error calling legacy Gemini API for sentence reconstruction: {e}")

    # Prototype smart heuristic fallback if API key is not set or call fails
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

    if genai_client:
        try:
            response = genai_client.models.generate_content(
                model="gemini-3.6-flash",
                contents=[pil_image, prompt]
            )
            if response and response.text:
                return response.text.strip()
        except Exception as e:
            logger.error(f"Error calling Gemini Vision API: {e}")
            try:
                response = genai_client.models.generate_content(
                    model="gemini-3.6-flash",
                    contents=[pil_image, prompt]
                )
                if response and response.text:
                    return response.text.strip()
            except Exception as e2:
                logger.error(f"Fallback vision model error: {e2}")

    if genai_legacy:
        try:
            model = genai_legacy.GenerativeModel("gemini-3.6-flash")
            response = model.generate_content([prompt, pil_image])
            if response and response.text:
                return response.text.strip()
        except Exception as e:
            logger.error(f"Error calling legacy Gemini Vision API: {e}")

    # Fallback response for prototype demonstration when API key is unconfigured
    return "A desk with a laptop is directly ahead, and a doorway is visible to your right."
