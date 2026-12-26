import { normalizeChannel } from "@/components/ui/StatusBadge";

export type ConversationStatusKey = "answered" | "pending" | "flagged";

export function getChannelKey(conv: any): "discord" | "slack" | "telegram" | "web" {
  const raw = conv?.platform || conv?.sourcePlatform || conv?.channel || conv?.source || conv?.lastMessage?.platform;
  return normalizeChannel(raw) as "discord" | "slack" | "telegram" | "web";
}

export function getUserLabel(conv: any): string {
  return (
    conv?.userId?.username ||
    conv?.userId?.name ||
    conv?.userId?.email ||
    conv?.senderName ||
    conv?.username ||
    conv?.user ||
    (conv?.externalUserId ? `User ${String(conv.externalUserId).slice(-8)}` : "Anonymous")
  );
}

export function getUserHandle(conv: any): string {
  return conv?.userId?.email || conv?.senderEmail || conv?.userId?.handle || "";
}

export function getConversationSnippet(conv: any): string {
  return (
    conv?.lastMessage?.text ||
    conv?.lastMessage?.content ||
    conv?.subject ||
    conv?.text ||
    "Conversation"
  );
}

export function getConversationStatus(conv: any): ConversationStatusKey {
  if (conv?.flagged === true || conv?.isFlagged === true) return "flagged";
  const raw = String(conv?.status || "").toLowerCase();
  if (raw === "flagged" || raw === "moderated" || raw === "blocked" || raw === "spam") return "flagged";
  if (raw === "answered" || raw === "resolved" || raw === "auto-answered" || raw === "auto_answered" || raw === "closed") {
    return "answered";
  }
  if (raw === "pending" || raw === "escalated" || raw === "needs_human" || raw === "open" || raw === "unanswered") {
    return "pending";
  }
  if (conv?.needsHuman === true) return "pending";
  return "pending";
}

export function getStatusLabel(status: ConversationStatusKey): string {
  if (status === "answered") return "Auto-answered";
  if (status === "flagged") return "Flagged";
  return "Needs human";
}

export function getConfidence(conv: any): number | null {
  const candidates = [
    conv?.confidence,
    conv?.lastConfidence,
    conv?.lastMessage?.confidence,
    conv?.metadata?.confidence,
  ];
  for (const c of candidates) {
    if (typeof c === "number" && Number.isFinite(c)) {
      return c > 1 ? c / 100 : c;
    }
  }
  return null;
}

export function getConfidenceFromMessage(msg: any): number | null {
  const candidates = [msg?.confidence, msg?.similarity, msg?.metadata?.confidence, msg?.metadata?.similarity];
  for (const c of candidates) {
    if (typeof c === "number" && Number.isFinite(c)) {
      return c > 1 ? c / 100 : c;
    }
  }
  return null;
}

export function getFaqFromMessage(msg: any): string | null {
  if (!msg) return null;
  return (
    msg?.matchedFaq?.question ||
    msg?.faq?.question ||
    msg?.matchedFaqQuestion ||
    msg?.metadata?.matchedFaq ||
    msg?.metadata?.faqQuestion ||
    msg?.matchedQuestion ||
    null
  );
}

export function normalizeMessageRole(msg: any): "user" | "agent" | "human" {
  if (!msg) return "user";
  const type = String(msg.senderType || msg.sender || msg.role || "").toLowerCase();
  if (type === "agent" || type === "ai" || type === "bot" || msg.isBot === true) return "agent";
  if (type === "human" || type === "admin" || type === "operator" || msg.isHuman === true) return "human";
  return "user";
}
