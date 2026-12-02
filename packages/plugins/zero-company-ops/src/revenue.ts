import type { Agent } from "@paperclipai/plugin-sdk";

export interface RevenueEntry {
  id: string;
  recordedAt: string;
  /** Amount in minor units (paise, cents). */
  amountMinor: number;
  currency: string;
  source: string;
  note?: string;
  /** Agents credited for this revenue; split evenly. */
  agentIds: string[];
  recordedBy?: string;
}

export interface AgentEconomics {
  agentId: string;
  name: string;
  title: string | null;
  revenueMinor: number;
  costMinor: number;
  profitMinor: number;
}

export interface Scorecard {
  currency: string;
  monthToDateMinor: number;
  allTimeMinor: number;
  entriesThisMonth: number;
  agents: AgentEconomics[];
  totalAgentCostMinor: number;
  profitMonthToDateMinor: number;
  recent: RevenueEntry[];
}

export function parseRevenueInput(params: Record<string, unknown>, defaultCurrency: string): Omit<RevenueEntry, "id" | "recordedAt"> {
  const amount = Number(params.amount);
  if (!Number.isFinite(amount) || amount <= 0) throw new Error("amount must be a positive number");
  const source = typeof params.source === "string" ? params.source.trim() : "";
  if (!source) throw new Error("source is required (client, product or deal name)");
  const currency = typeof params.currency === "string" && params.currency.trim()
    ? params.currency.trim().toUpperCase()
    : defaultCurrency;
  const agentIds = Array.isArray(params.agentIds)
    ? params.agentIds.filter((id): id is string => typeof id === "string" && id.length > 0)
    : [];
  return {
    amountMinor: Math.round(amount * 100),
    currency,
    source,
    note: typeof params.note === "string" && params.note.trim() ? params.note.trim() : undefined,
    agentIds,
  };
}

function sameMonth(iso: string, now: Date): boolean {
  const date = new Date(iso);
  return date.getUTCFullYear() === now.getUTCFullYear() && date.getUTCMonth() === now.getUTCMonth();
}

/**
 * Revenue vs. cost per AI employee for the current month. Agent cost comes
 * from Paperclip's monthly spend (cents). Revenue and cost are only compared
 * when the ledger currency matches the cost currency (USD cents by default);
 * otherwise cost is reported but profit uses the ledger currency only.
 */
export function buildScorecard(
  ledger: RevenueEntry[],
  agents: Agent[],
  currency: string,
  now: Date = new Date(),
  costCurrency = "USD",
): Scorecard {
  const inCurrency = ledger.filter((entry) => entry.currency === currency);
  const month = inCurrency.filter((entry) => sameMonth(entry.recordedAt, now));
  const revenueByAgent = new Map<string, number>();
  for (const entry of month) {
    if (entry.agentIds.length === 0) continue;
    const share = entry.amountMinor / entry.agentIds.length;
    for (const agentId of entry.agentIds) {
      revenueByAgent.set(agentId, (revenueByAgent.get(agentId) ?? 0) + share);
    }
  }
  const comparable = currency === costCurrency;
  const economics = agents
    .filter((agent) => agent.status !== "terminated")
    .map((agent) => {
      const revenueMinor = Math.round(revenueByAgent.get(agent.id) ?? 0);
      const costMinor = agent.spentMonthlyCents ?? 0;
      return {
        agentId: agent.id,
        name: agent.name,
        title: agent.title,
        revenueMinor,
        costMinor,
        profitMinor: comparable ? revenueMinor - costMinor : revenueMinor,
      };
    })
    .sort((a, b) => b.profitMinor - a.profitMinor);
  const monthToDateMinor = month.reduce((sum, entry) => sum + entry.amountMinor, 0);
  const totalAgentCostMinor = economics.reduce((sum, agent) => sum + agent.costMinor, 0);
  return {
    currency,
    monthToDateMinor,
    allTimeMinor: inCurrency.reduce((sum, entry) => sum + entry.amountMinor, 0),
    entriesThisMonth: month.length,
    agents: economics,
    totalAgentCostMinor,
    profitMonthToDateMinor: comparable ? monthToDateMinor - totalAgentCostMinor : monthToDateMinor,
    recent: [...ledger].sort((a, b) => b.recordedAt.localeCompare(a.recordedAt)).slice(0, 10),
  };
}

export function formatMoney(minor: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency }).format(minor / 100);
  } catch {
    return `${(minor / 100).toFixed(2)} ${currency}`;
  }
}
