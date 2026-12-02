import type { PaperclipPluginManifestV1 } from "@paperclipai/plugin-sdk";

export const PLUGIN_ID = "zero.company-ops";
export const PLUGIN_VERSION = "0.1.0";
export const STANDUP_TICK_JOB = "standup-tick";
export const DASHBOARD_WIDGET_SLOT_ID = "zero-company-scorecard";
export const DASHBOARD_WIDGET_EXPORT_NAME = "CompanyScorecardWidget";

export interface CompanyOpsConfig {
  standupsEnabled: boolean;
  timezone: string;
  morningTime: string;
  eveningTime: string;
  weekdaysOnly: boolean;
  livekitUrl: string;
  livekitApiKey: string;
  livekitApiSecret: unknown;
  meetingBaseUrl: string;
  ceoDisplayName: string;
  slackWebhookUrl: unknown;
  currency: string;
  wakeHeadAgent: boolean;
  teamRoomEnabled: boolean;
  maxAgentChain: number;
  maxPostsPerAgentPerHour: number;
  slackBotToken: unknown;
  slackAppToken: unknown;
  slackTeamChannelId: string;
  ceoSlackUserId: string;
  agentAvatarUrl: string;
}

export const DEFAULT_CONFIG: CompanyOpsConfig = {
  standupsEnabled: true,
  timezone: "Asia/Kolkata",
  morningTime: "09:30",
  eveningTime: "18:30",
  weekdaysOnly: true,
  livekitUrl: "",
  livekitApiKey: "",
  livekitApiSecret: "",
  meetingBaseUrl: "https://meet.livekit.io/custom",
  ceoDisplayName: "CEO",
  slackWebhookUrl: "",
  currency: "INR",
  wakeHeadAgent: true,
  teamRoomEnabled: true,
  maxAgentChain: 5,
  maxPostsPerAgentPerHour: 12,
  slackBotToken: "",
  slackAppToken: "",
  slackTeamChannelId: "",
  ceoSlackUserId: "",
  agentAvatarUrl: "https://api.dicebear.com/9.x/bottts/png?seed={seed}",
};

const companyQuery = { from: "query", key: "companyId" } as const;

const manifest: PaperclipPluginManifestV1 = {
  id: PLUGIN_ID,
  apiVersion: 1,
  version: PLUGIN_VERSION,
  displayName: "Zero Company Ops",
  description:
    "Live morning and evening standups with your AI employees in a LiveKit meeting room, Slack updates, live 'check and tell me' task requests, and a revenue scorecard with profit per AI employee.",
  author: "Zero Company",
  categories: ["automation", "ui"],
  capabilities: [
    "companies.read",
    "agents.read",
    "agents.invoke",
    "issues.read",
    "issues.create",
    "issues.update",
    "issue.comments.read",
    "issue.comments.create",
    "issue.documents.read",
    "issue.documents.write",
    "events.subscribe",
    "plugin.state.read",
    "plugin.state.write",
    "jobs.schedule",
    "http.outbound",
    "secrets.read-ref",
    "api.routes.register",
    "activity.log.write",
    "ui.dashboardWidget.register",
  ],
  entrypoints: {
    worker: "./dist/worker.js",
    ui: "./dist/ui",
  },
  instanceConfigSchema: {
    type: "object",
    properties: {
      standupsEnabled: { type: "boolean", title: "Run scheduled standups", default: DEFAULT_CONFIG.standupsEnabled },
      timezone: { type: "string", title: "Timezone (IANA)", default: DEFAULT_CONFIG.timezone },
      morningTime: { type: "string", title: "Morning standup (HH:MM)", default: DEFAULT_CONFIG.morningTime },
      eveningTime: { type: "string", title: "Evening standup (HH:MM)", default: DEFAULT_CONFIG.eveningTime },
      weekdaysOnly: { type: "boolean", title: "Weekdays only", default: DEFAULT_CONFIG.weekdaysOnly },
      livekitUrl: {
        type: "string",
        title: "LiveKit server URL",
        description: "wss:// URL of your LiveKit server (self-hosted or LiveKit Cloud).",
        default: DEFAULT_CONFIG.livekitUrl,
      },
      livekitApiKey: { type: "string", title: "LiveKit API key", default: DEFAULT_CONFIG.livekitApiKey },
      livekitApiSecret: { type: "string", format: "secret-ref", title: "LiveKit API secret" },
      meetingBaseUrl: {
        type: "string",
        title: "Meeting page URL",
        description: "Browser page that joins a LiveKit room from ?liveKitUrl=&token= (LiveKit Meet by default).",
        default: DEFAULT_CONFIG.meetingBaseUrl,
      },
      ceoDisplayName: { type: "string", title: "Your name in the meeting", default: DEFAULT_CONFIG.ceoDisplayName },
      slackWebhookUrl: {
        type: "string",
        format: "secret-ref",
        title: "Slack incoming webhook URL",
        description: "Optional. Standup links, minutes and new revenue are posted here.",
      },
      currency: { type: "string", title: "Revenue currency (ISO code)", default: DEFAULT_CONFIG.currency },
      wakeHeadAgent: {
        type: "boolean",
        title: "Wake the Chief of Staff before each standup",
        default: DEFAULT_CONFIG.wakeHeadAgent,
      },
      teamRoomEnabled: {
        type: "boolean",
        title: "Team room (agents talk to each other)",
        description: "Agents address each other as plain @Name in the Team room issue; the plugin wakes them with loop limits.",
        default: DEFAULT_CONFIG.teamRoomEnabled,
      },
      maxAgentChain: {
        type: "integer",
        title: "Max agent-to-agent replies in a row",
        description: "After this many, the thread pauses until you or the Chief of Staff step in.",
        default: DEFAULT_CONFIG.maxAgentChain,
      },
      maxPostsPerAgentPerHour: {
        type: "integer",
        title: "Max wakes caused by one agent per hour",
        default: DEFAULT_CONFIG.maxPostsPerAgentPerHour,
      },
      slackBotToken: {
        type: "string",
        format: "secret-ref",
        title: "Slack bot token (xoxb-)",
        description: "Scopes: chat:write, chat:write.customize, channels:history (groups:history for private channels).",
      },
      slackAppToken: {
        type: "string",
        format: "secret-ref",
        title: "Slack app-level token (xapp-) for Socket Mode",
        description: "Scope connections:write. Socket Mode needs no public URL.",
      },
      slackTeamChannelId: {
        type: "string",
        title: "Slack team channel ID",
        description: "Channel (e.g. #ai-team) where agents post as themselves and you reply. Invite the app to it.",
        default: DEFAULT_CONFIG.slackTeamChannelId,
      },
      ceoSlackUserId: {
        type: "string",
        title: "Your Slack user ID",
        description: "Only your Slack messages wake agents. Others are shown in the Team room but do not wake anyone.",
        default: DEFAULT_CONFIG.ceoSlackUserId,
      },
      agentAvatarUrl: {
        type: "string",
        title: "Agent avatar URL template",
        description: "{seed} is replaced by the agent name. Empty for Slack's default icon.",
        default: DEFAULT_CONFIG.agentAvatarUrl,
      },
    },
  },
  jobs: [
    {
      jobKey: STANDUP_TICK_JOB,
      displayName: "Standup scheduler",
      description: "Checks every 5 minutes whether a morning or evening standup is due and starts it.",
      schedule: "*/5 * * * *",
    },
  ],
  apiRoutes: [
    {
      routeKey: "current-standup",
      method: "GET",
      path: "/standups/current",
      auth: "board-or-agent",
      capability: "api.routes.register",
      companyResolution: companyQuery,
    },
    {
      routeKey: "standup-minutes",
      method: "POST",
      path: "/standups/:standupId/minutes",
      auth: "board-or-agent",
      capability: "api.routes.register",
      companyResolution: companyQuery,
    },
    {
      routeKey: "create-request",
      method: "POST",
      path: "/requests",
      auth: "board-or-agent",
      capability: "api.routes.register",
      companyResolution: companyQuery,
    },
    {
      routeKey: "request-status",
      method: "GET",
      path: "/requests/status",
      auth: "board-or-agent",
      capability: "api.routes.register",
      companyResolution: companyQuery,
    },
    {
      routeKey: "record-revenue",
      method: "POST",
      path: "/revenue",
      auth: "board-or-agent",
      capability: "api.routes.register",
      companyResolution: companyQuery,
    },
  ],
  ui: {
    slots: [
      {
        type: "dashboardWidget",
        id: DASHBOARD_WIDGET_SLOT_ID,
        displayName: "Standups and Revenue",
        exportName: DASHBOARD_WIDGET_EXPORT_NAME,
      },
    ],
  },
};

export default manifest;
