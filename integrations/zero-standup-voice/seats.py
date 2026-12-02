"""An AI employee's "seat" in the meeting: a separate LiveKit participant with
its own name and voice, so the CEO sees and hears each employee as a person.

Seats never listen or decide on their own. The host (Chief of Staff) gives one
seat the floor at a time; that is the turn-taking rule.
"""

from __future__ import annotations

import asyncio
import logging
from dataclasses import dataclass, field
from typing import Any

from livekit import api, rtc
from livekit.agents import llm, tts

logger = logging.getLogger("zero-standup.seats")

SEAT_SYSTEM_PROMPT = """You are {name}, {title}, an AI employee speaking in a live standup with the CEO.
Rules:
- Speak in one to three short sentences. No lists, no markdown, no numbers you were not given.
- Use only the briefing below and the meeting so far. If you do not know, say you will check and report back.
- Never claim work is done unless the briefing says so.

Your briefing:
{brief}
"""


@dataclass
class Floor:
    """One speaker at a time. The CEO always wins: `ceo_speaking` stops seats."""

    lock: asyncio.Lock = field(default_factory=asyncio.Lock)
    ceo_speaking: asyncio.Event = field(default_factory=asyncio.Event)
    current: "Seat | None" = None

    def interrupt(self) -> None:
        if self.current is not None:
            self.current.stop()


class Seat:
    def __init__(
        self,
        *,
        participant: dict[str, Any],
        voice: str,
        tts_engine: tts.TTS,
        fast_llm: llm.LLM,
        floor: Floor,
    ) -> None:
        self.agent_id: str = participant["agentId"]
        self.name: str = participant["name"]
        self.title: str = participant.get("title") or participant.get("role") or "team member"
        self.brief: str = participant.get("spoken") or "No updates since the last standup."
        self.voice = voice
        self._tts = tts_engine
        self._llm = fast_llm
        self._floor = floor
        self._room = rtc.Room()
        self._source = rtc.AudioSource(tts_engine.sample_rate, tts_engine.num_channels)
        self._stop = asyncio.Event()
        self.transcript: list[str] = []

    @property
    def identity(self) -> str:
        return f"agent-{self.agent_id}"

    async def join(self, livekit_url: str, api_key: str, api_secret: str, room_name: str) -> None:
        token = (
            api.AccessToken(api_key, api_secret)
            .with_identity(self.identity)
            .with_name(self.name)
            .with_metadata(f'{{"kind":"ai-employee","agentId":"{self.agent_id}","voice":"{self.voice}"}}')
            .with_grants(api.VideoGrants(room_join=True, room=room_name, can_subscribe=False))
            .to_jwt()
        )
        await self._room.connect(livekit_url, token, rtc.RoomOptions(auto_subscribe=False))
        track = rtc.LocalAudioTrack.create_audio_track(f"{self.identity}-voice", self._source)
        options = rtc.TrackPublishOptions()
        options.source = rtc.TrackSource.SOURCE_MICROPHONE
        await self._room.local_participant.publish_track(track, options)
        logger.info("seat joined", extra={"seat": self.name})

    async def leave(self) -> None:
        self.stop()
        await self._room.disconnect()

    def stop(self) -> None:
        self._stop.set()
        self._source.clear_queue()

    async def speak(self, text: str) -> bool:
        """Say `text` with this seat's voice. Returns False if the CEO cut in."""
        text = text.strip()
        if not text:
            return True
        async with self._floor.lock:
            if self._floor.ceo_speaking.is_set():
                return False
            self._floor.current = self
            self._stop.clear()
            try:
                async for audio in self._tts.synthesize(text):
                    if self._stop.is_set():
                        return False
                    await self._source.capture_frame(audio.frame)
                await self._source.wait_for_playout()
                self.transcript.append(text)
                return not self._stop.is_set()
            finally:
                self._floor.current = None

    async def answer(self, question: str, meeting_notes: str = "") -> str:
        """Fast reply from the briefing (no tools, no lookups: keeps latency low)."""
        ctx = llm.ChatContext.empty()
        ctx.add_message(role="system", content=SEAT_SYSTEM_PROMPT.format(name=self.name, title=self.title, brief=self.brief))
        if meeting_notes:
            ctx.add_message(role="system", content=f"Meeting so far: {meeting_notes[-2000:]}")
        ctx.add_message(role="user", content=question)
        parts: list[str] = []
        async with self._llm.chat(chat_ctx=ctx) as stream:
            async for chunk in stream:
                if chunk.delta and chunk.delta.content:
                    parts.append(chunk.delta.content)
        return "".join(parts).strip() or "I'll check and report back."
