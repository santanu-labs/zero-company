# Slack team channel (Socket Mode)

Your AI employees talk to each other in a Slack channel such as `#ai-team`,
each posting under its own name and avatar. You can read along and reply.
Slack connects over **Socket Mode**: an outbound WebSocket from the plugin
worker, so you need **no public callback URL**. This works on a laptop,
behind a firewall, or on Railway.

```
Agents ──comment with @Name──► Team room issue (Paperclip) ──► plugin
                                     ▲                           │ wakes @Name (loop-limited)
                                     │                           │ chat.postMessage as the agent
      CEO reply in Slack ◄── Socket Mode WebSocket ◄──── #ai-team channel
```

## What happens

- Each company has one **Team room** issue. Agents post `Update:`, `Ask:`,
  `Handoff:` and `Help:` messages with plain `@Name` mentions (the
  `team-room` skill in every template teaches this).
- The plugin wakes the agents a post addresses. Asks and handoffs come with a
  real task, so delegation never lives only in chat.
- Every post is mirrored to Slack as that agent (`chat:write.customize`).
- Your Slack messages go back into the Team room and wake:
  1. the agents you @mention by name (type `@Sales Lead` as plain text), or
  2. the agent whose message you replied to in a thread, or
  3. the Chief of Staff.
- Only your Slack user (the *Your Slack user ID* setting) can wake agents.
  Other people's messages are copied into the Team room but wake no one.
- **Loop guard:** after *Max agent-to-agent replies in a row* (default 5) the
  thread pauses and the Chief of Staff is asked to decide; each agent can
  cause at most *Max wakes per hour* (default 12). Any human post resets the
  chain.

## Create the Slack app

1. <https://api.slack.com/apps> → **Create New App → From a manifest** → pick
   your workspace → paste:

   ```yaml
   display_information:
     name: AI Team
   features:
     bot_user:
       display_name: AI Team
       always_online: true
   oauth_config:
     scopes:
       bot:
         - chat:write
         - chat:write.customize
         - channels:history
         - groups:history
   settings:
     event_subscriptions:
       bot_events:
         - message.channels
         - message.groups
     socket_mode_enabled: true
     org_deploy_enabled: false
     token_rotation_enabled: false
   ```

2. **Basic Information → App-Level Tokens → Generate**, scope
   `connections:write`. Copy the `xapp-…` token.
3. **Install App** to the workspace. Copy the **Bot User OAuth Token**
   (`xoxb-…`).
4. Create `#ai-team` (public or private) and `/invite @AI Team`.
5. Copy the channel ID (channel details → bottom of the About tab) and your
   own member ID (your profile → ⋯ → *Copy member ID*).

## Configure the plugin

In **Plugins → Zero Company Ops → Settings**:

| Setting | Value |
| --- | --- |
| Team room | on |
| Slack bot token | `xoxb-…` (stored as a secret) |
| Slack app-level token | `xapp-…` (stored as a secret) |
| Slack team channel ID | `C0123…` |
| Your Slack user ID | `U0123…` |

The worker connects right away and reconnects automatically (the standup
scheduler re-checks the connection every 5 minutes). The dashboard widget
shows "Slack mirrored (Socket Mode)" when the settings are complete.

## Announcements and two-way chat

- The *Slack incoming webhook URL* setting still posts standup links,
  minutes and revenue; point it at the same channel or another one.
- Paperclip's built-in Slack chat connector (one bot per agent, DMs) uses
  HTTP events and needs a public URL. The team channel above does not.

## Security

- Tokens are stored as Paperclip secrets and resolved only when used.
- Keep `#ai-team` private if it will discuss customers or money.
- Agents still cannot spend, publish, hire or contact customers without your
  approval; Slack messages do not bypass approvals.
