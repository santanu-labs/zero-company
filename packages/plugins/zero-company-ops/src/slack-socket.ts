/**
 * Minimal Slack Socket Mode client: Slack pushes events over an outbound
 * WebSocket, so no public callback URL is needed. Dependencies are injected so
 * the client is testable without a network.
 *
 * Protocol: POST apps.connections.open with the app-level token (xapp-, scope
 * connections:write) returns a wss URL; every envelope is acknowledged with
 * `{ envelope_id }`; Slack sends `disconnect` before rotating connections.
 */

export interface SlackMessageEvent {
  type: string;
  subtype?: string;
  channel?: string;
  user?: string;
  bot_id?: string;
  text?: string;
  ts?: string;
  thread_ts?: string;
}

export interface MinimalSocket {
  send(data: string): void;
  close(): void;
  addEventListener(type: "message", listener: (event: { data: unknown }) => void): void;
  addEventListener(type: "close" | "error", listener: (event: unknown) => void): void;
}

export interface SocketModeDeps {
  fetch: typeof fetch;
  createSocket: (url: string) => MinimalSocket;
  setTimeout: (fn: () => void, ms: number) => unknown;
  logger?: { info(msg: string, meta?: Record<string, unknown>): void; warn(msg: string, meta?: Record<string, unknown>): void };
}

export interface SocketModeOptions {
  appToken: string;
  onMessage: (event: SlackMessageEvent) => Promise<void> | void;
  deps?: Partial<SocketModeDeps>;
}

function defaultDeps(): SocketModeDeps {
  return {
    fetch: globalThis.fetch.bind(globalThis),
    createSocket: (url) => {
      const Ctor = (globalThis as { WebSocket?: new (url: string) => MinimalSocket }).WebSocket;
      if (!Ctor) throw new Error("WebSocket is not available in this Node runtime (Node 22+ required)");
      return new Ctor(url);
    },
    setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
  };
}

export class SlackSocketModeClient {
  private socket: MinimalSocket | null = null;
  private stopped = false;
  private attempts = 0;
  private readonly deps: SocketModeDeps;

  constructor(private readonly options: SocketModeOptions) {
    this.deps = { ...defaultDeps(), ...options.deps };
  }

  get connected(): boolean {
    return this.socket !== null;
  }

  async start(): Promise<void> {
    this.stopped = false;
    await this.connect();
  }

  stop(): void {
    this.stopped = true;
    this.socket?.close();
    this.socket = null;
  }

  private async openUrl(): Promise<string> {
    const response = await this.deps.fetch("https://slack.com/api/apps.connections.open", {
      method: "POST",
      headers: { authorization: `Bearer ${this.options.appToken}`, "content-type": "application/x-www-form-urlencoded" },
    });
    const body = (await response.json()) as { ok?: boolean; url?: string; error?: string };
    if (!body.ok || !body.url) throw new Error(`apps.connections.open failed: ${body.error ?? response.status}`);
    return body.url;
  }

  private scheduleReconnect() {
    if (this.stopped) return;
    const delay = Math.min(30_000, 1000 * 2 ** Math.min(this.attempts, 5));
    this.attempts += 1;
    this.deps.setTimeout(() => {
      void this.connect();
    }, delay);
  }

  private async connect(): Promise<void> {
    if (this.stopped) return;
    let url: string;
    try {
      url = await this.openUrl();
    } catch (error) {
      this.deps.logger?.warn("Slack Socket Mode connect failed", { error: String(error) });
      this.scheduleReconnect();
      return;
    }
    const socket = this.deps.createSocket(url);
    this.socket = socket;
    socket.addEventListener("message", (event) => {
      void this.handleFrame(socket, event.data);
    });
    socket.addEventListener("close", () => {
      if (this.socket === socket) this.socket = null;
      this.scheduleReconnect();
    });
    socket.addEventListener("error", (error) => {
      this.deps.logger?.warn("Slack Socket Mode socket error", { error: String(error) });
    });
  }

  /** Exposed for tests. */
  async handleFrame(socket: MinimalSocket, raw: unknown): Promise<void> {
    let frame: { type?: string; envelope_id?: string; payload?: { event?: SlackMessageEvent } };
    try {
      frame = JSON.parse(typeof raw === "string" ? raw : String(raw));
    } catch {
      return;
    }
    if (frame.envelope_id) socket.send(JSON.stringify({ envelope_id: frame.envelope_id }));
    if (frame.type === "hello") {
      this.attempts = 0;
      this.deps.logger?.info("Slack Socket Mode connected");
      return;
    }
    if (frame.type === "disconnect") {
      socket.close();
      return;
    }
    if (frame.type === "events_api" && frame.payload?.event) {
      try {
        await this.options.onMessage(frame.payload.event);
      } catch (error) {
        this.deps.logger?.warn("Slack event handler failed", { error: String(error) });
      }
    }
  }
}

/** Human-authored channel messages we forward (no bots, edits, joins or our own posts). */
export function isForwardableMessage(event: SlackMessageEvent, channelId: string): boolean {
  return event.type === "message"
    && event.channel === channelId
    && !event.bot_id
    && !event.subtype
    && typeof event.text === "string"
    && event.text.trim().length > 0;
}
