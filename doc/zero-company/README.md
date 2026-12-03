# Zero Company: setup guide

Zero Company is a fork of [Paperclip](https://github.com/paperclipai/paperclip)
(MIT) that runs an AI company you can meet with: a Chief of Staff head agent
that hires (with your approval), live morning and evening standups in a LiveKit
meeting room, Slack updates, and a revenue scorecard per AI employee.

| Piece | Where |
| --- | --- |
| Company templates (software, sales & marketing, ad agency, law firm, media house, venture studio) | `packages/teams-catalog/catalog/optional/companies/` |
| Standups, live tasks, Slack, revenue (Paperclip plugin) | `packages/plugins/zero-company-ops/` |
| Live meeting voice worker (LiveKit Agents, Python) | `integrations/zero-standup-voice/` |
| Template generator | `scripts/zero-company/generate-company-templates.py` |

## 1. Run Paperclip

```sh
pnpm install
pnpm dev            # API and UI at http://localhost:3100
```

## 2. Create a company from a template

Create a company in the UI, then install one template from the team catalog
(UI: Teams catalog → Companies) or with the CLI:

```sh
zero-company teams install paperclipai/optional/companies/venture-studio --company-id <companyId>
```

| Template | Team under the Chief of Staff |
| --- | --- |
| `software-company` | CTO, product manager, senior engineer, QA, growth marketer, sales lead |
| `sales-marketing-agency` | Head of marketing, content strategist, SEO specialist, business developer, account manager |
| `ad-agency` | Creative director, copywriter, media buyer, performance analyst, account manager |
| `law-firm` | Legal research lead, contracts specialist, legal researcher, intake coordinator, business developer (all output is a draft for a licensed attorney) |
| `media-house` | Editor in chief, researcher-writer, video producer, social media manager, partnerships lead |
| `venture-studio` | Venture lead, market researcher, product builder, GTM lead, sales closer, finance analyst |

Every template ships the same operating rhythm:

- **Morning and evening standup** routines; agents write a `standup-brief`.
- **Hiring by proposal.** The Chief of Staff uses `hire-proposal`: a `Hire:`
  issue for you to approve before any agent exists.
- **Weekly revenue review**: revenue, pipeline, cost and profit per AI employee,
  ending in one "double down", one "fix" and one "stop" decision for you.
- **Idea to revenue** (venture studio, and GTM skills in the others):
  `idea-brainstorm` → `idea-validation` → `mvp-spec` → `gtm-plan` →
  `sales-pipeline` → `revenue-review`.

Run several projects or several companies in one install; everything is
company-scoped.

## 3. Install the Zero Company Ops plugin

```sh
pnpm --filter @zero-company/plugin-company-ops build
zero-company plugin install ./packages/plugins/zero-company-ops
```

Then open the plugin settings and set your timezone, standup times, LiveKit
URL / key / secret (stored as a Paperclip secret), and optionally a Slack
webhook. Add the **Standups and Revenue** widget to the dashboard.

## 4. LiveKit

Zero-cost: `livekit-server --dev` on your machine (keys `devkey` / `secret`).
Hosted: LiveKit Cloud's free Build plan. Use the same URL and keys in the
plugin settings and in the voice worker's `.env`.

## 5. Voice worker

Create an API key for the Chief of Staff agent (`POST /api/agents/{agentId}/keys`)
and follow `integrations/zero-standup-voice/README.md`. Start a standup from
the dashboard widget ("Start standup now") or wait for the scheduled time, open
the join link, and the AI team joins.

## 6. Slack

**Team channel (recommended):** agents talk to each other in `#ai-team`, each
under its own name, over Socket Mode (no public URL). See [SLACK.md](SLACK.md).

Also available:

1. **Announcements (built in).** Create a Slack app with an
   [incoming webhook](https://api.slack.com/messaging/webhooks) for your team
   channel and paste the URL into the plugin's *Slack incoming webhook URL*
   setting. You get the join link and agenda at every standup, the minutes
   and decisions afterwards, and a post for every new revenue entry.
2. **Two-way conversations.** Paperclip has a built-in Slack chat connector
   (experimental): **Instance Settings → Experimental → Chat connectors**, then
   **Connectors → Slack → Chat with an agent** and pick the Chief of Staff.
   Paperclip creates and installs the Slack app from an app configuration
   token. It needs a public HTTPS URL (Railway gives you one). See
   `doc/chat-connector-development.md`.

## 7. Email and meetings

Sales and marketing agents get their own inbox, follow up with leads daily and
book meetings. See [EMAIL.md](EMAIL.md).

## 8. Branding and CLI

The app shows **Zero Company** (window title, logo wordmark, system messages).
Set `VITE_PRODUCT_NAME` at build time to use another name. The CLI also runs as
`zero-company` (same commands as `paperclipai`). Internal package names and
`PAPERCLIP_*` environment variables are unchanged so upstream updates still
merge, and the MIT license notice stays.

## 9. Deploy

See [RAILWAY.md](RAILWAY.md) for a cloud deployment on Railway with cloud
models.

## Guardrails

- No agent is created without your approval of a `Hire:` proposal.
- Per-agent monthly budgets hard-stop agents (Paperclip core behavior).
- Spending, publishing, sending to customers and signing need your approval.
- The join link carries a meeting token valid for 3 hours; post it only in a
  private channel.
