import { createHmac } from "node:crypto";

/**
 * Minimal LiveKit access-token signer (HS256 JWT), so the plugin needs no
 * third-party dependency. Claims follow LiveKit's documented token format:
 * `iss` = API key, `sub` = participant identity, `video` = room grants.
 */
export interface LiveKitTokenInput {
  apiKey: string;
  apiSecret: string;
  identity: string;
  name?: string;
  room: string;
  ttlSeconds?: number;
  metadata?: Record<string, unknown>;
  canPublish?: boolean;
  canSubscribe?: boolean;
  canPublishData?: boolean;
  /** Seconds since epoch; injectable for tests. */
  now?: number;
}

function base64url(input: Buffer | string): string {
  return Buffer.from(input).toString("base64url");
}

export function createLiveKitToken(input: LiveKitTokenInput): string {
  if (!input.apiKey || !input.apiSecret) throw new Error("LiveKit API key and secret are required");
  if (!input.room) throw new Error("LiveKit room is required");
  if (!input.identity) throw new Error("LiveKit identity is required");

  const now = input.now ?? Math.floor(Date.now() / 1000);
  const ttl = input.ttlSeconds ?? 6 * 60 * 60;
  const header = { alg: "HS256", typ: "JWT" };
  const payload: Record<string, unknown> = {
    iss: input.apiKey,
    sub: input.identity,
    nbf: now,
    exp: now + ttl,
    video: {
      room: input.room,
      roomJoin: true,
      canPublish: input.canPublish ?? true,
      canSubscribe: input.canSubscribe ?? true,
      canPublishData: input.canPublishData ?? true,
    },
  };
  if (input.name) payload.name = input.name;
  if (input.metadata) payload.metadata = JSON.stringify(input.metadata);

  const signingInput = `${base64url(JSON.stringify(header))}.${base64url(JSON.stringify(payload))}`;
  const signature = createHmac("sha256", input.apiSecret).update(signingInput).digest("base64url");
  return `${signingInput}.${signature}`;
}

/** Join URL for a browser meeting page (defaults to LiveKit Meet's custom-server page). */
export function buildJoinUrl(meetingBaseUrl: string, livekitUrl: string, token: string): string {
  const url = new URL(meetingBaseUrl);
  url.searchParams.set("liveKitUrl", livekitUrl);
  url.searchParams.set("token", token);
  return url.toString();
}
