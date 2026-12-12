import type { StructuredToolInterface } from "@langchain/core/tools";
import { tool } from "langchain";
import type { LoadedTools } from "@/lib/composio";
import {
  authorLabel,
  createPost,
  deletePost,
  getMyProfile,
  listMyOrganizations,
  personUrn,
  uploadOwnedImage,
} from "@/lib/linkedin/client";
import { linkedInConnected } from "@/lib/linkedin-oauth";
import { organizationUrn } from "@/lib/linkedin/protocol";
import { saveEntity, type EntityInput } from "@/lib/entities";
import { toolInputSchemas } from "@/lib/tools/schemas";

export const LINKEDIN_APPROVAL_TOOLS = [
  "linkedin_create_member_post",
  "linkedin_create_organization_post",
  "linkedin_delete_post",
];

async function remember(input: EntityInput) {
  try {
    await saveEntity(input);
  } catch (error) {
    console.error("[entity] save failed", error instanceof Error ? error.message : "error");
  }
}

function failed(error: unknown): string {
  const message = error instanceof Error && error.message ? error.message : "LinkedIn request failed.";
  return JSON.stringify({ success: false, error: message });
}

export function linkedInTools(userId: string): StructuredToolInterface[] {
  const getProfile = tool(
    async () => {
      try {
        const profile = await getMyProfile(userId);
        await remember({
          userId,
          type: "linkedin_member",
          key: profile.id,
          fields: { id: profile.id },
          label: profile.fullName || profile.id,
          source: "linkedin_get_profile",
        });
        return JSON.stringify({ success: true, ...profile });
      } catch (error) {
        return failed(error);
      }
    },
    {
      name: "linkedin_get_profile",
      description: "Read the connected LinkedIn member: id, first name, last name, and full name. No inputs.",
      schema: toolInputSchemas.linkedin_get_profile,
    },
  );

  const listOrgs = tool(
    async (args) => {
      try {
        const organizations = await listMyOrganizations(userId, args);
        for (const organization of organizations) {
          const slug = organization.vanityName || "";
          await remember({
            userId,
            type: "linkedin_org",
            key: organization.id,
            fields: {
              id: organization.id,
              ...(slug ? { slug } : {}),
              url: `https://www.linkedin.com/company/${slug || organization.id}/`,
              urn: organization.urn,
            },
            label: organization.name || slug || organization.id,
            source: "linkedin_list_my_organizations",
          });
        }
        return JSON.stringify({ success: true, count: organizations.length, organizations });
      } catch (error) {
        return failed(error);
      }
    },
    {
      name: "linkedin_list_my_organizations",
      description:
        "List LinkedIn company pages the connected member administers. Defaults to ADMINISTRATOR and APPROVED. Each page includes id, name, and vanityName. Use id as organizationId when posting. Use vanityName as the company slug for data tools.",
      schema: toolInputSchemas.linkedin_list_my_organizations,
    },
  );

  const createMember = tool(
    async (args) => {
      try {
        const personId = args.personId?.trim() || (await getMyProfile(userId)).id;
        const author = personUrn(personId);
        const created = await createPost(userId, author, { ...args, author }, args.mediaId);
        return JSON.stringify({ success: true, postUrn: created.postUrn, statusCode: created.statusCode });
      } catch (error) {
        return failed(error);
      }
    },
    {
      name: "linkedin_create_member_post",
      description:
        "Publish a post as the connected LinkedIn member. Pass the commentary exactly as it should read, including hashtags and parentheses. personId is optional and defaults to the connected member. Publishing waits for approval.",
      schema: toolInputSchemas.linkedin_create_member_post,
    },
  );

  const createOrg = tool(
    async (args) => {
      try {
        const author = organizationUrn(args.organizationId);
        const created = await createPost(userId, author, { ...args, author }, args.mediaId);
        return JSON.stringify({ success: true, postUrn: created.postUrn, statusCode: created.statusCode });
      } catch (error) {
        return failed(error);
      }
    },
    {
      name: "linkedin_create_organization_post",
      description:
        "Publish a post as a LinkedIn company page the member administers. organizationId is the page id or urn:li:organization:{id}. Pass commentary exactly, including hashtags and parentheses. Publishing waits for approval.",
      schema: toolInputSchemas.linkedin_create_organization_post,
    },
  );

  const removePost = tool(
    async (args) => {
      try {
        const deleted = await deletePost(userId, args.postUrn);
        return JSON.stringify({ success: true, statusCode: deleted.statusCode });
      } catch (error) {
        return failed(error);
      }
    },
    {
      name: "linkedin_delete_post",
      description:
        "Delete a LinkedIn post by postUrn (for example urn:li:share:123). Deleting an already-deleted post still succeeds. Deletion waits for approval.",
      schema: toolInputSchemas.linkedin_delete_post,
    },
  );

  const upload = tool(
    async (args) => {
      try {
        const uploaded = await uploadOwnedImage(userId, args.ownerUrn, args.imageUrl, args.altText);
        return JSON.stringify({ success: true, imageUrn: uploaded.imageUrn, altText: uploaded.altText ?? args.altText ?? "" });
      } catch (error) {
        return failed(error);
      }
    },
    {
      name: "linkedin_upload_image",
      description:
        "Upload a public jpg, gif, or png to LinkedIn. ownerUrn is urn:li:person:{id} or urn:li:organization:{id} and must be the same author as the post that will use the image. Returns imageUrn.",
      schema: toolInputSchemas.linkedin_upload_image,
    },
  );

  return [getProfile, listOrgs, createMember, createOrg, removePost, upload];
}

export async function linkedInAuthorFor(
  userId: string,
  toolName: string,
  args: Record<string, unknown>,
): Promise<string | undefined> {
  return authorLabel(userId, toolName, args);
}

export async function withLinkedIn(loaded: LoadedTools): Promise<LoadedTools> {
  const label = "LinkedIn";
  const connected = await linkedInConnected(loaded.userId);
  if (!connected) {
    return {
      ...loaded,
      missing: loaded.missing.includes(label) ? loaded.missing : [...loaded.missing, label],
    };
  }
  return {
    ...loaded,
    extraTools: [...loaded.extraTools, ...linkedInTools(loaded.userId)],
    actionTools: [...loaded.actionTools, ...LINKEDIN_APPROVAL_TOOLS],
    connected: loaded.connected.includes(label) ? loaded.connected : [...loaded.connected, label],
    missing: loaded.missing.filter((item) => item !== label),
  };
}
