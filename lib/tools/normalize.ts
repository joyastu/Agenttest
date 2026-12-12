export type LinkedInProfile = { publicId: string; url: string };
export type LinkedInCompany = { slug?: string; id?: string; url: string };
export type NormalizerName = "linkedinProfile" | "linkedinCompany" | "url" | "date" | "limit";

export type KnownOrganization = { id: string; vanityName?: string; name?: string };

export type NormalizeContext = {
  organizations?: KnownOrganization[];
};

function decodePart(value: string): string {
  try {
    return decodeURIComponent(value).replace(/\/+$/, "");
  } catch {
    return value.replace(/\/+$/, "");
  }
}

function linkedInPath(value: string): string | null {
  const bare = value.match(/^\/?(company|in)\/([^/?#]+)/i);
  if (bare) return `/${bare[1]}/${bare[2]}`;
  if (!/linkedin\.com\//i.test(value)) return null;
  const href = /^https?:\/\//i.test(value) ? value : `https://${value.replace(/^\/+/, "")}`;
  try {
    return new URL(href).pathname;
  } catch {
    return null;
  }
}

export function looksLikeCompany(value: string): boolean {
  return /linkedin\.com\/company\/|(?:^|\/)company\/|urn:li:organization\b/i.test(value.trim());
}

export function linkedinProfile(value: unknown): LinkedInProfile | null {
  if (typeof value !== "string" || value.trim() === "") return null;
  const trimmed = value.trim();
  const urn = trimmed.match(/^urn:li:(?:person|member|fsd_profile):(.+)$/i);
  if (urn) {
    const publicId = decodePart(urn[1]);
    if (!/^[\w.-]+$/.test(publicId)) return null;
    return { publicId, url: `https://www.linkedin.com/in/${publicId}/` };
  }
  const path = linkedInPath(trimmed);
  const profile = path?.match(/\/in\/([^/?#]+)/i);
  if (profile) {
    const publicId = decodePart(profile[1]);
    if (!/^[\w.-]+$/.test(publicId)) return null;
    return { publicId, url: `https://www.linkedin.com/in/${publicId}/` };
  }
  if (/^https?:\/\//i.test(trimmed) || /linkedin\.com/i.test(trimmed)) return null;
  const publicId = decodePart(trimmed.replace(/^@/, "").split(/[/?#]/)[0] ?? "");
  if (!/^[\w.-]+$/.test(publicId)) return null;
  return { publicId, url: `https://www.linkedin.com/in/${publicId}/` };
}

export function linkedinCompany(value: unknown, context?: NormalizeContext): LinkedInCompany | null {
  if (typeof value !== "string" || value.trim() === "") return null;
  const trimmed = value.trim();
  const urn = trimmed.match(/^urn:li:organization:(.+)$/i);
  const path = urn ? null : linkedInPath(trimmed);
  const fromPath = path?.match(/\/company\/([^/?#]+)/i);
  const token = urn ? decodePart(urn[1]) : fromPath ? decodePart(fromPath[1]) : null;
  if (token && /^\d+$/.test(token)) {
    const found = context?.organizations?.find((org) => org.id === token);
    if (found?.vanityName) return { slug: found.vanityName, url: `https://www.linkedin.com/company/${found.vanityName}/` };
    return { id: token, url: `https://www.linkedin.com/company/${token}/` };
  }
  if (token) {
    if (!/^[\w.-]+$/.test(token)) return null;
    return { slug: token, url: `https://www.linkedin.com/company/${token}/` };
  }
  if (/^https?:\/\//i.test(trimmed) || /linkedin\.com/i.test(trimmed)) return null;
  const bare = decodePart(trimmed.replace(/^@/, "").split(/[/?#]/)[0] ?? "");
  if (!/^[\w.-]+$/.test(bare)) return null;
  if (/^\d+$/.test(bare)) {
    const found = context?.organizations?.find((org) => org.id === bare);
    if (found?.vanityName) return { slug: found.vanityName, url: `https://www.linkedin.com/company/${found.vanityName}/` };
    return { id: bare, url: `https://www.linkedin.com/company/${bare}/` };
  }
  return { slug: bare, url: `https://www.linkedin.com/company/${bare}/` };
}

export function normalizeUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.trim() === "") return null;
  const href = /^https?:\/\//i.test(value.trim()) ? value.trim() : `https://${value.trim()}`;
  try {
    const url = new URL(href);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function normalizeDate(value: unknown): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString();
  if (typeof value === "number" && Number.isFinite(value)) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  if (typeof value !== "string" || value.trim() === "") return null;
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return `${trimmed}T00:00:00.000Z`;
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

export function normalizeLimit(value: unknown, max: number): number | null {
  const parsed = typeof value === "number" ? value : typeof value === "string" && value.trim() !== "" ? Number(value) : Number.NaN;
  if (!Number.isFinite(parsed)) return null;
  const cap = Number.isFinite(max) && max > 0 ? Math.floor(max) : 100;
  return Math.min(cap, Math.max(1, Math.floor(parsed)));
}
