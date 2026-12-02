"""Speech and LLM providers, chosen by environment variables.

Zero-cost default: local Whisper (any OpenAI-compatible STT server such as
faster-whisper-server/speaches) and local Kokoro (Kokoro-FastAPI, OpenAI
compatible). Paid options: OpenAI, ElevenLabs, Anthropic Claude Haiku.
"""

from __future__ import annotations

import os

from livekit.agents import llm, stt, tts
from livekit.plugins import anthropic, openai

# A spread of Kokoro voices so every AI employee sounds different.
KOKORO_VOICES = ["af_heart", "am_michael", "bf_emma", "am_adam", "af_bella", "bm_george", "af_nicole", "bm_lewis"]
OPENAI_VOICES = ["ash", "coral", "sage", "ballad", "verse", "alloy", "echo", "shimmer"]


def make_llm() -> llm.LLM:
    provider = os.getenv("LLM_PROVIDER", "anthropic").lower()
    if provider == "anthropic":
        return anthropic.LLM(model=os.getenv("LLM_MODEL", "claude-haiku-5-5"), max_tokens=300, temperature=0.4)
    if provider == "ollama":
        # Ollama exposes an OpenAI-compatible endpoint.
        return openai.LLM(
            model=os.getenv("LLM_MODEL", "llama3.1:8b"),
            base_url=os.getenv("LLM_BASE_URL", "http://localhost:11434/v1"),
            api_key="ollama",
        )
    return openai.LLM(model=os.getenv("LLM_MODEL", "gpt-4.1-mini"), base_url=os.getenv("LLM_BASE_URL") or None)


def make_stt() -> stt.STT:
    provider = os.getenv("STT_PROVIDER", "whisper-local").lower()
    if provider == "whisper-local":
        return openai.STT(
            model=os.getenv("STT_MODEL", "Systran/faster-whisper-small"),
            base_url=os.getenv("STT_BASE_URL", "http://localhost:8000/v1"),
            api_key=os.getenv("STT_API_KEY", "local"),
            language=os.getenv("STT_LANGUAGE", "en"),
        )
    return openai.STT(model=os.getenv("STT_MODEL", "gpt-4o-mini-transcribe"), language=os.getenv("STT_LANGUAGE", "en"))


def voice_for(index: int, override: str | None = None) -> str:
    provider = os.getenv("TTS_PROVIDER", "kokoro").lower()
    if override:
        return override
    voices = OPENAI_VOICES if provider == "openai" else KOKORO_VOICES
    return voices[index % len(voices)]


def make_tts(voice: str) -> tts.TTS:
    provider = os.getenv("TTS_PROVIDER", "kokoro").lower()
    if provider == "kokoro":
        return openai.TTS(
            model=os.getenv("TTS_MODEL", "kokoro"),
            voice=voice,
            base_url=os.getenv("TTS_BASE_URL", "http://localhost:8880/v1"),
            api_key=os.getenv("TTS_API_KEY", "local"),
        )
    if provider == "elevenlabs":
        from livekit.plugins import elevenlabs

        return elevenlabs.TTS(voice_id=voice, model=os.getenv("TTS_MODEL", "eleven_flash_v2_5"))
    return openai.TTS(model=os.getenv("TTS_MODEL", "gpt-4o-mini-tts"), voice=voice)


def voice_overrides() -> dict[str, str]:
    """VOICE_MAP="Chief of Staff=am_michael;Sales Lead=af_bella" pins voices by agent name."""
    raw = os.getenv("VOICE_MAP", "")
    pairs = [item.split("=", 1) for item in raw.split(";") if "=" in item]
    return {name.strip().lower(): voice.strip() for name, voice in pairs}
