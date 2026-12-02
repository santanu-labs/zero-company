import { useState, type CSSProperties } from "react";
import { usePluginAction, usePluginData, type PluginWidgetProps } from "@paperclipai/plugin-sdk/ui";

interface Overview {
  setup: {
    livekit: boolean;
    slack: boolean;
    timezone: string;
    morningTime: string;
    eveningTime: string;
    standupsEnabled: boolean;
  };
  latestStandup: {
    id: string;
    slot: string;
    localDate: string;
    issueIdentifier: string | null;
    active: boolean;
    needsCeo: Array<{ title: string; agentName: string }>;
  } | null;
  joinUrl: string | null;
  scorecard: {
    currency: string;
    monthToDateMinor: number;
    allTimeMinor: number;
    totalAgentCostMinor: number;
    profitMonthToDateMinor: number;
    agents: Array<{ agentId: string; name: string; revenueMinor: number; costMinor: number; profitMinor: number }>;
  };
  agents: Array<{ id: string; name: string }>;
  teamRoom: { issueId: string | null; slack: boolean } | null;
}

const muted: CSSProperties = { color: "var(--muted-foreground, #888)", fontSize: 12 };
const row: CSSProperties = { display: "flex", justifyContent: "space-between", gap: 8, fontSize: 13 };
const button: CSSProperties = {
  border: "1px solid var(--border, #444)",
  borderRadius: 6,
  padding: "4px 10px",
  background: "transparent",
  color: "inherit",
  cursor: "pointer",
};

function money(minor: number, currency: string) {
  try {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 0 }).format(minor / 100);
  } catch {
    return `${Math.round(minor / 100)} ${currency}`;
  }
}

export function CompanyScorecardWidget({ context }: PluginWidgetProps) {
  const companyId = context.companyId;
  const { data, loading, error, refresh } = usePluginData<Overview>("overview", { companyId });
  const startStandup = usePluginAction("start-standup");
  const recordRevenue = usePluginAction("record-revenue");
  const openTeamRoom = usePluginAction("open-team-room");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [source, setSource] = useState("");
  const [agentId, setAgentId] = useState("");

  if (!companyId) return <div style={muted}>Open a company to see standups and revenue.</div>;
  if (loading) return <div style={muted}>Loading…</div>;
  if (error || !data) return <div style={muted}>Could not load: {error?.message}</div>;

  const { scorecard, latestStandup, setup } = data;

  async function onStart() {
    setBusy(true);
    setMessage(null);
    try {
      const result = (await startStandup({ companyId })) as { joinUrl: string | null };
      if (result.joinUrl) window.open(result.joinUrl, "_blank", "noopener");
      else setMessage("Standup created. Add LiveKit settings to get a meeting link.");
      refresh();
    } catch (err) {
      setMessage((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function onRecord() {
    setBusy(true);
    setMessage(null);
    try {
      await recordRevenue({ companyId, amount: Number(amount), source, agentIds: agentId ? [agentId] : [] });
      setAmount("");
      setSource("");
      setMessage("Revenue recorded.");
      refresh();
    } catch (err) {
      setMessage((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Standups and revenue" style={{ display: "grid", gap: 12 }}>
      <div style={{ display: "grid", gap: 6 }}>
        <strong>Standups</strong>
        <div style={muted}>
          {setup.standupsEnabled ? `${setup.morningTime} and ${setup.eveningTime} (${setup.timezone})` : "Scheduled standups are off"}
          {" · "}LiveKit {setup.livekit ? "connected" : "not set up"} · Slack {setup.slack ? "connected" : "not set up"}
        </div>
        {latestStandup ? (
          <div style={row}>
            <span>
              {latestStandup.slot} {latestStandup.localDate} {latestStandup.issueIdentifier ?? ""}
              {latestStandup.active ? " · live now" : " · ended"}
            </span>
            {data.joinUrl ? <a href={data.joinUrl} target="_blank" rel="noopener">Join</a> : null}
          </div>
        ) : (
          <div style={muted}>No standups yet.</div>
        )}
        {latestStandup?.needsCeo.length ? (
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
            {latestStandup.needsCeo.slice(0, 5).map((item) => (
              <li key={`${item.agentName}-${item.title}`}>{item.title} <span style={muted}>({item.agentName})</span></li>
            ))}
          </ul>
        ) : null}
        <div>
          <button type="button" style={button} disabled={busy} onClick={onStart}>Start standup now</button>
        </div>
      </div>

      <div style={{ display: "grid", gap: 6 }}>
        <strong>Revenue this month: {money(scorecard.monthToDateMinor, scorecard.currency)}</strong>
        <div style={muted}>
          All time {money(scorecard.allTimeMinor, scorecard.currency)} · AI team cost {money(scorecard.totalAgentCostMinor, "USD")}
        </div>
        {scorecard.agents.slice(0, 6).map((agent) => (
          <div key={agent.agentId} style={row}>
            <span>{agent.name}</span>
            <span style={muted}>
              earned {money(agent.revenueMinor, scorecard.currency)} · cost {money(agent.costMinor, "USD")}
            </span>
          </div>
        ))}
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <input aria-label="Amount" placeholder="Amount" value={amount} onChange={(e) => setAmount(e.target.value)} style={{ width: 90 }} />
          <input aria-label="Source" placeholder="Client or deal" value={source} onChange={(e) => setSource(e.target.value)} />
          <select aria-label="Credit agent" value={agentId} onChange={(e) => setAgentId(e.target.value)}>
            <option value="">No agent credit</option>
            {data.agents.map((agent) => <option key={agent.id} value={agent.id}>{agent.name}</option>)}
          </select>
          <button type="button" style={button} disabled={busy || !amount || !source} onClick={onRecord}>Record revenue</button>
        </div>
      </div>
      {data.teamRoom ? (
        <div style={{ display: "grid", gap: 6 }}>
          <strong>Team room</strong>
          <div style={muted}>
            Agents talk here with plain @Name mentions · Slack {data.teamRoom.slack ? "mirrored (Socket Mode)" : "not set up"}
          </div>
          <div>
            <button
              type="button"
              style={button}
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  const room = (await openTeamRoom({ companyId })) as { identifier: string | null };
                  setMessage(`Team room is ${room.identifier ?? "ready"}.`);
                  refresh();
                } catch (err) {
                  setMessage((err as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {data.teamRoom.issueId ? "Show team room" : "Create team room"}
            </button>
          </div>
        </div>
      ) : null}
      {message ? <div style={muted}>{message}</div> : null}
    </section>
  );
}
