const RESERVED = /[|{}\@\[\]()<>#*_~]/g;

const VISIBILITY = new Set(["PUBLIC", "CONNECTIONS", "LOGGED_IN", "CONTAINER"]);
const FEED = new Set(["MAIN_FEED", "NONE"]);
const CTA = new Set([
  "APPLY",
  "DOWNLOAD",
  "VIEW_QUOTE",
  "LEARN_MORE",
  "SIGN_UP",
  "SUBSCRIBE",
  "REGISTER",
  "JOIN",
  "ATTEND",
  "REQUEST_DEMO",
  "SEE_MORE",
  "BUY_NOW",
  "SHOP_NOW",
]);

export type PostFields = {
  author: string;
  commentary: string;
  visibility?: unknown;
  feedDistribution?: unknown;
  isReshareDisabledByAuthor?: unknown;
  mediaAltText?: unknown;
  contentCallToActionLabel?: unknown;
  contentLandingPage?: unknown;
  articleSource?: unknown;
  articleTitle?: unknown;
  articleDescription?: unknown;
  articleThumbnail?: unknown;
};

export function linkedInVersion(): string {
  const configured = process.env.LINKEDIN_API_VERSION?.trim();
  return configured && configured.length > 0 ? configured : "202606";
}

export function linkedInRestHeaders(token: string, extra?: Record<string, string>): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    "LinkedIn-Version": linkedInVersion(),
    "X-Restli-Protocol-Version": "2.0.0",
    ...extra,
  };
}

// Unescaped reserved characters make LinkedIn truncate the published text and still return 201.
export function escapeLinkedInLittleText(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(RESERVED, (char) => `\\${char}`);
}

export function personUrn(id: string): string {
  const value = id.trim();
  if (!value) throw new Error("personId is required.");
  if (value.startsWith("urn:li:person:")) return value;
  return `urn:li:person:${value}`;
}

export function organizationUrn(id: string): string {
  const value = id.trim();
  if (!value) throw new Error("organizationId is required.");
  if (value.startsWith("urn:li:organization:")) return value;
  if (!/^\d+$/.test(value)) throw new Error("organizationId must be a numeric id or an organization URN.");
  return `urn:li:organization:${value}`;
}

export function organizationIdFromUrn(urn: string): string {
  const value = organizationUrn(urn);
  return value.slice("urn:li:organization:".length);
}

export function extractLinkedInErrorMessage(body: unknown, status: number): string {
  if (body && typeof body === "object") {
    const record = body as { message?: unknown; code?: unknown };
    const message = typeof record.message === "string" ? record.message.trim() : "";
    const code = typeof record.code === "string" ? record.code.trim() : "";
    if (message && code) return `${message} (${code})`;
    if (message) return message;
  }
  if (typeof body === "string" && body.trim()) return body.trim().slice(0, 300);
  return `HTTP ${status}`;
}

function text(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function flag(value: unknown, fallback: boolean): boolean {
  if (typeof value === "boolean") return value;
  if (value === "true") return true;
  if (value === "false") return false;
  return fallback;
}

export function buildLinkedInPostBody(fields: PostFields, imageUrn?: string): Record<string, unknown> {
  const commentary = fields.commentary;
  if (commentary.length > 3000) throw new Error("Commentary is longer than 3000 characters.");
  const visibility = (text(fields.visibility) ?? "PUBLIC").toUpperCase();
  if (!VISIBILITY.has(visibility)) throw new Error("visibility must be PUBLIC, CONNECTIONS, LOGGED_IN, or CONTAINER.");
  const feedDistribution = (text(fields.feedDistribution) ?? "MAIN_FEED").toUpperCase();
  if (!FEED.has(feedDistribution)) throw new Error("feedDistribution must be MAIN_FEED or NONE.");
  const body: Record<string, unknown> = {
    author: fields.author,
    commentary: escapeLinkedInLittleText(commentary),
    visibility,
    distribution: {
      feedDistribution,
      targetEntities: [],
      thirdPartyDistributionChannels: [],
    },
    lifecycleState: "PUBLISHED",
    isReshareDisabledByAuthor: flag(fields.isReshareDisabledByAuthor, false),
  };
  if (imageUrn) {
    const media: Record<string, unknown> = { id: imageUrn };
    const alt = text(fields.mediaAltText);
    if (alt) media.altText = alt;
    body.content = { media };
    return body;
  }
  const source = text(fields.articleSource);
  const title = text(fields.articleTitle);
  if (source && !title) throw new Error("A link post needs articleTitle.");
  if (source && title) {
    const article: Record<string, unknown> = { source, title };
    const description = text(fields.articleDescription);
    if (description) article.description = description;
    const thumbnail = text(fields.articleThumbnail);
    if (thumbnail) {
      if (!thumbnail.startsWith("urn:li:image:")) throw new Error("articleThumbnail must be an image URN.");
      article.thumbnail = thumbnail;
    }
    body.content = { article };
  }
  const label = text(fields.contentCallToActionLabel)?.toUpperCase();
  if (label) {
    if (!CTA.has(label)) throw new Error("Unknown contentCallToActionLabel.");
    const landing = text(fields.contentLandingPage);
    if (!landing) throw new Error("A call to action needs contentLandingPage.");
    body.contentCallToActionLabel = label;
    body.contentLandingPage = landing;
  }
  return body;
}
