"""Offline tests for the host's meeting tools (no LiveKit server or models needed)."""

import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from standup_agent import HostAgent, StandupState  # noqa: E402


class FakeSeat:
    def __init__(self, agent_id, name, title, brief):
        self.agent_id, self.name, self.title, self.brief = agent_id, name, title, brief
        self.spoken = []

    async def speak(self, text):
        self.spoken.append(text)
        return True

    async def answer(self, question, notes=""):
        return f"Answer to {question}"


class FakeClient:
    def __init__(self):
        self.requests, self.minutes = [], None

    async def create_request(self, title, *, assignee_agent_id, description="", urgent=False, requested_by="CEO"):
        self.requests.append((title, assignee_agent_id, urgent))
        return {"issueId": f"issue-{len(self.requests)}", "identifier": f"ACM-{len(self.requests)}"}

    async def request_status(self, ids):
        return [{"issueId": i, "status": "done", "title": "x", "latestComment": "Pricing is 20% lower."} for i in ids]

    async def submit_minutes(self, standup_id, summary, decisions):
        self.minutes = (standup_id, summary, decisions)
        return {"created": decisions}


def make_host():
    sales = FakeSeat("a-sales", "Sales Lead", "Sales Lead", "Done: closed Globex.")
    client = FakeClient()
    state = StandupState({"id": "s1", "slot": "morning"}, {"a-sales": sales}, client, "Chief of Staff")
    return HostAgent(state, "test"), state, sales, client


def test_meeting_flow():
    async def run():
        host, state, sales, client = make_host()
        assert "closed Globex" in await host.call_on(None, "sales")
        assert sales.spoken == ["Done: closed Globex."]
        assert "Answer to" in await host.ask_member(None, "Sales Lead", "What is next?")
        assert "ACM-1" in await host.create_task(None, "Check competitor pricing", "sales lead", urgent=True)
        assert client.requests == [("Check competitor pricing", "a-sales", True)]
        assert "20% lower" in await host.check_tasks(None)
        await host.record_decision(None, "Send proposal", "Sales Lead")
        assert "1 follow-up" in await host.end_standup(None, "Focus on Globex.")
        assert client.minutes[2] == [{"title": "Send proposal", "assigneeAgentId": "a-sales", "urgent": False}]
        assert "already closed" in await host.end_standup(None, "again")
        assert "No team member" in await host.call_on(None, "Lawyer")

    asyncio.run(run())
