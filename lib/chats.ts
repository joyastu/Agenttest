import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

const TITLE_CHARS = 60;
const MODEL_MESSAGES = 20;

export type StoredToolEvents = {
  tools?: unknown;
  subagents?: unknown;
  plan?: unknown;
  usage?: unknown;
  connects?: unknown;
  approval?: unknown;
};

export function chatTitle(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= TITLE_CHARS) return flat || "New chat";
  return flat.slice(0, TITLE_CHARS).trimEnd();
}

export async function createChat(userId: string, agentId: string) {
  const agent = await prisma.agent.findFirst({
    where: { id: agentId, userId, isTemplate: false },
    select: { id: true },
  });
  if (!agent) return null;
  return prisma.chat.create({
    data: { userId, agentId, title: "New chat" },
    select: { id: true, agentId: true, title: true, updatedAt: true },
  });
}

export async function listChats(userId: string) {
  return prisma.chat.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    select: { id: true, agentId: true, title: true, updatedAt: true },
  });
}

export async function getOwnedChat(userId: string, chatId: string) {
  return prisma.chat.findFirst({
    where: { id: chatId, userId },
    select: { id: true, userId: true, agentId: true, title: true, updatedAt: true },
  });
}

export async function getChatWithMessages(userId: string, chatId: string) {
  const chat = await prisma.chat.findFirst({
    where: { id: chatId, userId },
    select: {
      id: true,
      agentId: true,
      title: true,
      updatedAt: true,
      messages: {
        orderBy: { createdAt: "asc" },
        select: { id: true, role: true, content: true, toolEvents: true, createdAt: true },
      },
    },
  });
  return chat;
}

export async function deleteOwnedChat(userId: string, chatId: string): Promise<boolean> {
  const result = await prisma.chat.deleteMany({ where: { id: chatId, userId } });
  return result.count > 0;
}

export async function addUserMessage(userId: string, chatId: string, content: string) {
  const chat = await getOwnedChat(userId, chatId);
  if (!chat) return null;
  const title = chat.title === "New chat" ? chatTitle(content) : chat.title;
  const [message] = await prisma.$transaction([
    prisma.message.create({
      data: { chatId, role: "user", content, toolEvents: {} },
      select: { id: true },
    }),
    prisma.chat.update({
      where: { id: chatId },
      data: { title, updatedAt: new Date() },
    }),
  ]);
  return message;
}

export async function openAssistantMessage(userId: string, chatId: string) {
  const chat = await getOwnedChat(userId, chatId);
  if (!chat) return null;
  return prisma.message.create({
    data: { chatId, role: "assistant", content: "", toolEvents: {} },
    select: { id: true },
  });
}

export async function saveAssistantMessage(
  userId: string,
  chatId: string,
  messageId: string | undefined,
  content: string,
  toolEvents: StoredToolEvents,
) {
  const chat = await getOwnedChat(userId, chatId);
  if (!chat) return;
  const events = toolEvents as Prisma.InputJsonValue;
  if (messageId) {
    const owned = await prisma.message.findFirst({
      where: { id: messageId, chatId, chat: { userId } },
      select: { id: true },
    });
    if (owned) {
      await prisma.message.update({
        where: { id: owned.id },
        data: { content, toolEvents: events },
      });
      await prisma.chat.update({ where: { id: chatId }, data: { updatedAt: new Date() } });
      return;
    }
  }
  const latest = await prisma.message.findFirst({
    where: { chatId, role: "assistant", chat: { userId } },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  if (latest) {
    await prisma.message.update({
      where: { id: latest.id },
      data: { content, toolEvents: events },
    });
  } else {
    await prisma.message.create({
      data: { chatId, role: "assistant", content, toolEvents: events },
    });
  }
  await prisma.chat.update({ where: { id: chatId }, data: { updatedAt: new Date() } });
}

export async function latestAssistant(userId: string, chatId: string) {
  return prisma.message.findFirst({
    where: { chatId, role: "assistant", chat: { userId } },
    orderBy: { createdAt: "desc" },
    select: { id: true, content: true, toolEvents: true },
  });
}

export async function recentModelMessages(userId: string, chatId: string, limit = MODEL_MESSAGES) {
  const rows = await prisma.message.findMany({
    where: { chatId, chat: { userId }, content: { not: "" } },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: { role: true, content: true },
  });
  return rows.reverse().map((row) => ({
    role: row.role === "assistant" ? ("assistant" as const) : ("user" as const),
    content: row.content,
  }));
}
