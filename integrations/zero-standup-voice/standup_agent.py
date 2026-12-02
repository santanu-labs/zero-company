"""Zero Company live standup: one LiveKit room, the CEO, and every AI employee
as its own participant with its own voice.

- The Chief of Staff is the host: it listens to the CEO (and only the CEO),
  calls on each employee in turn, and turns decisions into Paperclip tasks.
- Each employee is a "seat" (seats.py) that speaks only when given the floor,
  from a briefing prepared by the zero.company-ops plugin. The heavy agent
  work happens in Paperclip between meetings; the call stays fast.
- "Check and let me know" becomes a Paperclip task. A background watcher
  reports results during the same call when they arrive.

Run:  python standup_agent.py dev     (see README.md)
"""

from __future__ import annotations

import asyncio
import logging
import os
from typing import Any

from dotenv import load_dotenv
from livekit.agents import Agent, AgentServer, AgentSession, JobContext, RunContext, cli, function_tool
from livekit.agents.voice.room_io import RoomOptions
from livekit.plugins import silero

from paperclip_client import PaperclipClient, PaperclipConfig
from providers import make_llm, make_stt, make_tts, voice_for, voice_overrides
from seats import Floor, Seat

load_dotenv()
logger = logging.getLogger("zero-standup")

CEO_IDENTITY = os.getenv("CEO_IDENTITY", "ceo")
TASK_POLL_SECONDS = float(os.getenv("TASK_POLL_SECONDS", "30"))

HOST_INSTRUCTIONS = """You are {name}, Chief of Staff and host of the {slot} standup for the CEO ({ceo}).
Your team in the room: {team}.

How to run the meeting:
1. Greet the CEO in one sentence. If there are items that need the CEO, mention how many.
2. Call on each team member in order with the call_on tool. Never speak their update yourself.
3. After each update, give the CEO a chance to respond. Keep your own turns to one or two sentences.
4. When the CEO asks someone a question, use ask_member. When the CEO asks to "check", "find out",
   "prepare", "present" or "let me know", use create_task and tell the CEO who owns it.
5. Record each decision with record_decision.
6. Use check_tasks when the CEO asks about requests, or near the end of the meeting.
7. When the CEO is done, or after everyone has spoken and there are no questions, call end_standup with a
   two-sentence summary, then say goodbye.

Rules: the CEO always has priority; stop and listen when they speak. Never invent numbers or results.
Items that need the CEO:
{needs_ceo}
"""


class StandupState:
    def __init__(self, standup: dict[str, Any], seats: dict[str, Seat], client: PaperclipClient, host_name: str) -> None:
        self.standup = standup
        self.seats = seats
        self.client = client
        self.host_name = host_name
        self.decisions: list[dict[str, Any]] = []
        self.requests: dict[str, dict[str, Any]] = {}
        self.reported: set[str] = set()
        self.notes: list[str] = []
        self.ended = False

    def find_seat(self, name: str) -> Seat | None:
        wanted = name.strip().lower()
        for seat in self.seats.values():
            if seat.name.lower() == wanted or wanted in seat.name.lower() or wanted in seat.title.lower():
                return seat
        return None

    def roster(self) -> str:
        return ", ".join(f"{seat.name} ({seat.title})" for seat in self.seats.values()) or "nobody yet"


class HostAgent(Agent):
    def __init__(self, state: StandupState, instructions: str) -> None:
        super().__init__(instructions=instructions)
        self.state = state

    @function_tool()
    async def call_on(self, context: RunContext, member_name: str) -> str:
        """Give the floor to a team member so they read their own standup update.

        Args:
            member_name: The team member's name or role, e.g. "Sales Lead".
        """
        seat = self.state.find_seat(member_name)
        if seat is None:
            return f"No team member called {member_name}. Team: {self.state.roster()}"
        finished = await seat.speak(seat.brief)
        self.state.notes.append(f"{seat.name}: {seat.brief}")
        return f"{seat.name} said: {seat.brief}" + ("" if finished else " (the CEO interrupted)")

    @function_tool()
    async def ask_member(self, context: RunContext, member_name: str, question: str) -> str:
        """Ask a team member a question from the CEO; they answer out loud from their briefing.

        Args:
            member_name: The team member's name or role.
            question: The CEO's question, in plain words.
        """
        seat = self.state.find_seat(member_name)
        if seat is None:
            return f"No team member called {member_name}. Team: {self.state.roster()}"
        reply = await seat.answer(question, "\n".join(self.state.notes))
        await seat.speak(reply)
        self.state.notes.append(f"CEO asked {seat.name}: {question} / {seat.name}: {reply}")
        return f"{seat.name} answered: {reply}"

    @function_tool()
    async def create_task(self, context: RunContext, title: str, owner_name: str, details: str = "", urgent: bool = False) -> str:
        """Create a Paperclip task for a live request such as "check this and let me know" or "prepare a presentation".

        Args:
            title: Short task title in the imperative, e.g. "Check competitor pricing for Q1".
            owner_name: Team member who owns it.
            details: What the CEO asked for, including format (summary, slides, doc) and deadline.
            urgent: True if the CEO wants it during this meeting or today.
        """
        seat = self.state.find_seat(owner_name)
        created = await self.state.client.create_request(
            title,
            assignee_agent_id=seat.agent_id if seat else None,
            description=details,
            urgent=urgent,
        )
        issue_id = created["issueId"]
        self.state.requests[issue_id] = {"title": title, "seat": seat, "identifier": created.get("identifier")}
        self.state.notes.append(f"Task created: {title} for {seat.name if seat else 'unassigned'}")
        owner = seat.name if seat else "the team"
        return f"Created task {created.get('identifier') or issue_id} for {owner}."

    @function_tool()
    async def record_decision(self, context: RunContext, title: str, owner_name: str = "", urgent: bool = False) -> str:
        """Record a CEO decision; it becomes a task after the meeting.

        Args:
            title: The decision as an action, e.g. "Send the Globex proposal by Friday".
            owner_name: Team member who owns the follow-up, if any.
            urgent: True if it must happen today.
        """
        seat = self.state.find_seat(owner_name) if owner_name else None
        self.state.decisions.append({"title": title, "assigneeAgentId": seat.agent_id if seat else None, "urgent": urgent})
        self.state.notes.append(f"Decision: {title}")
        return f"Recorded: {title}" + (f" (owner {seat.name})" if seat else "")

    @function_tool()
    async def check_tasks(self, context: RunContext) -> str:
        """Check the status of every task created in this meeting."""
        results = await self.state.client.request_status(list(self.state.requests))
        if not results:
            return "No tasks were created in this meeting."
        lines = []
        for result in results:
            meta = self.state.requests.get(result["issueId"], {})
            status = result.get("status", "unknown")
            line = f"{meta.get('title', result.get('title'))}: {status}"
            if status in ("done", "in_review") and result.get("latestComment"):
                line += f". Result: {result['latestComment'][:300]}"
            lines.append(line)
        return "\n".join(lines)

    @function_tool()
    async def end_standup(self, context: RunContext, summary: str) -> str:
        """Close the standup: save minutes and decisions to Paperclip and post them to Slack.

        Args:
            summary: Two sentences on what the team will focus on next.
        """
        if self.state.ended:
            return "The standup is already closed."
        result = await self.state.client.submit_minutes(self.state.standup["id"], summary, self.state.decisions)
        self.state.ended = True
        return f"Minutes saved with {len(result.get('created', []))} follow-up tasks. Say goodbye."


async def watch_tasks(state: StandupState, floor: Floor, session: AgentSession) -> None:
    """Announce live requests as soon as their owner finishes them."""
    while not state.ended:
        await asyncio.sleep(TASK_POLL_SECONDS)
        pending = [issue_id for issue_id in state.requests if issue_id not in state.reported]
        if not pending:
            continue
        try:
            results = await state.client.request_status(pending)
        except Exception as error:  # noqa: BLE001 - keep the meeting alive
            logger.warning("task status check failed: %s", error)
            continue
        for result in results:
            if result.get("status") not in ("done", "in_review"):
                continue
            state.reported.add(result["issueId"])
            meta = state.requests.get(result["issueId"], {})
            seat: Seat | None = meta.get("seat")
            comment = (result.get("latestComment") or "It is ready in Paperclip.")[:400]
            while floor.ceo_speaking.is_set() or session.agent_state == "speaking":
                await asyncio.sleep(1)
            if seat is not None:
                reply = await seat.answer(f"Tell the CEO in two sentences that '{meta.get('title')}' is done. The result: {comment}")
                await seat.speak(reply)
            else:
                session.say(f"Update: {meta.get('title')} is done. {comment}")


server = AgentServer()


@server.rtc_session(agent_name=os.getenv("LIVEKIT_AGENT_NAME", ""))
async def standup(ctx: JobContext) -> None:
    await ctx.connect()
    livekit_url = os.environ["LIVEKIT_URL"]
    api_key = os.environ["LIVEKIT_API_KEY"]
    api_secret = os.environ["LIVEKIT_API_SECRET"]

    client = PaperclipClient(PaperclipConfig.from_env())
    await client.__aenter__()
    ctx.add_shutdown_callback(client.close)

    current = await client.current_standup()
    if current is None or current["standup"]["roomName"] != ctx.room.name:
        logger.info("no active standup for room %s; leaving", ctx.room.name)
        await client.close()
        ctx.shutdown()
        return

    participants = current["participants"]
    head = next((p for p in participants if p.get("isHead")), None)
    host_name = head["name"] if head else "Chief of Staff"
    overrides = voice_overrides()
    fast_llm = make_llm()
    floor = Floor()

    seats: dict[str, Seat] = {}
    for index, participant in enumerate(p for p in participants if not p.get("isHead") and p.get("status") != "paused"):
        voice = voice_for(index + 1, overrides.get(participant["name"].lower()))
        seat = Seat(participant=participant, voice=voice, tts_engine=make_tts(voice), fast_llm=fast_llm, floor=floor)
        await seat.join(livekit_url, api_key, api_secret, ctx.room.name)
        seats[seat.agent_id] = seat

    async def leave_seats() -> None:
        await asyncio.gather(*(seat.leave() for seat in seats.values()), return_exceptions=True)

    ctx.add_shutdown_callback(leave_seats)

    try:
        await ctx.room.local_participant.set_name(host_name)
    except Exception:  # noqa: BLE001 - name is cosmetic
        pass

    state = StandupState(current["standup"], seats, client, host_name)
    needs_ceo = "\n".join(f"- {item['title']} ({item['agentName']})" for item in current.get("needsCeo", [])) or "- none"
    instructions = HOST_INSTRUCTIONS.format(
        name=host_name,
        slot=current["standup"]["slot"],
        ceo=current.get("ceoDisplayName") or "CEO",
        team=state.roster(),
        needs_ceo=needs_ceo,
    )

    session = AgentSession(
        stt=make_stt(),
        llm=fast_llm,
        tts=make_tts(voice_for(0, overrides.get(host_name.lower()))),
        vad=silero.VAD.load(),
    )

    @session.on("user_state_changed")
    def _on_user_state(event: Any) -> None:
        if event.new_state == "speaking":
            floor.ceo_speaking.set()
            floor.interrupt()
        else:
            floor.ceo_speaking.clear()

    await session.start(
        agent=HostAgent(state, instructions),
        room=ctx.room,
        room_options=RoomOptions(participant_identity=CEO_IDENTITY),
    )
    watcher = asyncio.create_task(watch_tasks(state, floor, session))

    async def stop_watcher() -> None:
        watcher.cancel()

    ctx.add_shutdown_callback(stop_watcher)
    await session.generate_reply(instructions="Open the standup now.")


if __name__ == "__main__":
    cli.run_app(server)
