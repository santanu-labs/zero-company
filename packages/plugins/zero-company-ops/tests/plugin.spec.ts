import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { createTestHarness, type TestHarness } from "@paperclipai/plugin-sdk/testing";
import type { Agent, Company, Issue } from "@paperclipai/plugin-sdk";
import manifest, { PLUGIN_ID } from "../src/manifest.js";
import plugin, { handleApiRequest, runStandupTick } from "../src/worker.js";
import { buildBriefing } from "../src/briefing.js";
import { createLiveKitToken, buildJoinUrl } from "../src/livekit-token.js";
import { dueSlot, localClock } from "../src/schedule.js";
import { buildScorecard, parseRevenueInput } from "../src/revenue.js";

const COMPANY_ID = "11111111-1111-4111-8111-111111111111";
const HEAD_ID = "22222222-2222-4222-8222-222222222222";
const SALES_ID = "33333333-3333-4333-8333-333333333333";

function company(): Company {
  return { id: COMPANY_ID, name: "Acme AI", status: "active" } as unknown as Company;
}

function agent(id: string, name: string, title: string, extra: Partial<Agent> = {}): Agent {
  return {
    id,
    companyId: COMPANY_ID,
    name,
    title,
    role: "general",
    status: "idle",
    reportsTo: null,
    budgetMonthlyCents: 10_000,
    spentMonthlyCents: 1_500,
    ...extra,
  } as unknown as Agent;
}

function issue(id: string, title: string, status: Issue["status"], assigneeAgentId: string, updatedAt = new Date()): Issue {
  return {
    id,
    companyId: COMPANY_ID,
    title,
    status,
    assigneeAgentId,
    assigneeUserId: null,
    identifier: `ACM-${id.slice(0, 3)}`,
    priority: "medium",
    updatedAt,
    createdAt: updatedAt,
  } as unknown as Issue;
}

describe("livekit token", () => {
  it("signs an HS256 token with room grants", () => {
    const token = createLiveKitToken({ apiKey: "key", apiSecret: "secret", identity: "ceo", name: "CEO", room: "r1", now: 1000, ttlSeconds: 60 });
    const [header, payload, signature] = token.split(".");
    const expected = createHmac("sha256", "secret").update(`${header}.${payload}`).digest("base64url");
    expect(signature).toBe(expected);
    const claims = JSON.parse(Buffer.from(payload!, "base64url").toString());
    expect(claims).toMatchObject({ iss: "key", sub: "ceo", nbf: 1000, exp: 1060, video: { room: "r1", roomJoin: true } });
  });

  it("builds a LiveKit Meet join url", () => {
    const url = new URL(buildJoinUrl("https://meet.livekit.io/custom", "wss://x.livekit.cloud", "tok"));
    expect(url.searchParams.get("liveKitUrl")).toBe("wss://x.livekit.cloud");
    expect(url.searchParams.get("token")).toBe("tok");
  });
});

describe("schedule", () => {
  const config = { timezone: "Asia/Kolkata", morningTime: "09:30", eveningTime: "18:30", weekdaysOnly: true };

  it("reads the local clock in the configured timezone", () => {
    // 2026-12-02T04:05Z is 09:35 in India (Wednesday)
    expect(localClock(new Date("2026-12-02T04:05:00Z"), "Asia/Kolkata")).toEqual({ date: "2026-12-02", minutes: 575, weekday: 3 });
  });

  it("starts each slot once inside its window", () => {
    const now = new Date("2026-12-02T04:05:00Z");
    expect(dueSlot(now, config, () => false)).toEqual({ slot: "morning", localDate: "2026-12-02" });
    expect(dueSlot(now, config, () => true)).toBeNull();
    expect(dueSlot(new Date("2026-12-02T05:00:00Z"), config, () => false)).toBeNull();
    expect(dueSlot(new Date("2026-12-02T13:02:00Z"), config, () => false)).toEqual({ slot: "evening", localDate: "2026-12-02" });
  });

  it("skips weekends when weekdaysOnly is set", () => {
    // 2026-12-05 is a Saturday
    expect(dueSlot(new Date("2026-12-05T04:05:00Z"), config, () => false)).toBeNull();
    expect(dueSlot(new Date("2026-12-05T04:05:00Z"), { ...config, weekdaysOnly: false }, () => false)).not.toBeNull();
  });
});

describe("briefing and revenue", () => {
  it("puts the head agent first and surfaces CEO decisions", () => {
    const since = new Date("2026-12-01T00:00:00Z");
    const briefing = buildBriefing(
      [agent(SALES_ID, "Sales Lead", "Sales Lead"), agent(HEAD_ID, "Chief of Staff", "Chief of Staff (Head Agent)")],
      new Map([
        [SALES_ID, [
          issue("a01", "Close Acme deal", "done", SALES_ID, new Date("2026-12-01T10:00:00Z")),
          issue("a02", "Hire: SDR", "todo", SALES_ID),
          issue("a03", "Pricing page copy", "blocked", SALES_ID),
        ]],
      ]),
      since,
    );
    expect(briefing.agents.map((a) => a.name)).toEqual(["Chief of Staff", "Sales Lead"]);
    const sales = briefing.agents[1]!;
    expect(sales.spoken).toContain("Done: Close Acme deal.");
    expect(sales.spoken).toContain("Blocked: Pricing page copy.");
    expect(briefing.needsCeo.map((item) => item.title)).toEqual(["Hire: SDR"]);
  });

  it("validates revenue input and attributes profit per agent", () => {
    expect(() => parseRevenueInput({ amount: -1, source: "x" }, "INR")).toThrow();
    expect(() => parseRevenueInput({ amount: 10 }, "INR")).toThrow();
    const parsed = parseRevenueInput({ amount: 500, source: "Acme", agentIds: [SALES_ID] }, "USD");
    const scorecard = buildScorecard(
      [{ ...parsed, id: "e1", recordedAt: new Date().toISOString() }],
      [agent(SALES_ID, "Sales Lead", "Sales Lead"), agent(HEAD_ID, "Chief of Staff", "Chief of Staff")],
      "USD",
    );
    expect(scorecard.monthToDateMinor).toBe(50_000);
    expect(scorecard.agents[0]).toMatchObject({ agentId: SALES_ID, revenueMinor: 50_000, costMinor: 1_500, profitMinor: 48_500 });
    expect(scorecard.profitMonthToDateMinor).toBe(50_000 - 3_000);
  });
});

describe("plugin worker", () => {
  let harness: TestHarness;
  let slackPosts: string[];

  beforeEach(async () => {
    harness = createTestHarness({
      manifest,
      config: {
        livekitUrl: "wss://acme.livekit.cloud",
        livekitApiKey: "key",
        livekitApiSecret: "secret",
        slackWebhookUrl: "https://hooks.slack.test/abc",
        currency: "INR",
      },
    });
    harness.seed({
      companies: [company()],
      agents: [agent(HEAD_ID, "Chief of Staff", "Chief of Staff (Head Agent)"), agent(SALES_ID, "Sales Lead", "Sales Lead")],
      issues: [issue("b01", "Follow up with Globex", "in_progress", SALES_ID)],
    });
    slackPosts = [];
    harness.ctx.http.fetch = async (_url, init) => {
      slackPosts.push(String(init?.body ?? ""));
      return new Response("ok", { status: 200 });
    };
    await plugin.definition.setup(harness.ctx);
  });

  function api(routeKey: string, extra: Partial<Parameters<typeof handleApiRequest>[1]> = {}) {
    return handleApiRequest(harness.ctx, {
      routeKey,
      method: "GET",
      path: "/",
      params: {},
      query: {},
      body: {},
      actor: { actorType: "agent", actorId: HEAD_ID, agentId: HEAD_ID },
      companyId: COMPANY_ID,
      headers: {},
      ...extra,
    });
  }

  it("declares a stable plugin id and the routes the voice worker needs", () => {
    expect(manifest.id).toBe(PLUGIN_ID);
    expect(manifest.apiRoutes?.map((route) => route.routeKey).sort()).toEqual([
      "create-request",
      "current-standup",
      "record-revenue",
      "request-status",
      "standup-minutes",
    ]);
  });

  it("starts a standup with a join link, a standup issue and a Slack post", async () => {
    const result = await harness.performAction<{ standupId: string; issueId: string; joinUrl: string }>("start-standup", {
      companyId: COMPANY_ID,
      slot: "morning",
    });
    expect(result.joinUrl).toContain("liveKitUrl=wss");
    const standupIssue = await harness.ctx.issues.get(result.issueId, COMPANY_ID);
    expect(standupIssue?.title).toMatch(/^Morning standup/);
    expect(standupIssue?.assigneeAgentId).toBe(HEAD_ID);
    expect(slackPosts.some((body) => body.includes("standup is starting"))).toBe(true);

    const current = await api("current-standup");
    expect(current.status).toBe(200);
    const body = current.body as { participants: Array<{ name: string; spoken: string }> };
    expect(body.participants[0]!.name).toBe("Chief of Staff");
    expect(body.participants[1]!.spoken).toContain("Follow up with Globex");
  });

  it("turns live requests into tasks and minutes into decisions", async () => {
    const { standupId } = await harness.performAction<{ standupId: string }>("start-standup", { companyId: COMPANY_ID, slot: "evening" });

    const request = await api("create-request", {
      method: "POST",
      body: { title: "Check competitor pricing", assigneeAgentId: SALES_ID, urgent: true },
    });
    expect(request.status).toBe(201);
    const { issueId } = request.body as { issueId: string };
    const created = await harness.ctx.issues.get(issueId, COMPANY_ID);
    expect(created).toMatchObject({ assigneeAgentId: SALES_ID, priority: "high", status: "todo" });

    const status = await api("request-status", { query: { ids: issueId } });
    expect((status.body as { results: Array<{ status: string }> }).results[0]!.status).toBe("todo");

    const minutes = await api("standup-minutes", {
      method: "POST",
      params: { standupId },
      body: { summary: "Focus on Globex.", decisions: [{ title: "Send Globex proposal", assigneeAgentId: SALES_ID }] },
    });
    expect(minutes.status).toBe(200);
    expect((minutes.body as { created: unknown[] }).created).toHaveLength(1);
    expect(slackPosts.some((body) => body.includes("standup minutes"))).toBe(true);
    expect((await api("current-standup")).status).toBe(404);
  });

  it("records revenue and shows it on the scorecard", async () => {
    const response = await api("record-revenue", { method: "POST", body: { amount: 25000, source: "Globex", agentIds: [SALES_ID] } });
    expect(response.status).toBe(201);
    const overview = await harness.getData<{ scorecard: { monthToDateMinor: number; agents: Array<{ agentId: string; revenueMinor: number }> } }>("overview", {
      companyId: COMPANY_ID,
    });
    expect(overview.scorecard.monthToDateMinor).toBe(2_500_000);
    expect(overview.scorecard.agents.find((a) => a.agentId === SALES_ID)?.revenueMinor).toBe(2_500_000);
    expect(slackPosts.some((body) => body.includes("new revenue"))).toBe(true);
    expect((await api("record-revenue", { method: "POST", body: { amount: 0, source: "x" } })).status).toBe(400);
  });

  it("starts scheduled standups exactly once per slot", async () => {
    const now = new Date("2026-12-02T04:05:00Z");
    await runStandupTick(harness.ctx, now);
    await runStandupTick(harness.ctx, new Date("2026-12-02T04:10:00Z"));
    const standups = harness.getState({ scopeKind: "company", scopeId: COMPANY_ID, stateKey: "standups" }) as unknown[];
    expect(standups).toHaveLength(1);
  });
});
