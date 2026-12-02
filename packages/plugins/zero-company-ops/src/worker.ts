import { randomUUID } from "node:crypto";
import {
  definePlugin,
  runWorker,
  type Agent,
  type Issue,
  type PluginApiRequestInput,
  type PluginApiResponse,
  type PluginContext,
} from "@paperclipai/plugin-sdk";
import { buildBriefing, briefingMarkdown, isHeadAgent, type StandupBriefing } from "./briefing.js";
import { buildJoinUrl, createLiveKitToken } from "./livekit-token.js";
import { companyScope, getConfig, hasSecret, resolveSecret } from "./helpers.js";
import { DEFAULT_CONFIG, PLUGIN_ID, STANDUP_TICK_JOB, type CompanyOpsConfig } from "./manifest.js";
import { buildScorecard, parseRevenueInput, type RevenueEntry } from "./revenue.js";
import { dueSlot, localClock, type StandupSlot } from "./schedule.js";
import { minutesMessage, revenueMessage, standupStartedMessage, type SlackMessage } from "./slack.js";
import { ensureSlackSockets, ensureTeamRoom, handleTeamComment, stopSlackSockets } from "./team-worker.js";

export const ORIGIN_STANDUP = `plugin:${PLUGIN_ID}:standup` as const;
export const ORIGIN_REQUEST = `plugin:${PLUGIN_ID}:request` as const;
export const ORIGIN_DECISION = `plugin:${PLUGIN_ID}:decision` as const;

const STANDUPS_KEY = "standups";
const LEDGER_KEY = "revenue-ledger";
const MAX_STANDUPS = 30;
const MAX_LEDGER = 2000;
const ACTIVE_STANDUP_HOURS = 3;

export interface StandupRecord {
  id: string;
  slot: StandupSlot;
  localDate: string;
  roomName: string;
  issueId: string;
  issueIdentifier: string | null;
  startedAt: string;
  endedAt?: string;
  trigger: "schedule" | "manual";
  briefing: StandupBriefing;
}

// ---------------------------------------------------------------------------
// Config and state helpers
// ---------------------------------------------------------------------------

async function readStandups(ctx: PluginContext, companyId: string): Promise<StandupRecord[]> {
  const value = await ctx.state.get(companyScope(companyId, STANDUPS_KEY));
  return Array.isArray(value) ? (value as StandupRecord[]) : [];
}

async function writeStandups(ctx: PluginContext, companyId: string, standups: StandupRecord[]) {
  await ctx.state.set(companyScope(companyId, STANDUPS_KEY), standups.slice(0, MAX_STANDUPS));
}

async function readLedger(ctx: PluginContext, companyId: string): Promise<RevenueEntry[]> {
  const value = await ctx.state.get(companyScope(companyId, LEDGER_KEY));
  return Array.isArray(value) ? (value as RevenueEntry[]) : [];
}

function isActive(standup: StandupRecord | undefined, now = new Date()): standup is StandupRecord {
  if (!standup || standup.endedAt) return false;
  return now.getTime() - new Date(standup.startedAt).getTime() < ACTIVE_STANDUP_HOURS * 3600_000;
}

async function postSlack(ctx: PluginContext, config: CompanyOpsConfig, companyId: string, message: SlackMessage) {
  const url = await resolveSecret(ctx, config.slackWebhookUrl, companyId, "slackWebhookUrl");
  if (!url) return false;
  try {
    const response = await ctx.http.fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(message),
    });
    if (!response.ok) ctx.logger.warn("Slack webhook returned an error", { status: response.status });
    return response.ok;
  } catch (error) {
    ctx.logger.warn("Slack webhook failed", { error: String(error) });
    return false;
  }
}

async function ceoJoinUrl(
  ctx: PluginContext,
  config: CompanyOpsConfig,
  companyId: string,
  roomName: string,
): Promise<string | null> {
  if (!config.livekitUrl || !config.livekitApiKey) return null;
  const secret = await resolveSecret(ctx, config.livekitApiSecret, companyId, "livekitApiSecret");
  if (!secret) return null;
  const token = createLiveKitToken({
    apiKey: config.livekitApiKey,
    apiSecret: secret,
    identity: "ceo",
    name: config.ceoDisplayName || "CEO",
    room: roomName,
    ttlSeconds: ACTIVE_STANDUP_HOURS * 3600,
    metadata: { kind: "ceo", companyId },
  });
  return buildJoinUrl(config.meetingBaseUrl || DEFAULT_CONFIG.meetingBaseUrl, config.livekitUrl, token);
}

async function loadIssuesByAgent(ctx: PluginContext, companyId: string, agents: Agent[]) {
  const map = new Map<string, Issue[]>();
  for (const agent of agents) {
    map.set(agent.id, await ctx.issues.list({ companyId, assigneeAgentId: agent.id, limit: 100 }));
  }
  return map;
}

function roomNameFor(companyId: string, localDate: string, slot: StandupSlot) {
  return `zero-${companyId.slice(0, 8)}-${localDate}-${slot}`;
}

// ---------------------------------------------------------------------------
// Standups
// ---------------------------------------------------------------------------

export async function startStandup(
  ctx: PluginContext,
  companyId: string,
  slot: StandupSlot,
  trigger: "schedule" | "manual",
  now: Date = new Date(),
): Promise<{ standup: StandupRecord; joinUrl: string | null }> {
  const config = await getConfig(ctx, companyId);
  const company = await ctx.companies.get(companyId);
  if (!company) throw new Error("Company not found");
  const standups = await readStandups(ctx, companyId);
  const active = standups[0];
  if (isActive(active, now) && active.slot === slot) {
    return { standup: active, joinUrl: await ceoJoinUrl(ctx, config, companyId, active.roomName) };
  }

  const agents = (await ctx.agents.list({ companyId })).filter((agent) => agent.status !== "terminated");
  const since = standups[0] ? new Date(standups[0].startedAt) : new Date(now.getTime() - 24 * 3600_000);
  const briefing = buildBriefing(agents, await loadIssuesByAgent(ctx, companyId, agents), since, now);
  const localDate = localClock(now, config.timezone).date;
  const head = agents.find(isHeadAgent);
  const id = randomUUID();
  const roomName = roomNameFor(companyId, localDate, slot);
  const slotLabel = slot === "morning" ? "Morning" : "Evening";

  const issue = await ctx.issues.create({
    companyId,
    title: `${slotLabel} standup — ${localDate}`,
    description: briefingMarkdown(briefing),
    status: "in_progress",
    priority: "medium",
    assigneeAgentId: head?.id,
    originKind: ORIGIN_STANDUP,
    originId: id,
  });

  const standup: StandupRecord = {
    id,
    slot,
    localDate,
    roomName,
    issueId: issue.id,
    issueIdentifier: issue.identifier,
    startedAt: now.toISOString(),
    trigger,
    briefing,
  };
  await writeStandups(ctx, companyId, [standup, ...standups]);

  const joinUrl = await ceoJoinUrl(ctx, config, companyId, roomName);
  await postSlack(ctx, config, companyId, standupStartedMessage({ companyName: company.name, slot, joinUrl, briefing }));
  await ctx.activity.log({
    companyId,
    message: `${slotLabel} standup started (${trigger})`,
    entityType: "issue",
    entityId: issue.id,
    metadata: { standupId: id, roomName },
  });

  if (config.wakeHeadAgent && head) {
    try {
      await ctx.agents.invoke(head.id, companyId, {
        reason: "standup",
        prompt: `The ${slot} standup has started (issue ${issue.identifier ?? issue.id}). Review the briefing, ask agents with stale updates for a standup-brief, and be ready to record decisions as issues.`,
      });
    } catch (error) {
      ctx.logger.warn("Could not wake head agent", { error: String(error) });
    }
  }

  return { standup, joinUrl };
}

export async function runStandupTick(ctx: PluginContext, now: Date = new Date()) {
  const companies = await ctx.companies.list({ limit: 200 });
  for (const company of companies) {
    const config = await getConfig(ctx, company.id);
    if (!config.standupsEnabled) continue;
    let due;
    try {
      const standups = await readStandups(ctx, company.id);
      due = dueSlot(now, config, (slot, localDate) =>
        standups.some((standup) => standup.slot === slot && standup.localDate === localDate));
    } catch (error) {
      ctx.logger.warn("Invalid standup schedule", { companyId: company.id, error: String(error) });
      continue;
    }
    if (!due) continue;
    await startStandup(ctx, company.id, due.slot, "schedule", now);
  }
}

// ---------------------------------------------------------------------------
// API routes (used by the LiveKit voice worker with an agent API key)
// ---------------------------------------------------------------------------

function badRequest(message: string): PluginApiResponse {
  return { status: 400, body: { error: message } };
}

function stringField(body: Record<string, unknown>, key: string): string | undefined {
  const value = body[key];
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

async function agentInCompany(ctx: PluginContext, agentId: string | undefined, companyId: string) {
  if (!agentId) return null;
  return ctx.agents.get(agentId, companyId);
}

async function handleMinutes(ctx: PluginContext, input: PluginApiRequestInput): Promise<PluginApiResponse> {
  const { companyId } = input;
  const body = (input.body ?? {}) as Record<string, unknown>;
  const standups = await readStandups(ctx, companyId);
  const standup = standups.find((entry) => entry.id === input.params.standupId);
  if (!standup) return { status: 404, body: { error: "Standup not found" } };
  const summary = stringField(body, "summary") ?? "No summary recorded.";
  const decisions = Array.isArray(body.decisions) ? (body.decisions as Array<Record<string, unknown>>) : [];

  const created: Array<{ issueId: string; identifier: string | null; title: string; assigneeName: string | null }> = [];
  for (const decision of decisions.slice(0, 50)) {
    const title = stringField(decision, "title");
    if (!title) continue;
    const assignee = await agentInCompany(ctx, stringField(decision, "assigneeAgentId"), companyId);
    const issue = await ctx.issues.create({
      companyId,
      parentId: standup.issueId,
      title,
      description: stringField(decision, "description") ?? `Decided in the ${standup.slot} standup on ${standup.localDate}.`,
      status: "todo",
      priority: decision.urgent === true ? "high" : "medium",
      assigneeAgentId: assignee?.id,
      originKind: ORIGIN_DECISION,
      originId: standup.id,
    });
    created.push({ issueId: issue.id, identifier: issue.identifier, title, assigneeName: assignee?.name ?? null });
  }

  const decisionLines = created.map((d) => `- ${d.identifier ?? d.issueId} ${d.title}${d.assigneeName ? ` → ${d.assigneeName}` : ""}`);
  await ctx.issues.documents.upsert({
    issueId: standup.issueId,
    key: "minutes",
    title: "Minutes",
    companyId,
    body: [`## Summary`, summary, "", "## Decisions and new tasks", ...(decisionLines.length ? decisionLines : ["- none"])].join("\n"),
  });
  await ctx.issues.update(standup.issueId, { status: "done" }, companyId);
  const updated = standups.map((entry) => (entry.id === standup.id ? { ...entry, endedAt: new Date().toISOString() } : entry));
  await writeStandups(ctx, companyId, updated);

  const company = await ctx.companies.get(companyId);
  const config = await getConfig(ctx, companyId);
  await postSlack(ctx, config, companyId, minutesMessage({
    companyName: company?.name ?? "Company",
    slot: standup.slot,
    summary,
    decisions: created,
  }));
  return { status: 200, body: { standupId: standup.id, created } };
}

async function handleCreateRequest(ctx: PluginContext, input: PluginApiRequestInput): Promise<PluginApiResponse> {
  const { companyId } = input;
  const body = (input.body ?? {}) as Record<string, unknown>;
  const title = stringField(body, "title");
  if (!title) return badRequest("title is required");
  const assignee = await agentInCompany(ctx, stringField(body, "assigneeAgentId"), companyId);
  const standups = await readStandups(ctx, companyId);
  const active = isActive(standups[0]) ? standups[0] : undefined;
  const requestedBy = stringField(body, "requestedBy") ?? "CEO";
  const issue = await ctx.issues.create({
    companyId,
    parentId: active?.issueId,
    title,
    description: [
      stringField(body, "description") ?? "",
      "",
      `Requested live by ${requestedBy}${active ? ` during the ${active.slot} standup` : ""}. Report back with a short comment when done; the voice agent reads your latest comment aloud.`,
    ].join("\n").trim(),
    status: "todo",
    priority: body.urgent === true ? "high" : "medium",
    assigneeAgentId: assignee?.id,
    originKind: ORIGIN_REQUEST,
    originId: active?.id ?? null,
  });
  return { status: 201, body: { issueId: issue.id, identifier: issue.identifier, assigneeName: assignee?.name ?? null } };
}

async function handleRequestStatus(ctx: PluginContext, input: PluginApiRequestInput): Promise<PluginApiResponse> {
  const raw = input.query.ids;
  const ids = (Array.isArray(raw) ? raw.join(",") : raw ?? "").split(",").map((id) => id.trim()).filter(Boolean).slice(0, 25);
  const results = [];
  for (const id of ids) {
    const issue = await ctx.issues.get(id, input.companyId);
    if (!issue) {
      results.push({ issueId: id, found: false });
      continue;
    }
    const comments = await ctx.issues.listComments(issue.id, input.companyId);
    const latest = comments.at(-1);
    results.push({
      issueId: issue.id,
      found: true,
      identifier: issue.identifier,
      title: issue.title,
      status: issue.status,
      latestComment: latest ? String(latest.body).slice(0, 800) : null,
    });
  }
  return { status: 200, body: { results } };
}

export async function recordRevenue(
  ctx: PluginContext,
  companyId: string,
  params: Record<string, unknown>,
  recordedBy: string,
): Promise<RevenueEntry> {
  const config = await getConfig(ctx, companyId);
  const parsed = parseRevenueInput(params, config.currency || DEFAULT_CONFIG.currency);
  const agents = await ctx.agents.list({ companyId });
  const validIds = parsed.agentIds.filter((id) => agents.some((agent) => agent.id === id));
  const entry: RevenueEntry = {
    ...parsed,
    agentIds: validIds,
    id: randomUUID(),
    recordedAt: new Date().toISOString(),
    recordedBy,
  };
  const ledger = await readLedger(ctx, companyId);
  await ctx.state.set(companyScope(companyId, LEDGER_KEY), [entry, ...ledger].slice(0, MAX_LEDGER));
  await ctx.activity.log({
    companyId,
    message: `Revenue recorded: ${entry.amountMinor / 100} ${entry.currency} from ${entry.source}`,
    metadata: { revenueEntryId: entry.id, agentIds: entry.agentIds },
  });
  const company = await ctx.companies.get(companyId);
  const names = agents.filter((agent) => validIds.includes(agent.id)).map((agent) => agent.name);
  await postSlack(ctx, config, companyId, revenueMessage(company?.name ?? "Company", entry, names));
  return entry;
}

async function handleCurrentStandup(ctx: PluginContext, input: PluginApiRequestInput): Promise<PluginApiResponse> {
  const config = await getConfig(ctx, input.companyId);
  const standups = await readStandups(ctx, input.companyId);
  const standup = standups[0];
  if (!isActive(standup)) return { status: 404, body: { error: "No active standup" } };
  const agents = await ctx.agents.list({ companyId: input.companyId });
  return {
    status: 200,
    body: {
      standup: {
        id: standup.id,
        slot: standup.slot,
        localDate: standup.localDate,
        roomName: standup.roomName,
        issueId: standup.issueId,
        issueIdentifier: standup.issueIdentifier,
        startedAt: standup.startedAt,
      },
      livekitUrl: config.livekitUrl,
      ceoDisplayName: config.ceoDisplayName,
      participants: standup.briefing.agents.map((brief) => ({
        ...brief,
        status: agents.find((agent) => agent.id === brief.agentId)?.status ?? "unknown",
      })),
      needsCeo: standup.briefing.needsCeo,
    },
  };
}

export async function handleApiRequest(ctx: PluginContext, input: PluginApiRequestInput): Promise<PluginApiResponse> {
  try {
    switch (input.routeKey) {
      case "current-standup":
        return await handleCurrentStandup(ctx, input);
      case "standup-minutes":
        return await handleMinutes(ctx, input);
      case "create-request":
        return await handleCreateRequest(ctx, input);
      case "request-status":
        return await handleRequestStatus(ctx, input);
      case "record-revenue": {
        const entry = await recordRevenue(ctx, input.companyId, (input.body ?? {}) as Record<string, unknown>, input.actor.agentId ?? input.actor.actorId);
        return { status: 201, body: { entry } };
      }
      default:
        return { status: 404, body: { error: `Unknown route ${input.routeKey}` } };
    }
  } catch (error) {
    return badRequest(error instanceof Error ? error.message : String(error));
  }
}

// ---------------------------------------------------------------------------
// Plugin definition
// ---------------------------------------------------------------------------

function requireCompanyId(params: Record<string, unknown>): string {
  const companyId = params.companyId;
  if (typeof companyId !== "string" || !companyId) throw new Error("companyId is required");
  return companyId;
}

let pluginCtx: PluginContext | null = null;

const plugin = definePlugin({
  async setup(ctx) {
    pluginCtx = ctx;

    ctx.jobs.register(STANDUP_TICK_JOB, async () => {
      await runStandupTick(ctx);
      // Keep Slack Socket Mode connections up (no-op when already connected).
      await ensureSlackSockets(ctx);
    });

    ctx.events.on("issue.comment.created", async (event) => {
      await handleTeamComment(ctx, event);
    });

    try {
      await ensureSlackSockets(ctx);
    } catch (error) {
      ctx.logger.warn("Slack Socket Mode startup failed", { error: String(error) });
    }

    ctx.data.register("overview", async (params) => {
      const companyId = requireCompanyId(params);
      const config = await getConfig(ctx, companyId);
      const [standups, ledger, agents] = await Promise.all([
        readStandups(ctx, companyId),
        readLedger(ctx, companyId),
        ctx.agents.list({ companyId }),
      ]);
      const latest = standups[0] ?? null;
      const active = isActive(latest ?? undefined);
      return {
        setup: {
          livekit: Boolean(config.livekitUrl && config.livekitApiKey && hasSecret(config.livekitApiSecret)),
          slack: hasSecret(config.slackWebhookUrl),
          timezone: config.timezone,
          morningTime: config.morningTime,
          eveningTime: config.eveningTime,
          standupsEnabled: config.standupsEnabled,
        },
        latestStandup: latest
          ? {
              id: latest.id,
              slot: latest.slot,
              localDate: latest.localDate,
              issueId: latest.issueId,
              issueIdentifier: latest.issueIdentifier,
              startedAt: latest.startedAt,
              endedAt: latest.endedAt ?? null,
              active,
              needsCeo: latest.briefing.needsCeo,
            }
          : null,
        joinUrl: active && latest ? await ceoJoinUrl(ctx, config, companyId, latest.roomName) : null,
        scorecard: buildScorecard(ledger, agents, config.currency || DEFAULT_CONFIG.currency),
        agents: agents.filter((agent) => agent.status !== "terminated").map((agent) => ({ id: agent.id, name: agent.name })),
        teamRoom: config.teamRoomEnabled
          ? {
              issueId: (await ctx.state.get(companyScope(companyId, "team-room"))) ?? null,
              slack: Boolean(config.slackTeamChannelId && hasSecret(config.slackBotToken) && hasSecret(config.slackAppToken)),
            }
          : null,
      };
    });

    ctx.actions.register("start-standup", async (params) => {
      const companyId = requireCompanyId(params);
      const config = await getConfig(ctx, companyId);
      const slot: StandupSlot = params.slot === "evening" || params.slot === "morning"
        ? params.slot
        : localClock(new Date(), config.timezone).minutes < 14 * 60 ? "morning" : "evening";
      const { standup, joinUrl } = await startStandup(ctx, companyId, slot, "manual");
      return { standupId: standup.id, issueId: standup.issueId, joinUrl };
    });

    ctx.actions.register("open-team-room", async (params) => {
      const companyId = requireCompanyId(params);
      const room = await ensureTeamRoom(ctx, companyId);
      return { issueId: room.id, identifier: room.identifier };
    });

    ctx.actions.register("record-revenue", async (params) => {
      const companyId = requireCompanyId(params);
      return { entry: await recordRevenue(ctx, companyId, params, "board") };
    });

    ctx.logger.info("zero company-ops plugin ready");
  },

  async onApiRequest(input) {
    if (!pluginCtx) return { status: 503, body: { error: "Plugin not ready" } };
    return handleApiRequest(pluginCtx, input);
  },

  async onConfigChanged() {
    if (!pluginCtx) return;
    stopSlackSockets();
    await ensureSlackSockets(pluginCtx);
  },

  async onShutdown() {
    stopSlackSockets();
  },

  async onHealth() {
    return { status: "ok", message: "Zero Company Ops ready" };
  },
});

export default plugin;
runWorker(plugin, import.meta.url);
