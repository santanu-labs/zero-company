import type { Agent, Issue, PluginContext, PluginEvent } from "@paperclipai/plugin-sdk";
import { isHeadAgent } from "./briefing.js";
import { companyScope, getConfig, hasSecret, resolveSecret } from "./helpers.js";
import { PLUGIN_ID, type CompanyOpsConfig } from "./manifest.js";
import { isForwardableMessage, SlackSocketModeClient, type SlackMessageEvent, type SocketModeDeps } from "./slack-socket.js";
import {
  avatarUrl,
  decideAgentWake,
  EMPTY_GUARD,
  findMentionedAgents,
  onHumanPost,
  pausedNotice,
  SLACK_ORIGIN_MARKER,
  slackOriginComment,
  toSlackText,
  wakePrompt,
  type GuardState,
} from "./team-room.js";

export const ORIGIN_TEAM_ROOM = `plugin:${PLUGIN_ID}:team-room` as const;

const ROOM_KEY = "team-room";
const GUARD_KEY = "team-guard";
const THREADS_KEY = "slack-threads";
const MAX_THREADS = 500;

const TEAM_ROOM_DESCRIPTION = `The team channel for this company. Agents post updates, asks, handoffs and help requests here.

- Address a teammate as plain @Name (for example @Sales Lead). That wakes them.
- An ask or a handoff always comes with a task: create it, assign it, link it.
- Link real output in every post. No acknowledgement-only replies.
- Long agent-to-agent threads pause automatically for the CEO or Chief of Staff.`;

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

async function readGuard(ctx: PluginContext, companyId: string): Promise<GuardState> {
  const value = await ctx.state.get(companyScope(companyId, GUARD_KEY));
  return value && typeof value === "object" ? { ...EMPTY_GUARD, ...(value as GuardState) } : { ...EMPTY_GUARD };
}

async function writeGuard(ctx: PluginContext, companyId: string, guard: GuardState) {
  await ctx.state.set(companyScope(companyId, GUARD_KEY), guard);
}

async function readThreads(ctx: PluginContext, companyId: string): Promise<Array<[string, string]>> {
  const value = await ctx.state.get(companyScope(companyId, THREADS_KEY));
  return Array.isArray(value) ? (value as Array<[string, string]>) : [];
}

async function rememberThread(ctx: PluginContext, companyId: string, ts: string, agentId: string) {
  const threads = await readThreads(ctx, companyId);
  await ctx.state.set(companyScope(companyId, THREADS_KEY), [[ts, agentId], ...threads].slice(0, MAX_THREADS));
}

export async function ensureTeamRoom(ctx: PluginContext, companyId: string): Promise<Issue> {
  const existingId = await ctx.state.get(companyScope(companyId, ROOM_KEY));
  if (typeof existingId === "string") {
    const existing = await ctx.issues.get(existingId, companyId);
    if (existing && existing.status !== "cancelled") return existing;
  }
  const issue = await ctx.issues.create({
    companyId,
    title: "Team room",
    description: TEAM_ROOM_DESCRIPTION,
    status: "todo",
    priority: "low",
    originKind: ORIGIN_TEAM_ROOM,
    originId: companyId,
  });
  await ctx.state.set(companyScope(companyId, ROOM_KEY), issue.id);
  return issue;
}

async function teamRoomId(ctx: PluginContext, companyId: string): Promise<string | null> {
  const value = await ctx.state.get(companyScope(companyId, ROOM_KEY));
  return typeof value === "string" ? value : null;
}

// ---------------------------------------------------------------------------
// Slack posting (bot token, one persona per agent)
// ---------------------------------------------------------------------------

export async function postToTeamChannel(
  ctx: PluginContext,
  config: CompanyOpsConfig,
  companyId: string,
  input: { text: string; username: string; threadTs?: string },
): Promise<string | null> {
  if (!config.slackTeamChannelId) return null;
  const token = await resolveSecret(ctx, config.slackBotToken, companyId, "slackBotToken");
  if (!token) return null;
  try {
    const response = await ctx.http.fetch("https://slack.com/api/chat.postMessage", {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        channel: config.slackTeamChannelId,
        text: input.text,
        username: input.username,
        icon_url: avatarUrl(config.agentAvatarUrl, input.username),
        thread_ts: input.threadTs,
        unfurl_links: false,
      }),
    });
    const body = (await response.json()) as { ok?: boolean; ts?: string; error?: string };
    if (!body.ok) {
      ctx.logger.warn("Slack chat.postMessage failed", { error: body.error });
      return null;
    }
    return body.ts ?? null;
  } catch (error) {
    ctx.logger.warn("Slack chat.postMessage failed", { error: String(error) });
    return null;
  }
}

// ---------------------------------------------------------------------------
// Waking teammates
// ---------------------------------------------------------------------------

async function wakeAgents(
  ctx: PluginContext,
  companyId: string,
  agentIds: string[],
  input: { author: string; body: string; room: Issue; fromSlack?: boolean },
) {
  for (const agentId of agentIds) {
    try {
      await ctx.agents.invoke(agentId, companyId, {
        reason: "team_room_mention",
        prompt: wakePrompt({
          author: input.author,
          body: input.body,
          teamRoomRef: input.room.identifier ?? input.room.id,
          fromSlack: input.fromSlack,
        }),
      });
    } catch (error) {
      ctx.logger.warn("Could not wake agent from Team room", { agentId, error: String(error) });
    }
  }
}

async function pauseThread(
  ctx: PluginContext,
  config: CompanyOpsConfig,
  companyId: string,
  room: Issue,
  guard: GuardState,
  reason: "chain" | "rate",
  agents: Agent[],
  authorAgentId: string,
): Promise<GuardState> {
  if (guard.pausedNoticeAt) return guard;
  const head = agents.find(isHeadAgent);
  const notice = pausedNotice(reason, head && head.id !== authorAgentId ? head.name : null);
  await ctx.issues.createComment(room.id, notice, companyId);
  await postToTeamChannel(ctx, config, companyId, { text: notice, username: "Team room" });
  if (head && head.id !== authorAgentId) {
    await wakeAgents(ctx, companyId, [head.id], { author: "Team room guard", body: notice, room });
  }
  return { ...guard, pausedNoticeAt: new Date().toISOString() };
}

/**
 * Handle a comment on the Team room issue: mirror it to Slack and wake the
 * teammates it addresses, within the loop limits.
 */
export async function handleTeamComment(ctx: PluginContext, event: PluginEvent): Promise<void> {
  const companyId = event.companyId;
  if (!companyId || event.entityType !== "issue") return;
  const config = await getConfig(ctx, companyId);
  if (!config.teamRoomEnabled) return;
  const roomId = await teamRoomId(ctx, companyId);
  if (!roomId || event.entityId !== roomId) return;
  const commentId = (event.payload as { commentId?: unknown } | null)?.commentId;
  if (typeof commentId !== "string") return;

  const comments = await ctx.issues.listComments(roomId, companyId);
  const comment = comments.find((entry) => entry.id === commentId);
  if (!comment || comment.body.includes(SLACK_ORIGIN_MARKER)) return;
  if (comment.authorType !== "agent" && comment.authorType !== "user") return; // plugin/system notices

  const room = await ctx.issues.get(roomId, companyId);
  if (!room) return;
  const agents = (await ctx.agents.list({ companyId })).filter((agent) => agent.status !== "terminated");
  let guard = await readGuard(ctx, companyId);

  if (comment.authorType === "user") {
    guard = onHumanPost(guard);
    const mentioned = findMentionedAgents(comment.body, agents);
    const head = agents.find(isHeadAgent);
    const targets = mentioned.length ? mentioned : head ? [head.id] : [];
    await postToTeamChannel(ctx, config, companyId, { text: toSlackText(comment.body), username: config.ceoDisplayName || "CEO" });
    await wakeAgents(ctx, companyId, targets, { author: config.ceoDisplayName || "CEO", body: comment.body, room });
    await writeGuard(ctx, companyId, guard);
    return;
  }

  const author = agents.find((agent) => agent.id === comment.authorAgentId);
  if (!author) return;
  const ts = await postToTeamChannel(ctx, config, companyId, { text: toSlackText(comment.body), username: author.name });
  if (ts) await rememberThread(ctx, companyId, ts, author.id);

  const mentioned = findMentionedAgents(comment.body, agents).filter((id) => id !== author.id);
  if (mentioned.length === 0) return;
  const decision = decideAgentWake(guard, author.id, {
    maxAgentChain: Math.max(1, Number(config.maxAgentChain) || 5),
    maxPostsPerAgentPerHour: Math.max(1, Number(config.maxPostsPerAgentPerHour) || 12),
  });
  if (decision.allowed) {
    await wakeAgents(ctx, companyId, mentioned, { author: author.name, body: comment.body, room });
    await writeGuard(ctx, companyId, decision.state);
    return;
  }
  guard = await pauseThread(ctx, config, companyId, room, decision.state, decision.reason, agents, author.id);
  await writeGuard(ctx, companyId, guard);
}

/**
 * A message in the Slack team channel: copy it into the Team room and, when it
 * comes from the CEO, wake the agents it addresses (or the agent whose thread
 * it replies to, or the Chief of Staff).
 */
export async function handleSlackMessage(ctx: PluginContext, companyId: string, event: SlackMessageEvent): Promise<void> {
  const config = await getConfig(ctx, companyId);
  if (!config.teamRoomEnabled || !isForwardableMessage(event, config.slackTeamChannelId)) return;
  const isCeo = !config.ceoSlackUserId || event.user === config.ceoSlackUserId;
  const authorName = isCeo ? config.ceoDisplayName || "CEO" : `Slack user ${event.user ?? "unknown"}`;
  const room = await ensureTeamRoom(ctx, companyId);
  const text = event.text!.trim();
  await ctx.issues.createComment(room.id, slackOriginComment(authorName, text), companyId);
  if (!isCeo) return;

  await writeGuard(ctx, companyId, onHumanPost(await readGuard(ctx, companyId)));
  const agents = (await ctx.agents.list({ companyId })).filter((agent) => agent.status !== "terminated");
  let targets = findMentionedAgents(text, agents);
  if (targets.length === 0 && event.thread_ts) {
    const threadAgent = (await readThreads(ctx, companyId)).find(([ts]) => ts === event.thread_ts)?.[1];
    if (threadAgent) targets = [threadAgent];
  }
  if (targets.length === 0) {
    const head = agents.find(isHeadAgent);
    if (head) targets = [head.id];
  }
  await wakeAgents(ctx, companyId, targets, { author: authorName, body: text, room, fromSlack: true });
}

// ---------------------------------------------------------------------------
// Socket Mode connections (one per company with Slack configured)
// ---------------------------------------------------------------------------

const sockets = new Map<string, SlackSocketModeClient>();

export async function ensureSlackSockets(ctx: PluginContext, deps?: Partial<SocketModeDeps>): Promise<number> {
  const companies = await ctx.companies.list({ limit: 200 });
  for (const company of companies) {
    const config = await getConfig(ctx, company.id);
    const wanted = config.teamRoomEnabled && Boolean(config.slackTeamChannelId) && hasSecret(config.slackAppToken) && hasSecret(config.slackBotToken);
    const existing = sockets.get(company.id);
    if (!wanted) {
      existing?.stop();
      sockets.delete(company.id);
      continue;
    }
    if (existing) continue;
    const appToken = await resolveSecret(ctx, config.slackAppToken, company.id, "slackAppToken");
    if (!appToken) continue;
    const client = new SlackSocketModeClient({
      appToken,
      onMessage: (event) => handleSlackMessage(ctx, company.id, event),
      deps: { logger: ctx.logger, ...deps },
    });
    sockets.set(company.id, client);
    await client.start();
  }
  return sockets.size;
}

export function stopSlackSockets() {
  for (const client of sockets.values()) client.stop();
  sockets.clear();
}
