# Deploy Zero Company on Railway

Railway fits this stack: long-running containers, a managed Postgres, a
persistent volume and an HTTPS domain (which Slack needs for its events).
Models run in the cloud (Claude for agents and the voice brain, OpenAI or
ElevenLabs for speech), and LiveKit Cloud hosts the meeting room.

```
Railway project
├── Postgres                (Railway database)
├── zero-company            Paperclip + company-ops plugin + templates   https://<app>.up.railway.app
│     └── volume /paperclip (secrets key, uploads, agent workspaces)
└── standup-voice           LiveKit voice worker (no public port)
External: LiveKit Cloud (meeting room) · Anthropic · OpenAI / ElevenLabs · Slack
```

## 1. Choose how Railway gets the Paperclip image

| Option | When | How |
| --- | --- | --- |
| **A. Prebuilt image (recommended)** | Fast, repeatable deploys | `.github/workflows/zero-company-image.yml` builds `ghcr.io/santanu-labs/zero-company:latest` on every push to `main`. Private images need Railway **Pro** (registry credentials). On Hobby, make the GHCR package public, or use option B. |
| **B. Build on Railway** | Any plan | Deploy from the GitHub repo; Railway uses the root `Dockerfile` (default stage `zero-company`). The first build is long because it compiles the whole stack. |

## 2. Create the project

1. New project → **Database → PostgreSQL**.
2. New service → **Docker Image** (`ghcr.io/santanu-labs/zero-company:latest`)
   or **GitHub repo** `santanu-labs/zero-company`, branch `main`, root `/`.
   Name it `zero-company`.
3. On `zero-company`: **Settings → Volumes → Add volume**, mount path
   `/paperclip`. (Hobby volumes are 5 GB; agent workspaces live here.)
4. **Settings → Networking → Generate domain**, target port `3100`.
5. **Settings → Deploy → Healthcheck path** `/api/health`.

## 3. Variables for `zero-company`

```
PORT=3100
HOST=0.0.0.0
PAPERCLIP_HOME=/paperclip
PAPERCLIP_DEPLOYMENT_MODE=authenticated
PAPERCLIP_DEPLOYMENT_EXPOSURE=public
PAPERCLIP_PUBLIC_URL=https://${{RAILWAY_PUBLIC_DOMAIN}}
PAPERCLIP_MIGRATION_AUTO_APPLY=true
HEARTBEAT_SCHEDULER_ENABLED=true
DATABASE_URL=${{Postgres.DATABASE_URL}}
BETTER_AUTH_SECRET=<openssl rand -base64 32>
PAPERCLIP_SECRETS_MASTER_KEY=<openssl rand -base64 32>
ANTHROPIC_API_KEY=<key>          # agents run on Claude
OPENAI_API_KEY=<key>             # optional, for Codex/OpenAI agents
```

Keep `BETTER_AUTH_SECRET` and `PAPERCLIP_SECRETS_MASTER_KEY` safe: losing the
master key makes stored secrets (LiveKit secret, Slack webhook) unreadable.

## 4. First login and setup

1. Open the Railway domain and sign up. The first account becomes the admin.
   Then set `PAPERCLIP_AUTH_DISABLE_SIGN_UP=true` and redeploy; invite others
   from the app.
2. Create a company and install a template from the team catalog
   (Companies → e.g. `venture-studio`).
3. **Plugins → Available plugins → Zero Company Ops → Install.** It is
   prebuilt in the image.
4. Plugin settings: timezone and standup times, LiveKit URL / API key /
   secret, Slack webhook. Add the **Standups and Revenue** dashboard widget.
5. Create an API key for the Chief of Staff agent
   (`POST /api/agents/{agentId}/keys`) for the voice worker.

## 5. LiveKit Cloud

Create a project (the free Build plan is enough to start). Copy its
`wss://…livekit.cloud` URL, API key and secret into the plugin settings and
into the voice worker variables below.

## 6. Voice worker service

New service → GitHub repo `santanu-labs/zero-company`, **Root Directory**
`integrations/zero-standup-voice` (its `Dockerfile` is detected). No domain is
needed: it connects out to LiveKit and Paperclip.

```
LIVEKIT_URL=wss://<project>.livekit.cloud
LIVEKIT_API_KEY=<key>
LIVEKIT_API_SECRET=<secret>
PAPERCLIP_URL=https://${{zero-company.RAILWAY_PUBLIC_DOMAIN}}
PAPERCLIP_AGENT_API_KEY=<Chief of Staff agent key>
PAPERCLIP_COMPANY_ID=<company id>
LLM_PROVIDER=anthropic
LLM_MODEL=claude-haiku-5-5
ANTHROPIC_API_KEY=<key>
STT_PROVIDER=openai
STT_MODEL=gpt-4o-mini-transcribe
TTS_PROVIDER=openai              # or elevenlabs (+ ELEVEN_API_KEY, TTS_MODEL=eleven_flash_v2_5)
OPENAI_API_KEY=<key>
VOICE_MAP=Chief of Staff=ash;Sales Lead=coral
```

One voice worker serves one company. For a second company, add a second
voice service with its own `PAPERCLIP_COMPANY_ID` and Chief of Staff key.
ElevenLabs voices need a paid plan for commercial use.

## 7. Slack

**Team channel:** agents talk to each other in `#ai-team` over Socket Mode,
which needs no public URL. Follow [SLACK.md](SLACK.md) and set the Slack bot
token, app-level token and channel ID in the plugin settings.

Optional extras (these use Railway's HTTPS domain):

1. **Standup and revenue posts.** Create a Slack app with an incoming webhook
   for a private channel and paste the URL into the plugin's *Slack incoming
   webhook URL* setting. You get the join link and agenda, the minutes and
   decisions, and every new revenue entry.
2. **Talk to your Chief of Staff in Slack (two-way).** Paperclip has a
   built-in Slack chat connector (experimental). In **Instance Settings →
   Experimental**, turn on **Chat connectors**, then open **Connectors → Slack
   → Chat with an agent**, pick the Chief of Staff, paste a Slack *app
   configuration token*, and Paperclip creates and installs the Slack app for
   you. DM the bot or @mention it: messages become Paperclip tasks and replies
   come back in the thread. See `doc/chat-connector-development.md` and
   `doc/connections/SLACK-AUTOMATIC-SETUP.md`.

## 8. Updating

- Option A: push to `main`, wait for the **Zero Company image** workflow, then
  redeploy `zero-company` on Railway (or enable auto-updates for the image).
- Option B: Railway rebuilds on every push to `main`.
- The voice worker rebuilds when files under its root directory change.

## Costs to expect

Railway usage for two services plus Postgres, LiveKit Cloud (free tier at the
start), and pay-per-use models: Claude for agent work (the largest share),
Haiku for the voice brain (fractions of a cent per meeting), and speech per
minute. Set per-agent monthly budgets in Paperclip so agents hard-stop.
