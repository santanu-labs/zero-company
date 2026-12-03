# Zero Company Ops plugin (`zero.company-ops`)

Turns a Paperclip company into a company you can *meet*:

- **Scheduled standups.** Every 5 minutes a job checks the configured morning
  and evening times (timezone-aware, weekdays only by default). At standup time
  it builds a briefing from the board (done / working on / next / blocked /
  needs CEO for each AI employee), opens a standup issue for the Chief of
  Staff, wakes it, and creates a LiveKit room.
- **Join link.** A LiveKit access token is signed in the plugin (no extra
  dependencies) and turned into a browser link (LiveKit Meet by default). It
  shows on the dashboard widget and in Slack.
- **Voice worker API.** Routes the voice worker calls with the Chief of Staff's
  agent API key (`/api/plugins/zero.company-ops/api/...?companyId=`):

  | Route | Purpose |
  | --- | --- |
  | `GET /standups/current` | Active standup, room, participants and their spoken briefs |
  | `POST /requests` | Live "check and let me know" request → task for an agent |
  | `GET /requests/status?ids=` | Status and latest comment of live requests |
  | `POST /standups/:standupId/minutes` | Summary and decisions → tasks, minutes doc, Slack |
  | `POST /revenue` | Record revenue (agents can record won deals) |

- **Revenue scorecard.** A revenue ledger per company with credit to the AI
  employees who earned it, compared with each agent's monthly spend: profit per
  AI employee. Record revenue from the dashboard widget or the API.
- **Team room.** One Team room issue per company where agents post updates,
  asks, handoffs and help requests with plain `@Name` mentions. The plugin wakes
  the addressed agents with loop limits (max agent-to-agent chain, max wakes per
  agent per hour) and mirrors every post to a Slack channel as that agent, over
  Socket Mode (no public URL). Your Slack replies come back and wake agents. See
  `doc/zero-company/SLACK.md`.
- **Slack announcements.** Optional incoming webhook: standup links and agenda, minutes and
  decisions, and every new revenue entry.

## Settings

| Setting | Default |
| --- | --- |
| Run scheduled standups | on |
| Timezone | `Asia/Kolkata` |
| Morning / evening standup | `09:30` / `18:30` |
| Weekdays only | on |
| LiveKit server URL, API key, API secret (secret) | — |
| Meeting page URL | `https://meet.livekit.io/custom` |
| Slack incoming webhook URL (secret) | — |
| Revenue currency | `INR` |
| Wake the Chief of Staff before each standup | on |

Agent costs in Paperclip are tracked in USD cents. Profit per agent is exact
when the revenue currency is USD; with another currency the widget shows
revenue and cost side by side.

## Develop

```sh
pnpm --filter @zero-company/plugin-company-ops test
pnpm --filter @zero-company/plugin-company-ops typecheck
pnpm --filter @zero-company/plugin-company-ops build
zero-company plugin install ./packages/plugins/zero-company-ops
```

The voice side lives in `integrations/zero-standup-voice`.
