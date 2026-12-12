import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/db";

const REDIRECT_URI = "http://localhost:3001/platforms/linkedin/oauth/callback";
const AUTHORIZE_URL = "https://www.linkedin.com/oauth/v2/authorization";
const TOKEN_URL = "https://www.linkedin.com/oauth/v2/accessToken";
const SCOPES = "r_basicprofile w_member_social rw_organization_admin w_organization_social";
const STATE_TTL_MS = 10 * 60 * 1000;
const CREDENTIAL_TYPE = "platform:linkedin";
const REFRESH_WINDOW_MS = 60_000;

type StatePayload = {
  userId: string;
  slug: string;
  nonce: string;
  exp: number;
};

type TokenSecret = {
  access_token: string;
  refresh_token?: string;
  expires_at?: number;
};

export type LinkedInToken = {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: Date;
};

export function linkedInRedirectUri(): string {
  const configured = readEnv("LINKEDIN_REDIRECT_URI");
  return configured.length > 0 ? configured : REDIRECT_URI;
}

const usedAuthorizationCodes = new Set<string>();

function readEnv(name: string): string {
  const raw = process.env[name];
  if (typeof raw !== "string") return "";
  let value = raw.replace(/^\uFEFF/, "").replace(/[\r\n]+/g, "").trim();
  if (
    value.length >= 2 &&
    ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'")))
  ) {
    value = value.slice(1, -1).replace(/[\r\n]+/g, "").trim();
  }
  return value;
}

function encryptionKey(): string {
  const key = readEnv("ENCRYPTION_KEY");
  if (!key) throw new Error("ENCRYPTION_KEY is empty.");
  return key;
}

function clientId(): string {
  const id = readEnv("LINKEDIN_CLIENT_ID");
  if (!id) throw new Error("LINKEDIN_CLIENT_ID is empty.");
  return id;
}

function clientSecret(): string {
  const secret = readEnv("LINKEDIN_CLIENT_SECRET");
  if (!secret) throw new Error("LINKEDIN_CLIENT_SECRET is empty.");
  return secret;
}

function maskClientId(id: string): string {
  if (id.length <= 6) return `(len ${id.length})`;
  return `${id.slice(0, 4)}…${id.slice(-2)} (len ${id.length})`;
}

function logLinkedInClient(step: "authorize" | "token"): string {
  const id = clientId();
  console.info(`[linkedin] ${step} client_id ${maskClientId(id)} secret_length ${clientSecret().length}`);
  return id;
}

console.info(
  "[linkedin] env client_id",
  maskClientId(readEnv("LINKEDIN_CLIENT_ID")),
  "secret_length",
  readEnv("LINKEDIN_CLIENT_SECRET").length,
  "redirect_uri",
  linkedInRedirectUri(),
);

function signBody(body: string): string {
  return createHmac("sha256", encryptionKey()).update(body).digest("base64url");
}

export function signLinkedInState(userId: string): string {
  const payload: StatePayload = {
    userId,
    slug: "linkedin",
    nonce: randomBytes(16).toString("base64url"),
    exp: Date.now() + STATE_TTL_MS,
  };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${signBody(body)}`;
}

export function verifyLinkedInState(state: string): { userId: string } {
  const parts = state.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) throw new Error("invalid");
  const expected = signBody(parts[0]);
  const actual = Buffer.from(parts[1]);
  const wanted = Buffer.from(expected);
  if (actual.length !== wanted.length || !timingSafeEqual(actual, wanted)) throw new Error("invalid");
  let payload: StatePayload;
  try {
    payload = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8")) as StatePayload;
  } catch {
    throw new Error("invalid");
  }
  if (!payload || payload.slug !== "linkedin") throw new Error("invalid");
  if (typeof payload.userId !== "string" || payload.userId.length === 0) throw new Error("invalid");
  if (typeof payload.nonce !== "string" || payload.nonce.length < 8) throw new Error("invalid");
  if (typeof payload.exp !== "number" || !Number.isFinite(payload.exp)) throw new Error("invalid");
  if (payload.exp < Date.now()) throw new Error("expired");
  return { userId: payload.userId };
}

export function linkedInAuthorizeUrl(state: string): string {
  const redirectUri = linkedInRedirectUri();
  const id = logLinkedInClient("authorize");
  const url = new URL(AUTHORIZE_URL);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", id);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("state", state);
  url.searchParams.set("scope", SCOPES);
  return url.toString();
}

function readTokenFields(raw: string): {
  access_token?: string;
  refresh_token?: string;
  expires_in?: string;
  error?: string;
  error_description?: string;
} {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const text = (value: unknown) => (typeof value === "string" ? value : undefined);
    const expires = typeof parsed.expires_in === "number" ? String(parsed.expires_in) : text(parsed.expires_in);
    return {
      access_token: text(parsed.access_token),
      refresh_token: text(parsed.refresh_token),
      expires_in: expires,
      error: text(parsed.error),
      error_description: text(parsed.error_description),
    };
  } catch {
    const params = new URLSearchParams(raw);
    return {
      access_token: params.get("access_token") ?? undefined,
      refresh_token: params.get("refresh_token") ?? undefined,
      expires_in: params.get("expires_in") ?? undefined,
      error: params.get("error") ?? undefined,
      error_description: params.get("error_description") ?? undefined,
    };
  }
}

function tokenFailure(fields: { error?: string; error_description?: string }, status: number): string {
  const description = fields.error_description?.trim() ?? "";
  const error = fields.error?.trim() ?? "";
  console.error("[linkedin] token exchange failed", status, error || "(no error)", description || "(no error_description)");
  if (error && description) return `${error}: ${description}`.slice(0, 240);
  return (description || error || `LinkedIn token request failed (${status}).`).slice(0, 240);
}

async function tokenRequest(fields: Record<string, string>): Promise<LinkedInToken> {
  const body = new URLSearchParams(fields);
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const data = readTokenFields(await response.text());
  if (!response.ok || !data.access_token) {
    throw new Error(tokenFailure(data, response.status));
  }
  const expiresIn = Number(data.expires_in);
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token && data.refresh_token.length > 0 ? data.refresh_token : undefined,
    expiresAt: Number.isFinite(expiresIn) && expiresIn > 0 ? new Date(Date.now() + expiresIn * 1000) : undefined,
  };
}

export async function exchangeLinkedInCode(code: string): Promise<LinkedInToken> {
  const codeKey = createHash("sha256").update(code).digest("hex");
  if (usedAuthorizationCodes.has(codeKey)) {
    throw new Error("That LinkedIn code was already used. Connect again.");
  }
  usedAuthorizationCodes.add(codeKey);
  const redirectUri = linkedInRedirectUri();
  const id = logLinkedInClient("token");
  console.info("[linkedin] token redirect_uri", redirectUri);
  return tokenRequest({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri,
    client_id: id,
    client_secret: clientSecret(),
  });
}

function keyBytes(): Buffer {
  return createHash("sha256").update(encryptionKey()).digest();
}

function encryptSecret(value: TokenSecret): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyBytes(), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv, tag, encrypted].map((part) => part.toString("base64url")).join(".");
}

function decryptSecret(payload: string): TokenSecret {
  const [ivPart, tagPart, dataPart] = payload.split(".");
  if (!ivPart || !tagPart || !dataPart) throw new Error("LinkedIn credential is unreadable. Reconnect LinkedIn.");
  const decipher = createDecipheriv("aes-256-gcm", keyBytes(), Buffer.from(ivPart, "base64url"));
  decipher.setAuthTag(Buffer.from(tagPart, "base64url"));
  const json = Buffer.concat([decipher.update(Buffer.from(dataPart, "base64url")), decipher.final()]).toString("utf8");
  const parsed = JSON.parse(json) as TokenSecret;
  if (!parsed || typeof parsed.access_token !== "string" || parsed.access_token.length === 0) {
    throw new Error("LinkedIn credential is unreadable. Reconnect LinkedIn.");
  }
  return parsed;
}

function toSecret(token: LinkedInToken, previous?: TokenSecret): TokenSecret {
  return {
    access_token: token.accessToken,
    refresh_token: token.refreshToken ?? previous?.refresh_token,
    expires_at: token.expiresAt ? token.expiresAt.getTime() : previous?.expires_at,
  };
}

export async function saveLinkedInCredential(userId: string, token: LinkedInToken, label: string): Promise<void> {
  const secret = encryptSecret(toSecret(token));
  await prisma.credential.upsert({
    where: { userId_type: { userId, type: CREDENTIAL_TYPE } },
    create: { userId, type: CREDENTIAL_TYPE, secret, label },
    update: { secret, label },
  });
}

export async function linkedInConnected(userId: string): Promise<boolean> {
  const row = await prisma.credential.findUnique({
    where: { userId_type: { userId, type: CREDENTIAL_TYPE } },
    select: { id: true },
  });
  return Boolean(row);
}

export async function deleteLinkedInCredential(userId: string): Promise<void> {
  await prisma.credential.deleteMany({ where: { userId, type: CREDENTIAL_TYPE } });
}

export async function linkedInAccessToken(userId: string): Promise<string> {
  const row = await prisma.credential.findUnique({ where: { userId_type: { userId, type: CREDENTIAL_TYPE } } });
  if (!row) throw new Error("LinkedIn is not connected.");
  const secret = decryptSecret(row.secret);
  const expiresAt = typeof secret.expires_at === "number" ? secret.expires_at : undefined;
  if (expiresAt === undefined || expiresAt - Date.now() > REFRESH_WINDOW_MS) return secret.access_token;
  if (!secret.refresh_token) throw new Error("LinkedIn access expired. Reconnect LinkedIn.");
  const refreshed = await tokenRequest({
    grant_type: "refresh_token",
    refresh_token: secret.refresh_token,
    client_id: clientId(),
    client_secret: clientSecret(),
  });
  const next = toSecret(refreshed, secret);
  await prisma.credential.update({ where: { id: row.id }, data: { secret: encryptSecret(next) } });
  return next.access_token;
}
