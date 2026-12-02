import type { Agent, Issue } from "@paperclipai/plugin-sdk";

export interface BriefItem {
  issueId: string;
  identifier: string | null;
  title: string;
  status: Issue["status"];
}

export interface AgentBrief {
  agentId: string;
  name: string;
  title: string | null;
  role: string;
  isHead: boolean;
  done: BriefItem[];
  inProgress: BriefItem[];
  blocked: BriefItem[];
  next: BriefItem[];
  needsCeo: BriefItem[];
  /** One spoken paragraph a fast voice model can read as-is. */
  spoken: string;
}

export interface StandupBriefing {
  generatedAt: string;
  agents: AgentBrief[];
  needsCeo: Array<BriefItem & { agentName: string }>;
}

const MAX_ITEMS = 3;
const CEO_MARKERS = [/needs ceo/i, /^hire:/i, /approval/i, /\[ceo\]/i];

function toItem(issue: Issue): BriefItem {
  return { issueId: issue.id, identifier: issue.identifier, title: issue.title, status: issue.status };
}

function updatedAfter(issue: Issue, since: Date): boolean {
  const updated = new Date(issue.updatedAt as unknown as string);
  return !Number.isNaN(updated.getTime()) && updated.getTime() > since.getTime();
}

function needsCeo(issue: Issue): boolean {
  if (issue.status === "done" || issue.status === "cancelled") return false;
  if (issue.assigneeUserId) return true;
  return CEO_MARKERS.some((marker) => marker.test(issue.title));
}

function list(items: BriefItem[]): string {
  return items.slice(0, MAX_ITEMS).map((item) => item.title).join("; ");
}

export function spokenBrief(brief: Omit<AgentBrief, "spoken">): string {
  const parts: string[] = [];
  if (brief.done.length) parts.push(`Done: ${list(brief.done)}.`);
  if (brief.inProgress.length) parts.push(`Working on: ${list(brief.inProgress)}.`);
  if (brief.next.length) parts.push(`Next: ${list(brief.next)}.`);
  if (brief.blocked.length) parts.push(`Blocked: ${list(brief.blocked)}.`);
  if (brief.needsCeo.length) parts.push(`I need your decision on: ${list(brief.needsCeo)}.`);
  if (parts.length === 0) return "No updates since the last standup.";
  return parts.join(" ");
}

export function isHeadAgent(agent: Pick<Agent, "name" | "title" | "reportsTo">): boolean {
  const label = `${agent.name} ${agent.title ?? ""}`.toLowerCase();
  return label.includes("chief of staff") || label.includes("head agent");
}

/**
 * Build the standup briefing from the board. `issuesByAgent` holds each
 * agent's assigned issues; `since` is the previous standup time.
 */
export function buildBriefing(
  agents: Agent[],
  issuesByAgent: Map<string, Issue[]>,
  since: Date,
  now: Date = new Date(),
): StandupBriefing {
  const active = agents.filter((agent) => agent.status !== "terminated");
  const ordered = [...active].sort((a, b) => Number(isHeadAgent(b)) - Number(isHeadAgent(a)) || a.name.localeCompare(b.name));
  const briefs: AgentBrief[] = ordered.map((agent) => {
    const issues = issuesByAgent.get(agent.id) ?? [];
    const base = {
      agentId: agent.id,
      name: agent.name,
      title: agent.title,
      role: String(agent.role),
      isHead: isHeadAgent(agent),
      done: issues.filter((issue) => issue.status === "done" && updatedAfter(issue, since)).map(toItem),
      inProgress: issues.filter((issue) => issue.status === "in_progress" || issue.status === "in_review").map(toItem),
      blocked: issues.filter((issue) => issue.status === "blocked").map(toItem),
      next: issues.filter((issue) => issue.status === "todo").map(toItem),
      needsCeo: issues.filter(needsCeo).map(toItem),
    };
    return { ...base, spoken: spokenBrief(base) };
  });
  return {
    generatedAt: now.toISOString(),
    agents: briefs,
    needsCeo: briefs.flatMap((brief) => brief.needsCeo.map((item) => ({ ...item, agentName: brief.name }))),
  };
}

export function briefingMarkdown(briefing: StandupBriefing): string {
  const lines: string[] = [];
  if (briefing.needsCeo.length) {
    lines.push("## Needs CEO", ...briefing.needsCeo.map((item) => `- ${item.title} (${item.agentName})`), "");
  }
  for (const agent of briefing.agents) {
    lines.push(`## ${agent.name}${agent.title ? ` — ${agent.title}` : ""}`, agent.spoken, "");
  }
  return lines.join("\n").trim();
}
