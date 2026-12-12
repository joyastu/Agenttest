import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { linkedInAccessToken } from "@/lib/linkedin-oauth";
import {
  buildLinkedInPostBody,
  extractLinkedInErrorMessage,
  linkedInRestHeaders,
  organizationIdFromUrn,
  organizationUrn,
  personUrn,
  type PostFields,
} from "@/lib/linkedin/protocol";

const REST = "https://api.linkedin.com";

export type LinkedInProfile = {
  id: string;
  firstName: string;
  lastName: string;
  fullName: string;
};

export type LinkedInOrganization = {
  id: string;
  urn: string;
  role: string;
  state: string;
  name?: string;
  vanityName?: string;
};

type ImageUpload = {
  imageUrn: string;
  altText?: string;
};

function localizedName(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (!value || typeof value !== "object") return "";
  const map = (value as { localized?: unknown }).localized;
  if (!map || typeof map !== "object") return "";
  const found = Object.values(map).find((item) => typeof item === "string" && item.trim().length > 0);
  return typeof found === "string" ? found.trim() : "";
}

function isPrivate(ip: string): boolean {
  const normalized = ip.toLowerCase().replace(/^::ffff:/, "");
  if (normalized === "::1" || normalized.startsWith("fe80:") || normalized.startsWith("fc") || normalized.startsWith("fd")) {
    return true;
  }
  if (normalized.includes(":")) return false;
  const parts = normalized.split(".").map((part) => Number(part));
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

export async function assertPublicHttpUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("Image URL must be a public http(s) address.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("Image URL must be http or https.");
  if (url.username || url.password) throw new Error("Image URL must not include credentials.");
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new Error("Image URL must be public.");
  }
  const ips = isIP(host) ? [host] : (await lookup(host, { all: true })).map((record) => record.address);
  if (ips.length === 0 || ips.some(isPrivate)) throw new Error("Image URL must be public.");
  return url;
}

async function readBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

async function linkedInCall(
  token: string,
  path: string,
  init?: { method?: string; body?: unknown; headers?: Record<string, string> },
): Promise<{ response: Response; body: unknown }> {
  const method = init?.method ?? "GET";
  const response = await fetch(`${REST}${path}`, {
    method,
    headers: linkedInRestHeaders(token, {
      ...(init?.body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    }),
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  const body = await readBody(response);
  return { response, body };
}

function fail(body: unknown, status: number): never {
  throw new Error(extractLinkedInErrorMessage(body, status));
}

export function readProfile(body: unknown): LinkedInProfile {
  const record = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const id = typeof record.id === "string" ? record.id : "";
  if (!id) throw new Error("LinkedIn did not return a member id.");
  const firstName =
    (typeof record.localizedFirstName === "string" && record.localizedFirstName.trim()) || localizedName(record.firstName);
  const lastName =
    (typeof record.localizedLastName === "string" && record.localizedLastName.trim()) || localizedName(record.lastName);
  return { id, firstName, lastName, fullName: [firstName, lastName].filter(Boolean).join(" ") };
}

export async function fetchProfile(token: string): Promise<LinkedInProfile> {
  const { response, body } = await linkedInCall(token, "/rest/me");
  if (!response.ok) fail(body, response.status);
  return readProfile(body);
}

async function tokenFor(userId: string): Promise<string> {
  return linkedInAccessToken(userId);
}

export async function getMyProfile(userId: string): Promise<LinkedInProfile> {
  return fetchProfile(await tokenFor(userId));
}

function orgTarget(record: Record<string, unknown>): string {
  for (const key of ["organization", "organizationTarget", "organizationalTarget"]) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

export async function listMyOrganizations(
  userId: string,
  query?: { role?: string; state?: string; count?: number; start?: number },
): Promise<LinkedInOrganization[]> {
  const role = query?.role ?? "ADMINISTRATOR";
  const state = query?.state ?? "APPROVED";
  const count = query?.count ?? 10;
  const start = query?.start ?? 0;
  const path = `/rest/organizationAcls?q=roleAssignee&role=${encodeURIComponent(role)}&state=${encodeURIComponent(state)}&count=${count}&start=${start}`;
  const { response, body } = await linkedInCall(await tokenFor(userId), path);
  if (!response.ok) fail(body, response.status);
  const elements = body && typeof body === "object" ? (body as { elements?: unknown }).elements : undefined;
  if (!Array.isArray(elements)) return [];
  const organizations: LinkedInOrganization[] = [];
  for (const element of elements) {
    if (!element || typeof element !== "object") continue;
    const record = element as Record<string, unknown>;
    const target = orgTarget(record);
    if (!target) continue;
    const urn = organizationUrn(target);
    const id = organizationIdFromUrn(urn);
    let name: string | undefined;
    let vanityName: string | undefined;
    try {
      const details = await organizationDetails(userId, id);
      name = details.name || undefined;
      vanityName = details.vanityName || undefined;
    } catch {
      name = undefined;
    }
    organizations.push({
      id,
      urn,
      role: typeof record.role === "string" ? record.role : role,
      state: typeof record.state === "string" ? record.state : state,
      ...(name ? { name } : {}),
      ...(vanityName ? { vanityName } : {}),
    });
  }
  return organizations;
}

export async function organizationDetails(
  userId: string,
  id: string,
): Promise<{ name: string; vanityName: string }> {
  const numeric = organizationIdFromUrn(organizationUrn(id));
  const { response, body } = await linkedInCall(await tokenFor(userId), `/rest/organizations/${encodeURIComponent(numeric)}`);
  if (!response.ok) fail(body, response.status);
  const record =
    body && typeof body === "object" ? (body as { localizedName?: unknown; name?: unknown; vanityName?: unknown }) : {};
  const name = (typeof record.localizedName === "string" && record.localizedName.trim()) || localizedName(record.name);
  const vanityName = typeof record.vanityName === "string" ? record.vanityName.trim() : "";
  return { name, vanityName };
}

export async function organizationName(userId: string, id: string): Promise<string> {
  const details = await organizationDetails(userId, id);
  return details.name;
}

async function downloadPublic(start: URL): Promise<{ bytes: Buffer; contentType: string }> {
  let current = start;
  for (let hop = 0; hop < 3; hop += 1) {
    const response = await fetch(current, { redirect: "manual" });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) throw new Error("Could not download the image.");
      current = await assertPublicHttpUrl(new URL(location, current).toString());
      continue;
    }
    if (!response.ok) throw new Error("Could not download the image.");
    const bytes = Buffer.from(await response.arrayBuffer());
    const contentType = response.headers.get("content-type")?.split(";")[0]?.trim() || "application/octet-stream";
    return { bytes, contentType };
  }
  throw new Error("Could not download the image.");
}

async function uploadImage(token: string, ownerUrn: string, imageUrl: string, altText?: string): Promise<ImageUpload> {
  const source = await assertPublicHttpUrl(imageUrl);
  const init = await linkedInCall(token, "/rest/images?action=initializeUpload", {
    method: "POST",
    body: { initializeUploadRequest: { owner: ownerUrn } },
  });
  if (!init.response.ok) fail(init.body, init.response.status);
  const value =
    init.body && typeof init.body === "object" ? (init.body as { value?: { uploadUrl?: unknown; image?: unknown } }).value : undefined;
  const uploadUrl = typeof value?.uploadUrl === "string" ? value.uploadUrl : "";
  const imageUrn = typeof value?.image === "string" ? value.image : "";
  if (!uploadUrl || !imageUrn) throw new Error("LinkedIn did not return an image upload URL.");
  const downloaded = await downloadPublic(source);
  const bytes = downloaded.bytes;
  const contentType = downloaded.contentType;
  if (bytes.length === 0) throw new Error("The image was empty.");
  if (bytes.length > 10 * 1024 * 1024) throw new Error("The image is larger than 10MB.");
  const uploaded = await fetch(uploadUrl, {
    method: "PUT",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": contentType },
    body: new Uint8Array(bytes),
  });
  if (!uploaded.ok) {
    const detail = await readBody(uploaded);
    fail(detail, uploaded.status);
  }
  return { imageUrn, ...(altText ? { altText } : {}) };
}

async function resolveImage(token: string, ownerUrn: string, mediaId: unknown, altText?: string): Promise<string | undefined> {
  if (typeof mediaId !== "string" || mediaId.trim().length === 0) return undefined;
  const value = mediaId.trim();
  if (value.startsWith("urn:li:")) return value;
  if (value.startsWith("http://") || value.startsWith("https://")) {
    const uploaded = await uploadImage(token, ownerUrn, value, altText);
    return uploaded.imageUrn;
  }
  throw new Error("mediaId must be an http(s) URL or a LinkedIn URN.");
}

export async function createPost(userId: string, author: string, fields: PostFields, mediaId?: unknown): Promise<{ postUrn: string; statusCode: number }> {
  const token = await tokenFor(userId);
  const alt = typeof fields.mediaAltText === "string" ? fields.mediaAltText : undefined;
  const imageUrn = await resolveImage(token, author, mediaId, alt);
  const { response, body } = await linkedInCall(token, "/rest/posts", {
    method: "POST",
    body: buildLinkedInPostBody({ ...fields, author }, imageUrn),
  });
  if (!response.ok) fail(body, response.status);
  const postUrn = response.headers.get("x-restli-id") ?? "";
  if (!postUrn) throw new Error("LinkedIn did not return a post URN.");
  return { postUrn, statusCode: response.status };
}

export async function deletePost(userId: string, postUrn: string): Promise<{ statusCode: number }> {
  const urn = postUrn.trim();
  if (!urn.startsWith("urn:li:")) throw new Error("postUrn must be a LinkedIn URN.");
  const { response, body } = await linkedInCall(await tokenFor(userId), `/rest/posts/${encodeURIComponent(urn)}`, {
    method: "DELETE",
    headers: { "X-RestLi-Method": "DELETE" },
  });
  if (response.status === 204 || response.status === 404) return { statusCode: response.status };
  if (!response.ok) fail(body, response.status);
  return { statusCode: response.status };
}

export async function uploadOwnedImage(userId: string, ownerUrn: string, imageUrl: string, altText?: string): Promise<ImageUpload> {
  return uploadImage(await tokenFor(userId), ownerUrn, imageUrl, altText);
}

export async function authorLabel(userId: string, toolName: string, args: Record<string, unknown>): Promise<string | undefined> {
  if (toolName === "linkedin_create_member_post") {
    try {
      const profile = await getMyProfile(userId);
      return profile.fullName || "LinkedIn member";
    } catch {
      return "LinkedIn member";
    }
  }
  if (toolName === "linkedin_create_organization_post") {
    const id = typeof args.organizationId === "string" ? args.organizationId : "";
    if (!id) return undefined;
    try {
      const name = await organizationName(userId, id);
      if (name) return name;
    } catch {
      // The card still names the page id when the organization lookup fails.
    }
    return `Organization ${organizationIdFromUrn(organizationUrn(id))}`;
  }
  if (toolName === "linkedin_delete_post") {
    const urn = typeof args.postUrn === "string" ? args.postUrn.trim() : "";
    if (!urn) return undefined;
    const { response, body } = await linkedInCall(await tokenFor(userId), `/rest/posts/${encodeURIComponent(urn)}`);
    if (!response.ok || !body || typeof body !== "object") return undefined;
    const author = (body as { author?: unknown }).author;
    if (typeof author !== "string") return undefined;
    if (author.startsWith("urn:li:organization:")) {
      const name = await organizationName(userId, author);
      return name || "LinkedIn page";
    }
    const profile = await getMyProfile(userId);
    return profile.fullName || "LinkedIn member";
  }
  return undefined;
}

export { personUrn };
