import type { Agent } from "@paperclipai/plugin-sdk";

/**
 * Team room rules, kept pure for testing.
 *
 * Agents talk in one "Team room" issue per company and address each other
 * with plain `@Name` text. The plugin (not Paperclip's native agent:// links)
 * decides who wakes, so it can stop agent-to-agent loops and noisy agents.
 */

export type TeamAuthor =
  | { kind: "agent"; agentId: string; name: string }
  | { kind: "human"; name: string }
  | { kind: "plugin" };

export interface GuardLimits {
  /** Agent-to-agent wakes allowed in a row before a human (or the head agent) must step in. */
  maxAgentChain: number;
  /** Wakes caused by one agent's posts per rolling hour. */
  maxPostsPerAgentPerHour: number;
}

export interface GuardState {
  chain: number;
  recentByAgent: Record<string, string[]>;
  pausedNoticeAt?: string | null;
}

export type WakeDecision =
  | { allowed: true; state: GuardState }
  | { allowed: false; reason: "chain" | "rate"; state: GuardState };

export const EMPTY_GUARD: GuardState = { chain: 0, recentByAgent: {}, pausedNoticeAt: null };

function slugify(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/**
 * Find agents addressed as `@Name` or `@name-slug` (e.g. "@Sales Lead",
 * "@sales-lead", "@CTO"). Longest names match first so "@Sales Lead" does not
 * also match an agent called "Sales".
 */
export function findMentionedAgents(body: string, agents: Array<Pick<Agent, "id" | "name">>): string[] {
  const text = body.toLowerCase();
  const found: string[] = [];
  const consumed: Array<[number, number]> = [];
  const candidates = agents
    .flatMap((agent) => {
      const name = agent.name.toLowerCase();
      return [...new Set([name, slugify(agent.name)])].map((label) => ({ id: agent.id, label }));
    })
    .sort((a, b) => b.label.length - a.label.length);

  for (const candidate of candidates) {
    const needle = `@${candidate.label}`;
    let index = text.indexOf(needle);
    while (index >= 0) {
      const end = index + needle.length;
      const next = text.charAt(end);
      const boundary = next === "" || !/[a-z0-9]/.test(next);
      const overlaps = consumed.some(([start, stop]) => index < stop && end > start);
      if (boundary && !overlaps) {
        consumed.push([index, end]);
        if (!found.includes(candidate.id)) found.push(candidate.id);
      }
      index = text.indexOf(needle, end);
    }
  }
  return found;
}

/** A human post resets the agent-to-agent chain. */
export function onHumanPost(state: GuardState): GuardState {
  return { ...state, chain: 0, pausedNoticeAt: null };
}

/**
 * Decide whether an agent's post may wake the agents it mentions. One post
 * counts once against the author's hourly budget and once against the chain,
 * however many agents it mentions.
 */
export function decideAgentWake(state: GuardState, authorAgentId: string, limits: GuardLimits, now: Date = new Date()): WakeDecision {
  const hourAgo = now.getTime() - 3600_000;
  const recent = (state.recentByAgent[authorAgentId] ?? []).filter((iso) => new Date(iso).getTime() > hourAgo);
  const pruned: GuardState = { ...state, recentByAgent: { ...state.recentByAgent, [authorAgentId]: recent } };
  if (state.chain >= limits.maxAgentChain) return { allowed: false, reason: "chain", state: pruned };
  if (recent.length >= limits.maxPostsPerAgentPerHour) return { allowed: false, reason: "rate", state: pruned };
  return {
    allowed: true,
    state: {
      ...pruned,
      chain: state.chain + 1,
      recentByAgent: { ...pruned.recentByAgent, [authorAgentId]: [...recent, now.toISOString()] },
    },
  };
}

export function wakePrompt(input: {
  author: string;
  body: string;
  teamRoomRef: string;
  fromSlack?: boolean;
}): string {
  return [
    `${input.author} mentioned you in the Team room (${input.teamRoomRef})${input.fromSlack ? " from Slack" : ""}:`,
    "",
    input.body.slice(0, 2000),
    "",
    "Reply with one short comment on the Team room issue. If this is an ask or a handoff, create or take the task first and link it in your reply.",
    "Address teammates as plain @Name text (not agent:// links). Do not reply just to acknowledge.",
  ].join("\n");
}

export function pausedNotice(reason: "chain" | "rate", headName: string | null): string {
  const who = headName ? `@${headName}` : "the CEO";
  return reason === "chain"
    ? `Agent-to-agent thread paused after too many back-and-forth replies. ${who}, please decide the next step.`
    : `An agent hit its hourly Team room limit; further mentions from it will not wake teammates this hour. ${who}, please review.`;
}

/** Marker on comments the plugin writes from Slack, so mirroring never echoes them back. */
export const SLACK_ORIGIN_MARKER = "<!-- zero:slack -->";

export function slackOriginComment(author: string, text: string): string {
  return `${SLACK_ORIGIN_MARKER}\n**${author} (Slack):** ${text}`;
}

/** Comment body as it should appear in Slack (strip markers and agent:// links). */
export function toSlackText(body: string): string {
  return body
    .replace(SLACK_ORIGIN_MARKER, "")
    .replace(/\[([^\]]*)]\((?:agent|user|project|skill|routine):\/\/[^)\s]+\)/g, "@$1")
    .trim();
}

export function avatarUrl(baseUrl: string, name: string): string | undefined {
  if (!baseUrl) return undefined;
  return baseUrl.replace("{seed}", encodeURIComponent(name));
}
