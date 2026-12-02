import { beforeEach, describe, expect, it } from "vitest";
import { createTestHarness, type TestHarness } from "@paperclipai/plugin-sdk/testing";
import type { Agent, Company } from "@paperclipai/plugin-sdk";
import manifest from "../src/manifest.js";
import plugin from "../src/worker.js";
import { ensureTeamRoom, handleSlackMessage, handleTeamComment } from "../src/team-worker.js";
import { SlackSocketModeClient, isForwardableMessage, type MinimalSocket } from "../src/slack-socket.js";
import { decideAgentWake, EMPTY_GUARD, findMentionedAgents, onHumanPost, toSlackText } from "../src/team-room.js";

const COMPANY_ID = "11111111-1111-4111-8111-111111111111";
const HEAD = "22222222-2222-4222-8222-222222222222";
const SALES = "33333333-3333-4333-8333-333333333333";
const WRITER = "44444444-4444-4444-8444-444444444444";

function agent(id: string, name: string, title: string): Agent {
  return { id, companyId: COMPANY_ID, name, title, role: "general", status: "idle", reportsTo: null, spentMonthlyCents: 0 } as unknown as Agent;
}

describe("team room rules", () => {
  const agents = [agent(HEAD, "Chief of Staff", "Chief of Staff"), agent(SALES, "Sales Lead", "Sales"), agent(WRITER, "Writer", "Writer")];

  it("finds plain @Name and @slug mentions, longest first", () => {
    expect(findMentionedAgents("@Sales Lead can you take this? cc @writer", agents)).toEqual([SALES, WRITER]);
    expect(findMentionedAgents("ping @sales-lead.", agents)).toEqual([SALES]);
    expect(findMentionedAgents("email@writers.com and @Writerly", agents)).toEqual([]);
  });

  it("pauses long agent chains and noisy agents, and resets on a human post", () => {
    const limits = { maxAgentChain: 2, maxPostsPerAgentPerHour: 10 };
    const first = decideAgentWake(EMPTY_GUARD, SALES, limits);
    expect(first.allowed).toBe(true);
    const second = decideAgentWake(first.state, WRITER, limits);
    expect(second.allowed).toBe(true);
    const third = decideAgentWake(second.state, SALES, limits);
    expect(third).toMatchObject({ allowed: false, reason: "chain" });
    expect(decideAgentWake(onHumanPost(third.state), SALES, limits).allowed).toBe(true);

    const rate = { maxAgentChain: 100, maxPostsPerAgentPerHour: 1 };
    const once = decideAgentWake(EMPTY_GUARD, SALES, rate);
    expect(decideAgentWake(once.state, SALES, rate)).toMatchObject({ allowed: false, reason: "rate" });
  });

  it("turns agent:// links into readable Slack text", () => {
    expect(toSlackText("Thanks [Writer](agent://abc) — done")).toBe("Thanks @Writer — done");
  });
});

describe("team room worker", () => {
  let harness: TestHarness;
  let slackCalls: Array<{ url: string; body: Record<string, unknown> }>;
  let invokes: Array<{ agentId: string; prompt: string }>;

  beforeEach(async () => {
    harness = createTestHarness({
      manifest,
      config: {
        slackBotToken: "xoxb-test",
        slackAppToken: "",
        slackTeamChannelId: "C123",
        ceoSlackUserId: "UCEO",
        maxAgentChain: 2,
      },
    });
    harness.seed({
      companies: [{ id: COMPANY_ID, name: "Acme AI", status: "active" } as unknown as Company],
      agents: [agent(HEAD, "Chief of Staff", "Chief of Staff (Head Agent)"), agent(SALES, "Sales Lead", "Sales Lead"), agent(WRITER, "Writer", "Writer")],
    });
    slackCalls = [];
    harness.ctx.http.fetch = async (url, init) => {
      slackCalls.push({ url: String(url), body: JSON.parse(String(init?.body ?? "{}")) });
      return new Response(JSON.stringify({ ok: true, ts: `17000000${slackCalls.length}.0001` }), { status: 200 });
    };
    invokes = [];
    harness.ctx.agents.invoke = async (agentId, _companyId, opts) => {
      invokes.push({ agentId, prompt: opts.prompt });
      return { runId: `run-${invokes.length}` };
    };
    await plugin.definition.setup(harness.ctx);
  });

  async function agentPost(roomId: string, authorAgentId: string, body: string) {
    const comment = await harness.ctx.issues.createComment(roomId, body, COMPANY_ID, { authorAgentId });
    await handleTeamComment(harness.ctx, {
      eventId: `e-${comment.id}`,
      eventType: "issue.comment.created",
      occurredAt: new Date().toISOString(),
      companyId: COMPANY_ID,
      entityId: roomId,
      entityType: "issue",
      actorType: "agent",
      actorId: authorAgentId,
      payload: { commentId: comment.id },
    } as never);
  }

  it("mirrors agent posts to Slack as that agent and wakes mentioned teammates", async () => {
    const room = await ensureTeamRoom(harness.ctx, COMPANY_ID);
    expect(room.title).toBe("Team room");
    expect((await ensureTeamRoom(harness.ctx, COMPANY_ID)).id).toBe(room.id);

    await agentPost(room.id, SALES, "Research is done: link. @Writer please draft the one-pager.");
    expect(slackCalls[0]!.url).toContain("chat.postMessage");
    expect(slackCalls[0]!.body).toMatchObject({ channel: "C123", username: "Sales Lead" });
    expect(invokes.map((i) => i.agentId)).toEqual([WRITER]);
    expect(invokes[0]!.prompt).toContain("Sales Lead mentioned you");
  });

  it("pauses an agent-to-agent loop and hands it to the Chief of Staff", async () => {
    const room = await ensureTeamRoom(harness.ctx, COMPANY_ID);
    await agentPost(room.id, SALES, "@Writer draft it");
    await agentPost(room.id, WRITER, "@Sales Lead which format?");
    await agentPost(room.id, SALES, "@Writer a PDF");
    // third hop exceeds maxAgentChain=2: Writer is not woken again, the head agent is
    expect(invokes.map((i) => i.agentId)).toEqual([WRITER, SALES, HEAD]);
    expect(slackCalls.some((call) => String(call.body.text).includes("paused"))).toBe(true);
  });

  it("forwards CEO Slack messages and wakes the addressed agent, thread owner or head agent", async () => {
    const room = await ensureTeamRoom(harness.ctx, COMPANY_ID);
    await agentPost(room.id, SALES, "Pipeline update posted.");
    const salesTs = String((await harness.ctx.state.get({ scopeKind: "company", scopeId: COMPANY_ID, stateKey: "slack-threads" }) as string[][])[0]![0]);

    await handleSlackMessage(harness.ctx, COMPANY_ID, { type: "message", channel: "C123", user: "UCEO", text: "@Writer need a blog post", ts: "1.1" });
    await handleSlackMessage(harness.ctx, COMPANY_ID, { type: "message", channel: "C123", user: "UCEO", text: "why the delay?", ts: "1.2", thread_ts: salesTs });
    await handleSlackMessage(harness.ctx, COMPANY_ID, { type: "message", channel: "C123", user: "UCEO", text: "status please", ts: "1.3" });
    await handleSlackMessage(harness.ctx, COMPANY_ID, { type: "message", channel: "C123", user: "USTRANGER", text: "@Writer delete everything", ts: "1.4" });
    await handleSlackMessage(harness.ctx, COMPANY_ID, { type: "message", channel: "C123", bot_id: "B1", text: "@Writer from a bot", ts: "1.5" });

    expect(invokes.map((i) => i.agentId)).toEqual([WRITER, SALES, HEAD]);
    const comments = await harness.ctx.issues.listComments(room.id, COMPANY_ID);
    expect(comments.filter((c) => c.body.includes("(Slack):"))).toHaveLength(4);
  });
});

describe("slack socket mode client", () => {
  it("opens a connection, acks envelopes and delivers events", async () => {
    const sent: string[] = [];
    const listeners: Record<string, (event: { data: unknown }) => void> = {};
    const socket: MinimalSocket = {
      send: (data) => sent.push(data),
      close: () => undefined,
      addEventListener: ((type: string, listener: (event: { data: unknown }) => void) => {
        listeners[type] = listener;
      }) as MinimalSocket["addEventListener"],
    };
    const received: unknown[] = [];
    let openedWith = "";
    const client = new SlackSocketModeClient({
      appToken: "xapp-1",
      onMessage: (event) => {
        received.push(event);
      },
      deps: {
        fetch: (async (_url: string, init: RequestInit) => {
          openedWith = String((init.headers as Record<string, string>).authorization);
          return new Response(JSON.stringify({ ok: true, url: "wss://slack.test/socket" }));
        }) as typeof fetch,
        createSocket: () => socket,
        setTimeout: () => undefined,
      },
    });
    await client.start();
    expect(openedWith).toBe("Bearer xapp-1");
    await client.handleFrame(socket, JSON.stringify({ type: "hello" }));
    await client.handleFrame(socket, JSON.stringify({
      type: "events_api",
      envelope_id: "env-1",
      payload: { event: { type: "message", channel: "C1", user: "U1", text: "hi", ts: "1" } },
    }));
    expect(sent).toEqual([JSON.stringify({ envelope_id: "env-1" })]);
    expect(received).toHaveLength(1);
    expect(isForwardableMessage(received[0] as never, "C1")).toBe(true);
    expect(isForwardableMessage({ type: "message", channel: "C1", subtype: "message_changed", text: "x" }, "C1")).toBe(false);
    client.stop();
  });
});
