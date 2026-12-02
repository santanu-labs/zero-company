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
