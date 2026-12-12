# LinkedIn native actions (handoff)

AgentsHub posts to LinkedIn through **developer-authored platform nodes** that call LinkedIn's official REST API (`https://api.linkedin.com/rest/*`) with the user's own OAuth token. These nodes are Composio-independent. LinkedIn is the only entry in `PLATFORM_REGISTRY`.

This file is a map of that system. Read it before changing posting, org listing, image upload, the connect flow, or Trainer routing onto these actions.

Repo root for all paths below: `AgentsHub/`.

---

## Three LinkedIn systems

These share the LinkedIn name and must stay separate.

| System | What it does | Credential | Env |
| --- | --- | --- | --- |
| **Platform actions** (`platform.linkedin.*`) | The connected member reads their profile, lists company pages they administer, and creates, deletes, or images posts. Official LinkedIn REST. | Postgres `credentials` row, `type = platform:linkedin` | `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET` |
| **Sign in with LinkedIn** | Login / signup only (OpenID Connect). Creates an AgentsHub user. Stores no platform credential and cannot post. | none | `LINKEDIN_AUTH_CLIENT_ID`, `LINKEDIN_AUTH_CLIENT_SECRET`, `LINKEDIN_AUTH_REDIRECT_URI` |
| **Scrapers** (`scraper.linkedin_*`) | Public LinkedIn data via the ApiAlt scraper client (profiles, jobs, search, comments, and extra catalog methods). The user's LinkedIn OAuth token is not used. | none (server scraper credentials) | scraper provider env, not the LinkedIn OAuth app |

Sign-in code: `apps/api/src/services/auth/linkedin-oauth.service.ts`, routes `GET /auth/linkedin` and `GET /auth/linkedin/callback`. Scopes: `openid profile email`. Userinfo: `https://api.linkedin.com/v2/userinfo`.

Platform connect code: `apps/api/src/services/platforms/platform-oauth.service.ts`.

---

## Action catalog

Every action is a `NodeDefinition` plus a handler. `id` is the tool id Trainer and the skill canvas use. `executionKey` is what the worker looks up in `WORKER_NODES`.

| Tool id | Execution key | Side effect | Irreversible | LinkedIn call |
| --- | --- | --- | --- | --- |
| `platform.linkedin.get_profile` | `platform_linkedin_get_profile` | read | no | `GET /rest/me` |
| `platform.linkedin.list_managed_organizations` | `platform_linkedin_list_managed_organizations` | read | no | `GET /rest/organizationAcls?q=roleAssignee` |
| `platform.linkedin.create_member_post` | `platform_linkedin_create_member_post` | write | yes | `POST /rest/posts` |
| `platform.linkedin.create_organization_post` | `platform_linkedin_create_organization_post` | write | yes | `POST /rest/posts` |
| `platform.linkedin.delete_member_post` | `platform_linkedin_delete_member_post` | write | yes | `DELETE /rest/posts/{urn}` |
| `platform.linkedin.delete_organization_post` | `platform_linkedin_delete_organization_post` | write | yes | `DELETE /rest/posts/{urn}` |
| `platform.linkedin.upload_image` | `platform_linkedin_upload_image` | write | no | `POST /rest/images?action=initializeUpload`, then `PUT` the bytes |

Scope each action is written for (`packages/nodes/src/definitions/platforms/platform-registry.ts`):

- `r_basicprofile` — Get My Profile
- `rw_organization_admin` — List My Organizations
- `w_member_social` — member create, member delete, member-owned image upload
- `w_organization_social` — organization create, organization delete, org-owned image upload

All seven nodes declare `credentialTypes: ['platform:linkedin']` and `platformGroup.slug = 'linkedin'`.

### Get My Profile

No inputs besides the connected account.

`data` shape: `{ success, id, firstName, lastName, fullName }`.

`id` is the member id. `personUrn()` accepts that bare id or an already-formed `urn:li:person:{id}` and will not double-prefix.

### List My Organizations

Query (defaults applied in the handler): `q=roleAssignee`, `role=ADMINISTRATOR`, `state=APPROVED`, `count=10`, `start=0`.

Role enum: `ADMINISTRATOR`, `CONTENT_ADMIN`, `DIRECT_SPONSORED_CONTENT_POSTER`, `RECRUITING_POSTER`, `LEAD_GEN_FORMS_MANAGER`, `ANALYST`, `CURATOR`.

State enum: `APPROVED`, `REQUESTED`, `PENDING_DELETION`, `REVOKED`, `HISTORICAL`.

`data` shape: `{ success, count, organizations: [{ id, urn, role, state }] }`.

The org URN is read from `organization`, then `organizationTarget`, then `organizationalTarget` (LinkedIn's own examples disagree on the field name). `organizationUrn()` accepts a bare numeric id or `urn:li:organization:{id}`.

### Create Member Post / Create Organization Post

Same Posts API body. The author differs:

- Member: `author = personUrn(personId)`. Required: `personId`, `commentary` (max 3000).
- Organization: `author = organizationUrn(organizationId)`. Required: `organizationId`, `commentary` (max 3000).

Shared optional fields (`LINKEDIN_POST_OPTION_PROPERTIES` in `shared.ts`):

| Field | Meaning |
| --- | --- |
| `mediaId` | Image. A public `http(s)` URL is uploaded inline and replaced with `urn:li:image:{id}`. An existing `urn:li:*` is sent as-is. Anything else fails. Image content wins over a link/article when both are set. |
| `mediaAltText` | Alt text, only when an image is attached. |
| `visibility` | `PUBLIC` (default), `CONNECTIONS`, `LOGGED_IN`, `CONTAINER`. |
| `feedDistribution` | `MAIN_FEED` (default) or `NONE` (dark post, not shown organically). |
| `isReshareDisabledByAuthor` | Boolean, default false. String `"true"` / `"false"` are coerced. |
| `contentCallToActionLabel` | Optional CTA enum: `APPLY`, `DOWNLOAD`, `VIEW_QUOTE`, `LEARN_MORE`, `SIGN_UP`, `SUBSCRIBE`, `REGISTER`, `JOIN`, `ATTEND`, `REQUEST_DEMO`, `SEE_MORE`, `BUY_NOW`, `SHOP_NOW`. Blank means no button. |
| `contentLandingPage` | Required by LinkedIn when a CTA label is set. |
| `articleSource` | Turns the post into a link/article share. |
| `articleTitle` | Required when `articleSource` is set. The handler rejects a link URL with no title before calling LinkedIn. |
| `articleDescription` | Optional link description. |
| `articleThumbnail` | `urn:li:image:{id}` only. A raw image URL is not accepted here. |

Success `data`: `{ success, postUrn, statusCode }`. `postUrn` is the `x-restli-id` response header (LinkedIn returns 201 with an empty body). Pass that URN to the matching delete action.

Posted body (`buildLinkedInPostBody`):

```json
{
  "author": "urn:li:person:… or urn:li:organization:…",
  "commentary": "<littleText-escaped text>",
  "visibility": "PUBLIC",
  "distribution": {
    "feedDistribution": "MAIN_FEED",
    "targetEntities": [],
    "thirdPartyDistributionChannels": []
  },
  "lifecycleState": "PUBLISHED",
  "isReshareDisabledByAuthor": false
}
```

`content.media` or `content.article` is added only when those fields survive blank-stripping. Empty strings are omitted; LinkedIn 422s on `""` for enum fields. Templates such as `{{ input.callToAction }}` are rendered **before** the blank check, so an unfilled optional input does not get sent as `""`.

### Delete Member Post / Delete Organization Post

Required: `postUrn` (example `urn:li:share:1234567890`). The URN is a path segment, so the handler `render`s it and `encodeURIComponent`s it. `executeHttpRequest` does not encode path segments.

Headers include `X-RestLi-Method: DELETE` (Rest.li requires it).

Success `data`: `{ success, statusCode }` (204 on success). Node copy says deletion is idempotent: deleting an already-deleted post still returns success.

### Upload Image

Required: `ownerUrn` (`urn:li:person:{id}` or `urn:li:organization:{id}`), `imageUrl` (public jpg/gif/png URL). Optional `altText` is echoed back and is **not** sent to the Images API.

Flow in `upload-image-core.ts`:

1. `POST /rest/images?action=initializeUpload` with `{ initializeUploadRequest: { owner } }`.
2. SSRF-check `imageUrl` via `assertPublicHttpUrl`, fetch the bytes.
3. `PUT` those bytes to LinkedIn's `uploadUrl` **with** the OAuth bearer (images require it; videos do not).

Success `data`: `{ success: true, imageUrn, altText }`. The image must be owned by the same entity that will author the post.

Create-post handlers call this same function when `mediaId` looks like an HTTP URL, so a one-off image does not need a separate Upload Image node. Use the standalone action when the same URN should be reused.

---

## LinkedIn protocol rules (do not drop these)

File: `packages/nodes/src/definitions/platforms/linkedin/shared.ts`.

**Version header.** Every `/rest/*` call sends `LinkedIn-Version: YYYYMM` and `X-Restli-Protocol-Version: 2.0.0`. Default version is `202606`, overridable with `LINKEDIN_API_VERSION`. LinkedIn rejects versions older than about 12 months with `426 Upgrade Required`.

**littleText.** `commentary` is littleText. Unescaped reserved characters make LinkedIn **silently truncate** the published text at the first one, and the API still returns 201. Reserved set: `| { } @ [ ] ( ) < > # * _ ~` and `\`. `escapeLinkedInLittleText` escapes `\` first, then the rest. Hashtags and parentheses in post text depend on this.

**Errors.** LinkedIn bodies look like `{ message, status, code, serviceErrorCode }`. Handlers pull `message` (and `code`) via `extractLinkedInErrorMessage` so the run shows the real reason, not only `HTTP 422`.

**Token exchange.** LinkedIn's token endpoint requires `application/x-www-form-urlencoded`, not JSON. Both the connect callback and the refresh path already do this.

---

## How a run executes

```
Skill canvas node
  toolId:        platform.linkedin.create_member_post
  executionKey:  platform_linkedin_create_member_post
  config:        { credentialId, personId, commentary, ...flat fields }
        │
        ▼
apps/worker executeNodeActivity
  handler = WORKER_NODES[executionKey]     (@repo/nodes/handlers)
  resolvePlatformToken(credentialId, userId)   if the token is near expiry
        │
        ▼
Handler
  resolveAccessToken(context, 'linkedin', 'oauth2', credentialId)
  executeHttpRequest({ url, method, headers, body, credentials: { accessToken } })
        │
        ▼
Return { status: 'completed', data: { ... } }
```

`executeHttpRequest` (`packages/nodes/src/definitions/http/http-execute.ts`) injects `Authorization: Bearer <accessToken>`, applies SSRF checks, and throws on non-2xx with `err.httpResult`.

**Return shape.** `slimNodeResultForTemporal` keeps only top-level `status`, `data`, `error`, `text`, `console`, `app`, `tool`, `duration`, `timestamp`, `progress`. Anything else is dropped before the UI and downstream `{{ node.data.* }}` templates see it. Mapped fields belong inside `data`. `createPlatformActionHandler` already wraps `mapResponse` that way. Custom handlers (both create-post handlers and upload) do it by hand.

**Missing account.** If `config.credentialId` is empty the handler returns `{ status: 'failed', error: 'Connect a linkedin account…' }` and does not call LinkedIn.

**Token refresh.** `apps/worker/src/credentialResolver.ts` `resolvePlatformToken`:

- Loads the credential if the user owns it or shares a team that owns it.
- Returns `access_token` when `expires_at` is missing or more than 60 seconds in the future.
- Otherwise POSTs `grant_type=refresh_token` to the platform `tokenUrl`, re-encrypts, and returns the new access token.
- If the access token is expired and there is no `refresh_token`, it throws and the user must reconnect.

The worker passes `resolvePlatformToken` on the tool context (`apps/worker/src/temporal/activities.ts`). OAuth platform handlers use that, not the generic `resolveCredential` decrypt, so refresh actually runs.

**Writes and approval.** `sideEffect: 'write'` makes `skillWorkflowHasSideEffects` treat the skill as a write. `irreversible: true` on create and delete makes `skillWorkflowIsIrreversible` true (`packages/nodes/src/skill-tool-contract.ts` via `platformNodeIsIrreversible`). Operative V2 uses that flag so scheduled or webhook runs hold irreversible actions for the owner. Upload Image is a write and is not marked irreversible.

**One account per skill.** `packages/shared/src/skill-credential-overrides.ts` groups every `platform.linkedin.*` node in a workflow under `platform:linkedin`. Stamping an account writes `config.credentialId` onto all of them.

---

## Connect flow (the posting app)

Registry: `packages/nodes/src/definitions/platforms/platform-registry.ts`.

| Piece | Value |
| --- | --- |
| Authorize | `https://www.linkedin.com/oauth/v2/authorization` |
| Token | `https://www.linkedin.com/oauth/v2/accessToken` |
| Redirect | `${NEXT_PUBLIC_API_URL or http://localhost:3001}/platforms/linkedin/oauth/callback` |
| Scopes | `rw_organization_admin w_organization_social r_basicprofile w_member_social` |
| Stored type | `platform:linkedin` |
| Stored secret | AES-GCM encrypted `{ access_token, refresh_token?, expires_at? }` |

Routes (`apps/api/src/routes/platforms.routes.ts`, mounted at `/platforms`):

- `GET /platforms` — registry plus connected counts and action names. Workspace-authenticated.
- `GET /platforms/oauth/authorize-url?slug=linkedin` — signed state (`userId`, `slug`, optional `teamId`) and the authorize URL. Frontend opens it in a popup.
- `GET /platforms/:slug/oauth/callback` — public, CSRF-exempt. Exchanges the code, labels the account from `GET /rest/me` (`LinkedIn · Jane Doe`, or `LinkedIn #N`), inserts the credential. Popup closes on success.
- `POST /platforms/:slug/connect` — static API key / bearer only. LinkedIn is OAuth2, so this route rejects it.

UI:

- Integrations: `apps/web/src/components/connections/ConnectionsPage.tsx` (`connectNativeOAuth`).
- Skill node settings: `apps/web/src/components/builder/PlatformCredentialSettings.tsx`. Credential fields are never free-text inputs.
- If the node has no `credentialId` and the user has exactly one `platform:linkedin` credential, `UnifiedSidebar.tsx` auto-writes that id onto the node.

Provisioning (`apps/api/src/services/skills/skill-provisioner.service.ts`) looks up the first valid `platform:linkedin` credential when `source === 'native'` and puts it on `setup.credentialId`. The skill graph stores action fields **flat** on `config` (not under `actionParams`). `credential` config fields are excluded from skill inputs (`SKIP_NATIVE_CONFIG_TYPES` in `packages/nodes/src/schema-driven-skill-inputs.ts`), so the account is chosen in the UI, not passed as `{{ input.credentialId }}`.

---

## How Trainer picks these actions

`apps/api/src/modules/agent-builder/linkedin-native-routing.ts`.

`LINKEDIN_NATIVE_ROUTING` defaults **on**. Set it to `false`, `0`, or `off` to leave LinkedIn on the old Composio/Apify path.

Routing trusts an **exact tool id** already chosen by the planner (`nativeToolId` or `confirmedMatch`). It does not keyword-map "post" or "scrape posts" onto a node. `detectLinkedInNativeToolIdFromMessage` only matches when the message literally contains a tool id.

When a tool normalizes to native LinkedIn, the result is:

```ts
{
  type: 'native',
  platform: 'LinkedIn',
  nativeToolId,          // exact id
  confirmedMatch,        // same id
  composioAppSlug: null,
}
```

Trainer prompt rules (`apps/api/src/modules/agent-builder/trainer-platform-guide.ts`, section "1b"):

- "post to LinkedIn" / "my LinkedIn" / first person → `platform.linkedin.create_member_post`. `personId` is an input on that skill. Add Get My Profile only when the user asked to look up the profile.
- "company page" / "organisation" / "our org" → `platform.linkedin.create_organization_post`. `organizationId` is an input. Add List My Organizations only when the user asked to list pages.
- Do not attach member prerequisites to an org post, or the reverse.
- LinkedIn posting stays on `platform.linkedin.*`. Public LinkedIn data stays on `scraper.linkedin_*`. Say "via our LinkedIn integration" for those, and "via Apify" only for Apify-only scrapes.
- The planner must copy the exact tool id into `catalogSlug`. `searchNativeTools` / `listNativeTools` read `apps/api/src/modules/agent-builder/native-catalog.ts`, which builds entries from `NODE_REGISTRY`.

`nativeCapabilityClass`: write-side-effect platform nodes are `action`; reads are `read`. `requiresConnection` is true for every `platform.*` id.

**Plain-text posts.** `sanitizeLinkedInPostProvisioning` in `apps/api/src/services/skills/skill-provision-normalize.ts` strips link fields (`articleSource`, `articleTitle`, `articleDescription`, `articleThumbnail`), image fields (`mediaId`, `mediaAltText`), and CTA fields unless the goal text asks for a link, an image, or a CTA. A link URL stored without a title is dropped entirely. `PROVISION_LINKEDIN_POST_PROMPT` tells the provisioner LLM the same rule: default to `commentary` plus `personId` or `organizationId`.

Skill canvas for a native action is three nodes: `skill.input` → the platform node (`toolId` = the `platform.linkedin.*` id, `executionKey` = `platform_linkedin_*`, config keys flat) → `skill.output`. Output mapping prefers declared `outputSchema` keys such as `data.postUrn`.

---

## File map

Definitions and handlers live in `@repo/nodes`. Apps import `dist/` only. After editing this package, rebuild it (`pnpm --filter @repo/nodes build` from `AgentsHub/`) before the worker or API typecheck will see the change.

| Path | Role |
| --- | --- |
| `packages/nodes/src/definitions/platforms/platform-registry.ts` | OAuth URLs, scopes, env var **names** |
| `packages/nodes/src/definitions/platforms/platform-side-effects.ts` | `PLATFORM_NODES` list; `sideEffect` / `irreversible` lookup |
| `packages/nodes/src/definitions/platforms/platform-action-handler.ts` | Declarative handler factory + `resolveAccessToken` |
| `packages/nodes/src/definitions/platforms/linkedin/shared.ts` | Version header, littleText, URN helpers, shared post fields |
| `packages/nodes/src/definitions/platforms/linkedin/build-post-body.ts` | Posts API JSON |
| `packages/nodes/src/definitions/platforms/linkedin/upload-image-core.ts` | Image init + byte upload |
| `packages/nodes/src/definitions/platforms/linkedin/*.ts` | One node definition per action |
| `packages/nodes/src/definitions/platforms/linkedin/*.handler.ts` | One handler per action |
| `packages/nodes/src/definitions.ts` | Re-exports the seven nodes, registry, `linkedinRestHeaders` |
| `packages/nodes/src/node-registry.ts` | `NODE_REGISTRY` (builder palette + catalog) |
| `packages/nodes/src/handlers.ts` | `WORKER_NODES` executionKey → handler |
| `apps/worker/src/nodes/index.ts` | Re-exports `@repo/nodes/handlers` and warns if a registry node has no handler |
| `apps/worker/src/credentialResolver.ts` | `resolvePlatformToken` |
| `apps/api/src/services/platforms/platform-oauth.service.ts` | Authorize URL, callback, encrypted insert |
| `apps/api/src/routes/platforms.routes.ts` | `/platforms` HTTP |
| `apps/api/src/modules/agent-builder/linkedin-native-routing.ts` | Exact-id native routing + prompt catalog |
| `apps/api/src/modules/agent-builder/trainer-platform-guide.ts` | Member vs organization prompt rules |
| `apps/api/src/modules/agent-builder/native-catalog.ts` | Trainer search/list of native tools |
| `apps/api/src/services/skills/skill-provisioner.service.ts` | Builds the skill graph and attaches `platform:linkedin` |
| `apps/api/src/services/skills/skill-provision-normalize.ts` | Strips unused post options |
| `packages/shared/src/skill-credential-overrides.ts` | One LinkedIn account stamped across every LinkedIn node in a skill |
| `apps/web/src/components/connections/ConnectionsPage.tsx` | Integrations connect popup |
| `apps/web/src/components/builder/PlatformCredentialSettings.tsx` | Node account picker |
| `apps/web/src/components/builder/UnifiedSidebar.tsx` | Auto-link the sole LinkedIn account |

Get Profile and List Organizations and both deletes use `createPlatformActionHandler`. Create-post and Upload Image are custom handlers because they do more than one HTTP call (inline image upload, URN validation, link-title check).

---

## Adding or changing an action

1. Copy `get-profile.ts` + `get-profile.handler.ts` (declarative) or a create-post handler (multi-step).
2. Set `id`, `executionKey` (`platform_linkedin_<snake>`), `sideEffect` (`read` or `write`), and `irreversible: true` when the call cannot be undone.
3. Put custom payload fields inside the returned `data` object.
4. Register the node in **all** of: `platform-side-effects.ts` (`PLATFORM_NODES`), `definitions.ts`, `node-registry.ts`, `handlers.ts` (`WORKER_NODES`).
5. Add the id to `LINKEDIN_NATIVE_TOOLS` and to `formatLinkedInNativeCatalogForPrompt` in `linkedin-native-routing.ts`. The trainer prompt is the only place the planner learns the id. There is no keyword fallback.
6. If the action needs a new OAuth scope, add it to `PLATFORM_REGISTRY` scopes. Existing users must reconnect; old tokens will not grow scopes by themselves.
7. Rebuild `@repo/nodes`.
8. `platform-side-effects.test.ts` fails if a `PLATFORM_NODES` entry omits `sideEffect`.

Do not add a LinkedIn action as a Composio tool, an HTTP skill node, or a scraper. Trainer policy (`trainer-build-policy.ts`) allows `platform.*` and `scraper.*` and forbids `logic.http` / `logic.code` during agent builds.

---

## Scrapers (sibling, not these actions)

Handwritten nodes (their own handler files):

- `scraper.linkedin_profile`
- `scraper.linkedin_company`
- `scraper.linkedin_jobs`
- `scraper.linkedin_search` (universal search; `category` includes posts)
- `scraper.linkedin_post_comments`

Extra ApiAlt methods become `scraper.<api with . and - turned into _>` via `apialtNodeId` in `packages/nodes/src/definitions/scrapers/apialt-catalog.ts` (for example `linkedin.post-search` → `scraper.linkedin_post_search`). Methods with `existing: true` are the handwritten ones and are not duplicated.

`access: 'enterprise'` is set on `linkedin.send-connection`, `linkedin.accept-connection`, `linkedin.send-message`, `linkedin.follow`, `linkedin.sales-nav-lead-search`, and `linkedin.sales-nav-account-search`. Node generation does **not** turn that flag into `adminOnly` (`adminOnly` is only applied to `misc.*`). Those methods still become scraper nodes. They are not the official posting API and they do not use `platform:linkedin`.

---

## Tests that lock this behavior

- `packages/nodes/src/definitions/platforms/linkedin/build-post-body.test.ts` — littleText escaping, blank CTA omission.
- `packages/nodes/src/definitions/platforms/platform-side-effects.test.ts` — every LinkedIn node has the expected read/write label.
- `apps/api/src/modules/agent-builder/linkedin-native-routing.test.ts` — exact tool id routing.
- `apps/api/src/modules/agent-builder/native-catalog.test.ts` — `platform.linkedin.create_member_post` is public and classed as `action`.
- `packages/nodes/src/definitions/scrapers/apialt-catalog.test.ts` — enterprise scraper method list (scrapers, not platform actions).

---

## Env checklist

| Variable | Used by |
| --- | --- |
| `LINKEDIN_CLIENT_ID` | Platform connect + token refresh |
| `LINKEDIN_CLIENT_SECRET` | Platform connect + token refresh |
| `LINKEDIN_API_VERSION` | Optional override of `LinkedIn-Version` (default `202606`) |
| `LINKEDIN_NATIVE_ROUTING` | Optional. Unset means native routing is on |
| `LINKEDIN_AUTH_CLIENT_ID` | Sign-in app only |
| `LINKEDIN_AUTH_CLIENT_SECRET` | Sign-in app only |
| `LINKEDIN_AUTH_REDIRECT_URI` | Sign-in app only |
| `NEXT_PUBLIC_API_URL` | Platform OAuth redirect base (falls back to `http://localhost:3001`) |
| `ENCRYPTION_KEY` | Credential encrypt/decrypt (shared vault; do not change as a side effect) |
