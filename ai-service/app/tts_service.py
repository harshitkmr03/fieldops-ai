from collections import OrderedDict
import hashlib
import io
import edge_tts
from gtts import gTTS

_MAX_CACHE_ENTRIES = 128
_AUDIO_CACHE: OrderedDict[str, bytes] = OrderedDict()

VOICE_BY_LANG = {
    "en": "en-IN-NeerjaNeural",
    "hi": "hi-IN-SwaraNeural",
}


def normalize_language(raw: str | None) -> str:
    val = (raw or "en").strip().lower()
    if val in {"hi", "hinglish", "hindi"}:
        return "hi"
    return "en"


def _cache_key(lang: str, text: str) -> str:
    digest = hashlib.sha256(f"{lang}:{text}".encode("utf-8")).hexdigest()[:24]
    return f"{lang}:{digest}"


async def synthesize_speech_mp3(text: str, language: str | None = "en") -> bytes:
    """
    Synthesizes natural Indian English or Hindi/Hinglish MP3 audio using Edge neural voices
    (with gTTS fallback), cached in memory for fast replay without storing audio files on disk.
    """
    lang = normalize_language(language)
    cleaned = " ".join(text.strip().split())[:800]
    if not cleaned:
        raise ValueError("Text must not be empty")

    key = _cache_key(lang, cleaned)
    if key in _AUDIO_CACHE:
        _AUDIO_CACHE.move_to_end(key)
        return _AUDIO_CACHE[key]

    audio_bytes: bytes | None = None

    # 1. Try Microsoft Edge neural Indian voices (en-IN-NeerjaNeural / hi-IN-SwaraNeural)
    try:
        voice = VOICE_BY_LANG.get(lang, VOICE_BY_LANG["en"])
        communicate = edge_tts.Communicate(cleaned, voice=voice, rate="-4%")
        buf = io.BytesIO()
        async for chunk in communicate.stream():
            if chunk.get("type") == "audio" and chunk.get("data"):
                buf.write(chunk["data"])
        data = buf.getvalue()
        if len(data) > 100:
            audio_bytes = data
    except Exception:
        audio_bytes = None

    # 2. Fallback to gTTS if Edge neural TTS is unavailable
    if audio_bytes is None:
        buf = io.BytesIO()
        tts = gTTS(text=cleaned, lang="hi" if lang == "hi" else "en", tld="co.in")
        tts.write_to_fp(buf)
        data = buf.getvalue()
        if len(data) > 100:
            audio_bytes = data

    if not audio_bytes:
        raise RuntimeError("Speech synthesis produced empty audio")

    _AUDIO_CACHE[key] = audio_bytes
    if len(_AUDIO_CACHE) > _MAX_CACHE_ENTRIES:
        _AUDIO_CACHE.popitem(last=False)

    return audio_bytes
