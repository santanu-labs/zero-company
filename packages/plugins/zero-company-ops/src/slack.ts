import type { StandupBriefing } from "./briefing.js";
import type { RevenueEntry } from "./revenue.js";
import { formatMoney } from "./revenue.js";

export interface SlackMessage {
  text: string;
}

export function standupStartedMessage(input: {
  companyName: string;
  slot: string;
  joinUrl: string | null;
  briefing: StandupBriefing;
}): SlackMessage {
  const lines = [`:studio_microphone: *${input.companyName}* ${input.slot} standup is starting.`];
  if (input.joinUrl) lines.push(`<${input.joinUrl}|Join the meeting>`);
  if (input.briefing.needsCeo.length) {
    lines.push("*Needs CEO:*", ...input.briefing.needsCeo.slice(0, 8).map((item) => `• ${item.title} (${item.agentName})`));
  }
  const updates = input.briefing.agents.filter((agent) => agent.spoken !== "No updates since the last standup.");
  if (updates.length) {
    lines.push("*Updates:*", ...updates.slice(0, 12).map((agent) => `• *${agent.name}*: ${agent.spoken}`));
  }
  return { text: lines.join("\n") };
}

export function minutesMessage(input: {
  companyName: string;
  slot: string;
  summary: string;
  decisions: Array<{ title: string; assigneeName?: string | null; identifier?: string | null }>;
}): SlackMessage {
  const lines = [`:memo: *${input.companyName}* ${input.slot} standup minutes`, input.summary];
  if (input.decisions.length) {
    lines.push(
      "*Decisions and new tasks:*",
      ...input.decisions.map((d) => `• ${d.identifier ? `${d.identifier} ` : ""}${d.title}${d.assigneeName ? ` → ${d.assigneeName}` : ""}`),
    );
  }
  return { text: lines.join("\n") };
}

export function revenueMessage(companyName: string, entry: RevenueEntry, agentNames: string[]): SlackMessage {
  const credit = agentNames.length ? ` Credit: ${agentNames.join(", ")}.` : "";
  return {
    text: `:moneybag: *${companyName}* new revenue: ${formatMoney(entry.amountMinor, entry.currency)} from ${entry.source}.${credit}`,
  };
}
