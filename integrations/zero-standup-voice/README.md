# Zero Company standup voice worker

Runs the live standup: one LiveKit room with you (the CEO) and every AI
employee joining as its own participant, with its own name and voice.

```
 You (browser) ──► LiveKit room ◄── Chief of Staff (host: listens, moderates, creates tasks)
                         ▲   ▲
                         │   └── Sales Lead seat   (speaks only when given the floor)
                         └────── Researcher seat   (…one seat per AI employee)
                                     │
            zero.company-ops plugin ─┘  briefings, live tasks, minutes, revenue (Paperclip)
```

- **Fast voice, heavy worker.** Seats answer from a briefing the plugin prepared
  from the Paperclip board, using a small fast model. Real work (research,
  building, slides) happens as Paperclip tasks, never inside the call.
- **Turn-taking.** Only the host gives the floor; one seat speaks at a time; the
  moment you speak, every seat stops.
- **"Check and let me know."** The host turns it into a Paperclip task for the
  right employee. A watcher polls every 30 s and the owner announces the result
  in the same call when it is done; otherwise it is reported at the next standup.
- **Minutes.** At the end the host saves a summary and decisions; decisions
  become tasks and everything is posted to Slack.

## Run it (zero cost, all local)

1. LiveKit server: `livekit-server --dev` (keys `devkey` / `secret`).
2. Speech, both OpenAI-compatible:
   - Whisper: `docker run -p 8000:8000 ghcr.io/speaches-ai/speaches:latest-cpu`
   - Kokoro: `docker run -p 8880:8880 ghcr.io/remsky/kokoro-fastapi-cpu:latest`
3. Brain: Ollama (`LLM_PROVIDER=ollama`) for zero cost, or Claude Haiku for
   better answers at fractions of a cent per meeting.
4. Worker:

   ```sh
   cd integrations/zero-standup-voice
   python -m venv .venv && . .venv/bin/activate
   pip install -r requirements.txt
   cp .env.example .env   # fill in Paperclip and LiveKit values
   python standup_agent.py download-files   # VAD model
   python standup_agent.py dev
   ```

5. When a standup starts, open the join link from the Paperclip dashboard
   widget or Slack. The worker joins the room automatically.

GPU strongly recommended for local Whisper/Kokoro; on a CPU-only laptop use
cloud speech (`STT_PROVIDER=openai`, `TTS_PROVIDER=openai` or `elevenlabs`).

## Tests

```sh
pip install pytest && python -m pytest -q tests
```
