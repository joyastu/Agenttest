import { z } from "zod";
import type { ApiAltMethod, ApiAltParam } from "@/lib/apialt/catalog";
import {
  linkedinCompany,
  linkedinProfile,
  looksLikeCompany,
  normalizeDate,
  normalizeLimit,
  normalizeUrl,
  type NormalizerName,
  type NormalizeContext,
} from "@/lib/tools/normalize";

export type { NormalizerName };

const PROFILE_ALIASES = ["profile_id", "profileId", "profile_url", "profileUrl", "public_id", "publicId", "url"];
const COMPANY_ALIASES = ["company", "company_url", "companyUrl", "company_slug", "companySlug", "slug"];

const failures = new Map<string, { count: number; sample: unknown }>();

export type InvalidParams = {
  error: "INVALID_PARAMS";
  method: string;
  expected: string;
  example: Record<string, unknown>;
  received: Record<string, unknown>;
};

export function validationFailureCount(tool: string): number {
  return failures.get(tool)?.count ?? 0;
}

export function validationFailureSample(tool: string): unknown {
  return failures.get(tool)?.sample;
}

function logFailure(tool: string, sample: unknown) {
  const current = failures.get(tool) ?? { count: 0, sample };
  current.count += 1;
  current.sample = sample;
  failures.set(tool, current);
  const text = JSON.stringify(sample);
  console.info(`[contract] INVALID_PARAMS tool=${tool} count=${current.count} sample=${text.slice(0, 300)}`);
}

function capFrom(description: string): number | undefined {
  const capped = description.match(/capped at\s+(\d+)/i) ?? description.match(/\b(?:max(?:imum)?|up to)\s+(\d+)/i);
  if (!capped) return undefined;
  const value = Number(capped[1]);
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

function exampleFrom(param: ApiAltParam): unknown {
  const match = param.description.match(/(?:e\.g\.|for example|example:)\s*([A-Za-z0-9_./:-]+)/i);
  const token = match?.[1];
  if (param.type === "number") {
    const value = token ? Number(token) : 10;
    return Number.isFinite(value) ? value : 10;
  }
  if (param.type === "string[]") return [token ?? "example"];
  return token ?? "example";
}

const FIELD_OVERRIDES: Record<string, Record<string, Partial<ApiAltParam>>> = {
  "apify.linkedin-post-search": {
    searchQueries: { example: ["AI agents"] },
    maxPosts: { normalizer: "limit", max: 20, example: 10 },
    postedLimit: { example: "month" },
    sortBy: { example: "date" },
  },
  "apify.linkedin-profile-posts": {
    targetUrls: { normalizer: "linkedinProfile", example: ["https://www.linkedin.com/in/williamhgates/"] },
    maxPosts: { normalizer: "limit", max: 10, example: 10 },
  },
  "linkedin.profile": { profile_id: { normalizer: "linkedinProfile", example: "williamhgates" } },
  "linkedin.profile-main": { profile_id: { normalizer: "linkedinProfile", example: "williamhgates" } },
  "linkedin.profile-email": { profile_id: { normalizer: "linkedinProfile", example: "williamhgates" } },
  "linkedin.profile-posts": { profile_id: { normalizer: "linkedinProfile", example: "williamhgates" } },
  "linkedin.company": { company: { normalizer: "linkedinCompany", example: "openai" } },
  "linkedin.company-posts": { company: { normalizer: "linkedinCompany", example: "openai" } },
  "linkedin.company-employees": { company: { normalizer: "linkedinCompany", example: "openai" } },
  "linkedin.post": { url: { normalizer: "url", example: "https://www.linkedin.com/posts/example" } },
  "linkedin.post-comments": { url: { normalizer: "url", example: "https://www.linkedin.com/posts/example" } },
};

export function annotateCatalog(methods: ApiAltMethod[]) {
  for (const method of methods) {
    const overrides = FIELD_OVERRIDES[method.id] ?? {};
    for (const param of method.params) {
      const extra = overrides[param.name];
      if (extra?.normalizer) param.normalizer = extra.normalizer;
      if (typeof extra?.max === "number") param.max = extra.max;
      if (extra && "example" in extra) param.example = extra.example;
      if (!param.normalizer && (param.name === "limit" || param.name === "maxPosts")) {
        param.normalizer = "limit";
        param.max = param.max ?? capFrom(param.description) ?? 100;
      }
      if (!param.normalizer && /date$/i.test(param.name)) param.normalizer = "date";
      if (!param.normalizer && (param.name === "url" || /(?:_url|Url)$/.test(param.name))) param.normalizer = "url";
      if (!param.normalizer && (param.name === "profile_id" || param.name === "public_id")) param.normalizer = "linkedinProfile";
      if (!param.normalizer && (param.name === "company" || param.name === "company_id")) param.normalizer = "linkedinCompany";
      if (param.example === undefined) param.example = exampleFrom(param);
      if (param.normalizer === "date") param.example = "2026-01-01";
    }
  }
}

export function fieldSummary(param: ApiAltParam): string {
  const example = JSON.stringify(param.example);
  const normalizer = param.normalizer ? `, normalizer ${param.normalizer}` : "";
  return `${param.name} (${param.type}, ${param.required ? "required" : "optional"}${normalizer}): ${param.description} Example: ${example}.`;
}

export function expectedSummary(method: ApiAltMethod): string {
  return method.params.map((param) => fieldSummary(param)).join(" ");
}

export function exampleCall(method: ApiAltMethod): Record<string, unknown> {
  const params: Record<string, unknown> = {};
  const required = method.params.filter((param) => param.required);
  const chosen = required.length > 0 ? required : method.params.slice(0, 1);
  for (const param of chosen) params[param.name] = param.example;
  return params;
}

export function methodSchema(method: ApiAltMethod): z.ZodObject {
  const shape: Record<string, z.ZodType> = {};
  for (const param of method.params) {
    let field: z.ZodType;
    if (param.type === "number") field = z.number();
    else if (param.type === "string[]") field = z.array(z.string()).min(param.required ? 1 : 0);
    else field = z.string();
    if (!param.required) field = field.optional();
    shape[param.name] = field.describe(fieldSummary(param));
  }
  return z.object(shape);
}

export function methodSchemaSummary(method: ApiAltMethod) {
  return {
    fields: method.params.map((param) => ({
      name: param.name,
      type: param.type,
      required: param.required,
      description: param.description,
      example: param.example,
      ...(param.normalizer ? { normalizer: param.normalizer } : {}),
      ...(typeof param.max === "number" ? { max: param.max } : {}),
    })),
  };
}

function defined(params: Record<string, unknown>): Record<string, unknown> {
  const next: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) next[key] = value;
  }
  return next;
}

function asList(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  return [value];
}

function takeAliases(params: Record<string, unknown>, keys: string[]): unknown[] {
  const values: unknown[] = [];
  for (const key of keys) {
    if (!(key in params)) continue;
    values.push(...asList(params[key]));
    delete params[key];
  }
  return values;
}

function pushField(params: Record<string, unknown>, field: ApiAltParam, values: unknown[]) {
  if (values.length === 0) return;
  if (field.type === "string[]") {
    const current = Array.isArray(params[field.name]) ? (params[field.name] as unknown[]) : [];
    params[field.name] = [...current, ...values];
    return;
  }
  if (!(field.name in params)) params[field.name] = values[0];
}

function foldAliases(method: ApiAltMethod, params: Record<string, unknown>): Record<string, unknown> {
  const next = { ...params };
  const profileField = method.params.find((param) => param.normalizer === "linkedinProfile");
  const companyField = method.params.find((param) => param.normalizer === "linkedinCompany");
  if (!profileField && !companyField) return defined(params);
  const profileValues = takeAliases(next, PROFILE_ALIASES.filter((key) => key !== profileField?.name));
  const companyValues = takeAliases(
    next,
    COMPANY_ALIASES.filter((key) => key !== companyField?.name && key !== profileField?.name),
  );
  if (profileField) pushField(next, profileField, profileValues);
  if (companyField) pushField(next, companyField, companyValues);
  else if (profileField?.type === "string[]") {
    const urls = companyValues.map((value) => {
      const company = linkedinCompany(value);
      return company?.url ?? value;
    });
    pushField(next, profileField, urls);
  }
  return next;
}

function normalizeScalar(param: ApiAltParam, value: unknown, context: NormalizeContext | undefined): unknown {
  if (param.normalizer === "limit") return normalizeLimit(value, param.max ?? 100);
  if (param.normalizer === "date") return normalizeDate(value);
  if (param.normalizer === "url") return normalizeUrl(value);
  if (param.normalizer === "linkedinCompany") return linkedinCompany(value, context);
  if (param.normalizer === "linkedinProfile") {
    if (typeof value === "string" && looksLikeCompany(value)) return linkedinCompany(value, context);
    return linkedinProfile(value);
  }
  if (param.type === "number" && typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return value;
}

function materialize(param: ApiAltParam, value: unknown, asUrl: boolean): unknown {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  const record = value as { publicId?: string; url?: string; slug?: string; id?: string };
  if (!record.url && !record.publicId && !record.slug && !record.id) return value;
  if (asUrl) return record.url;
  if (param.normalizer === "linkedinCompany") return record.slug || record.id || record.url;
  if (param.normalizer === "linkedinProfile") return record.publicId || record.url;
  if (param.normalizer === "url") return record.url;
  return record.url ?? value;
}

function normalizeField(param: ApiAltParam, value: unknown, context: NormalizeContext | undefined): unknown {
  if (param.type === "string[]") {
    const list = Array.isArray(value) ? value : [value];
    return list.map((item) => materialize(param, normalizeScalar(param, item, context), true));
  }
  return materialize(param, normalizeScalar(param, value, context), false);
}

export function validateMethodParams(
  method: ApiAltMethod,
  params: Record<string, unknown>,
  context?: NormalizeContext,
): { params: Record<string, unknown> } | InvalidParams {
  const received = defined(params);
  const fail = (): InvalidParams => {
    const error: InvalidParams = {
      error: "INVALID_PARAMS",
      method: method.id,
      expected: expectedSummary(method),
      example: exampleCall(method),
      received,
    };
    logFailure(method.id, received);
    return error;
  };
  const folded = foldAliases(method, { ...received });
  const known = new Set(method.params.map((param) => param.name));
  if (Object.keys(folded).some((key) => !known.has(key))) return fail();
  const prepared: Record<string, unknown> = {};
  for (const param of method.params) {
    if (!(param.name in folded)) continue;
    const value = normalizeField(param, folded[param.name], context);
    if (param.normalizer && (value == null || (Array.isArray(value) && value.some((item) => item == null)))) return fail();
    prepared[param.name] = value;
  }
  const parsed = methodSchema(method).safeParse(prepared);
  if (!parsed.success) return fail();
  return { params: parsed.data as Record<string, unknown> };
}
