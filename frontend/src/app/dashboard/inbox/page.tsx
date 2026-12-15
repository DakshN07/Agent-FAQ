"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Hash,
  MessageCircle,
  Send,
  Globe,
  Bot,
  User as UserIcon,
  BookOpen,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  ArrowLeft,
  Info,
  Database,
  Loader2,
  RefreshCw,
  X,
  ShieldCheck,
} from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useActiveEvent } from "@/components/dashboard/DashboardShell";
import {
  DashboardPage,
  LoadingState,
  ErrorState,
  NoEventState,
  SectionLabel,
} from "@/components/dashboard/PageChrome";
import {
  StatusBadge,
  CHANNEL_META,
  normalizeChannel,
} from "@/components/ui/StatusBadge";
import { MagneticButton, relativeTime } from "@/components/ui/MotionPrimitives";
import { SlideOverDrawer } from "@/components/ui/SlideOverDrawer";
import {
  getChannelKey,
  getConfidence,
  getConfidenceFromMessage,
  getFaqFromMessage,
  getStatusLabel,
  getConversationSnippet,
  getConversationStatus,
  getUserHandle,
  getUserLabel,
  normalizeMessageRole,
  type ConversationStatusKey,
} from "@/components/dashboard/utils";

type FilterKey = "All" | "Needs Human" | "Auto-Answered" | "Flagged";

const FILTERS: FilterKey[] = ["All", "Needs Human", "Auto-Answered", "Flagged"];

const CHANNEL_ICONS: Record<string, React.ComponentType<{ className?: string; strokeWidth?: number }>> = {
  discord: Hash,
  slack: MessageCircle,
  telegram: Send,
  web: Globe,
};

function statusTone(status: ConversationStatusKey): "success" | "warning" | "danger" {
  if (status === "answered") return "success";
  if (status === "flagged") return "danger";
  return "warning";
}

function messageText(m: any): string {
  return m?.text || m?.content || m?.message || "";
}

function formatClock(input: any): string {
  if (!input) return "";
  const d = new Date(input);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

/* ==========================================================================
   Context + One-click train panel
   ========================================================================== */

function ContextPanel({
  conv,
  messages,
  eventId,
  draftReply,
  threshold,
  onPromoted,
  embedded = false,
}: {
  conv: any;
  messages: any[];
  eventId: string;
  draftReply: string;
  threshold: number;
  onPromoted?: () => void;
  embedded?: boolean;
}) {
  const [promoting, setPromoting] = useState(false);
  const [promoted, setPromoted] = useState(false);
  const [promoteError, setPromoteError] = useState<string | null>(null);

  // Reset per conversation
  useEffect(() => {
    setPromoting(false);
    setPromoted(false);
    setPromoteError(null);
  }, [conv?._id]);

  if (!conv) return null;

  const channelKey = getChannelKey(conv);
  const meta = CHANNEL_META[normalizeChannel(channelKey)];
  const status = getConversationStatus(conv);
  const confidence = getConfidence(conv);

  const latestAgent = [...messages].reverse().find((m) => normalizeMessageRole(m) === "agent");
  const agentConfidence = getConfidenceFromMessage(latestAgent) ?? confidence;
  const matchedFaq =
    conv?.matchedFaq?.question ||
    conv?.faq?.question ||
    conv?.matchedFaqQuestion ||
    getFaqFromMessage(latestAgent) ||
    null;

  const latestUserMsg = [...messages].reverse().find((m) => normalizeMessageRole(m) === "user");
  const latestHumanMsg = [...messages].reverse().find((m) => normalizeMessageRole(m) === "human");

  const question = (latestUserMsg ? messageText(latestUserMsg) : getConversationSnippet(conv))?.trim() || "";
  const humanAnswer = (latestHumanMsg ? messageText(latestHumanMsg) : draftReply)?.trim() || "";
  const canPromote = Boolean(eventId && question && humanAnswer) && !promoted;

  const handlePromote = async () => {
    if (!canPromote || promoting) return;
    setPromoting(true);
    setPromoteError(null);
    try {
      await api.createFaq({
        eventId,
        question,
        answer: humanAnswer,
        platforms: channelKey === "web" ? [] : [channelKey],
      });
      setPromoted(true);
      onPromoted?.();
    } catch (e: any) {
      setPromoteError(e?.message || "Could not promote this thread to the knowledge base.");
    } finally {
      setPromoting(false);
    }
  };

  const userHandle = getUserHandle(conv);
  const conversationRef = String(conv._id || "").slice(-8);

  return (
    <div className={cn("flex h-full flex-col", embedded ? "" : "overflow-y-auto")}>
      <div className={cn("space-y-5", embedded ? "" : "p-4 sm:p-5")}>
        {/* User metadata */}
        <div>
          <SectionLabel>User &amp; source</SectionLabel>
          <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-indigo-400/25 bg-indigo-500/15 text-xs font-semibold text-indigo-200">
                {getUserLabel(conv).charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0">
                <div className="truncate text-[13px] font-medium text-zinc-100">{getUserLabel(conv)}</div>
                <div className="truncate font-mono text-[10px] text-zinc-500">
                  {userHandle || `guest · ${conversationRef}`}
                </div>
              </div>
            </div>
            <dl className="mt-3.5 space-y-2 border-t border-white/[0.06] pt-3 text-[11px]">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-zinc-500">Platform</dt>
                <dd className={cn("flex items-center gap-1.5 font-mono text-[10px]", meta.color)}>
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: meta.hex }} />
                  {meta.label}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-zinc-500">Status</dt>
                <dd>
                  <StatusBadge tone={statusTone(status)} dot>
                    {getStatusLabel(status)}
                  </StatusBadge>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-zinc-500">Last activity</dt>
                <dd className="font-mono text-[10px] text-zinc-300">
                  {relativeTime(conv.lastMessageAt || conv.updatedAt || conv.createdAt)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-zinc-500">Conversation</dt>
                <dd className="font-mono text-[10px] text-zinc-400">#{conversationRef}</dd>
              </div>
            </dl>
          </div>
        </div>

        {/* Retrieval reference */}
        <div>
          <SectionLabel>Retrieval context</SectionLabel>
          <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
            <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500">
              <Database className="h-3 w-3" strokeWidth={1.5} />
              Matched FAQ reference
            </div>
            <p className="mt-1.5 text-[12px] leading-snug text-zinc-200">
              {matchedFaq || "No FAQ match recorded for this thread."}
            </p>
            <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5">
              <span className="font-mono text-[10px] text-zinc-500">Similarity</span>
              {agentConfidence != null ? (
                <span
                  className={cn(
                    "rounded-full border px-2 py-0.5 font-mono text-[10px] tnum",
                    agentConfidence >= threshold
                      ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-300"
                      : "border-amber-500/25 bg-amber-500/10 text-amber-300"
                  )}
                >
                  {agentConfidence.toFixed(2)} {agentConfidence >= threshold ? "≥" : "<"} {threshold.toFixed(2)}
                </span>
              ) : (
                <span className="font-mono text-[10px] text-zinc-600">not recorded</span>
              )}
            </div>
          </div>
        </div>

        {/* One-click train */}
        <div>
          <SectionLabel>One-click train</SectionLabel>
          <div className="rounded-xl border border-indigo-500/20 bg-indigo-500/[0.045] p-3.5">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-indigo-400/25 bg-indigo-500/15">
                <Sparkles className="h-3.5 w-3.5 text-indigo-300" strokeWidth={1.5} />
              </span>
              <div>
                <div className="text-[12px] font-medium text-zinc-100">Promote to Knowledge Base</div>
                <div className="font-mono text-[10px] text-zinc-500">unknown Q → synced Qdrant FAQ</div>
              </div>
            </div>

            <div className="mt-3 space-y-2">
              <div className="rounded-lg border border-white/[0.06] bg-black/25 p-2.5">
                <div className="font-mono text-[9px] uppercase tracking-[0.12em] text-zinc-600">Question</div>
                <p className="mt-1 line-clamp-3 text-[11px] leading-relaxed text-zinc-300">
                  {question || "—"}
                </p>
              </div>
              <div className="rounded-lg border border-white/[0.06] bg-black/25 p-2.5">
                <div className="font-mono text-[9px] uppercase tracking-[0.12em] text-zinc-600">
                  Human answer
                </div>
                <p className="mt-1 line-clamp-3 text-[11px] leading-relaxed text-zinc-300">
                  {humanAnswer || "Send a reply in the thread to use it as the answer."}
                </p>
              </div>
            </div>

            {promoteError && (
              <p className="mt-2.5 flex items-start gap-1.5 text-[11px] leading-relaxed text-rose-300">
                <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" strokeWidth={1.5} />
                {promoteError}
              </p>
            )}

            {promoted ? (
              <motion.div
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-300"
              >
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
                Promoted &amp; synced to Qdrant as a new FAQ.
              </motion.div>
            ) : (
              <MagneticButton
                size="sm"
                onClick={handlePromote}
                disabled={!canPromote || promoting}
                className="mt-3 w-full"
                pull={3}
              >
                {promoting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.5} />
                    Syncing…
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" strokeWidth={1.5} />
                    Promote to Knowledge Base
                  </>
                )}
              </MagneticButton>
            )}
            {!canPromote && !promoted && (
              <p className="mt-2 font-mono text-[10px] leading-relaxed text-zinc-600">
                A question and a human reply are required before syncing.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ==========================================================================
   Live Inbox page
   ========================================================================== */

export default function LiveInboxPage() {
  const { eventId, ready } = useActiveEvent();

  const [conversations, setConversations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string>("");
  const [messages, setMessages] = useState<any[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [messagesError, setMessagesError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterKey>("All");
  const [replyText, setReplyText] = useState("");
  const [sendingReply, setSendingReply] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);
  const [sseConnected, setSseConnected] = useState(false);
  const [contextOpen, setContextOpen] = useState(false);
  const [faqs, setFaqs] = useState<any[]>([]);
  const [snippetsOpen, setSnippetsOpen] = useState(false);
  const [threshold, setThreshold] = useState(0.85);

  const selectedRef = useRef(selectedId);
  useEffect(() => {
    selectedRef.current = selectedId;
  }, [selectedId]);

  const threadEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Restore filter set by the command palette
  useEffect(() => {
    try {
      const stored = window.sessionStorage.getItem("agent_faq_inbox_filter");
      if (stored && (FILTERS as string[]).includes(stored)) {
        setFilter(stored as FilterKey);
        window.sessionStorage.removeItem("agent_faq_inbox_filter");
      }
    } catch {
      /* ignore */
    }
  }, []);

  const refreshConversations = useCallback(async () => {
    if (!eventId) return;
    try {
      setLoadError(null);
      const convs = await api.getConversations(eventId, undefined, 1, 50);
      const list = Array.isArray((convs as any)?.data)
        ? (convs as any).data
        : Array.isArray(convs)
          ? (convs as any)
          : [];
      setConversations(list);
      setSelectedId((prev) => {
        if (prev) return prev;
        let focus: string | null = null;
        try {
          focus = window.sessionStorage.getItem("agent_faq_focus_conversation");
          if (focus) window.sessionStorage.removeItem("agent_faq_focus_conversation");
        } catch {
          /* ignore */
        }
        if (focus && list.some((c: any) => String(c._id) === focus)) return focus;
        return list.length > 0 ? String(list[0]._id) : "";
      });
      try {
        window.dispatchEvent(new CustomEvent("agentfaq:inbox-updated"));
      } catch {
        /* ignore */
      }
    } catch (e: any) {
      setLoadError(e?.message || "Could not load conversations");
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  const reloadMessages = useCallback(
    async (convId: string, silent = false) => {
      if (!eventId || !convId) return;
      if (!silent) {
        setMessagesLoading(true);
        setMessagesError(null);
      }
      try {
        const res = await api.getMessages(eventId, convId);
        const list = Array.isArray((res as any)?.data)
          ? (res as any).data
          : Array.isArray(res)
            ? (res as any)
            : [];
        if (String(selectedRef.current) === String(convId)) {
          setMessages(list);
        }
      } catch (e: any) {
        if (!silent && String(selectedRef.current) === String(convId)) {
          setMessagesError(e?.message || "Could not load messages for this conversation.");
        }
      } finally {
        if (!silent) setMessagesLoading(false);
      }
    },
    [eventId]
  );

  // Event-scoped bootstrap
  useEffect(() => {
    if (!ready) return;
    if (!eventId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setSelectedId("");
    setConversations([]);
    setMessages([]);
    setReplyError(null);
    setReplyText("");
    setMessagesError(null);
    refreshConversations();

    api
      .getFaqs(eventId)
      .then((data) => setFaqs(Array.isArray(data) ? data : []))
      .catch(() => setFaqs([]));
    api
      .getSettings()
      .then((s) => {
        if (s?.similarityThreshold !== undefined) setThreshold(Number(s.similarityThreshold));
      })
      .catch(() => {});
  }, [ready, eventId, refreshConversations]);

  // Load thread when selection changes
  useEffect(() => {
    setReplyText("");
    setReplyError(null);
    setSnippetsOpen(false);
    setMessagesError(null);
    if (selectedId) {
      setMessages([]);
      reloadMessages(selectedId);
    } else {
      setMessages([]);
    }
  }, [selectedId, reloadMessages]);

  // Live inbox SSE stream
  useEffect(() => {
    if (!eventId) return;
    let es: EventSource | null = null;
    let reconnectTimer: number | null = null;
    let closed = false;

    const handleSse = (payload: any) => {
      const data = payload ?? {};
      refreshConversations();
      if (selectedRef.current && String(data.conversationId) === String(selectedRef.current)) {
        reloadMessages(selectedRef.current, true);
      }
    };

    const connect = () => {
      if (closed) return;
      try {
        es = new EventSource(api.getConversationStreamUrl(eventId));
        es.onopen = () => setSseConnected(true);
        es.addEventListener("message", (e) => {
          try {
            handleSse(JSON.parse((e as MessageEvent).data));
          } catch {
            /* ignore malformed */
          }
        });
        es.addEventListener("conversation", (e) => {
          try {
            handleSse(JSON.parse((e as MessageEvent).data));
          } catch {
            /* ignore malformed */
          }
        });
        es.onerror = () => {
          setSseConnected(false);
          es?.close();
          if (!closed) reconnectTimer = window.setTimeout(connect, 5000);
        };
      } catch {
        setSseConnected(false);
      }
    };
    connect();

    return () => {
      closed = true;
      setSseConnected(false);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      es?.close();
    };
  }, [eventId, refreshConversations, reloadMessages]);

  // Scroll thread to the newest message
  useEffect(() => {
    if (threadEndRef.current) {
      threadEndRef.current.scrollIntoView({ block: "end" });
    }
  }, [messages.length, selectedId]);

  const sendReply = async () => {
    const text = replyText.trim();
    if (!text || !selectedId || !eventId || sendingReply) return;
    setSendingReply(true);
    setReplyError(null);
    try {
      await api.sendManualReply(eventId, selectedId, text);
      setReplyText("");
      await Promise.all([refreshConversations(), reloadMessages(selectedId, true)]);
    } catch (e: any) {
      setReplyError(e?.message || "Could not send the reply.");
    } finally {
      setSendingReply(false);
    }
  };

  const activeConv = useMemo(
    () => conversations.find((c) => String(c._id) === String(selectedId)) || null,
    [conversations, selectedId]
  );

  const counts = useMemo(() => {
    const base: Record<ConversationStatusKey, number> = { answered: 0, pending: 0, flagged: 0 };
    conversations.forEach((c) => {
      base[getConversationStatus(c)] += 1;
    });
    return base;
  }, [conversations]);

  const filtered = useMemo(() => {
    return conversations.filter((c) => {
      const status = getConversationStatus(c);
      if (filter === "All") return true;
      if (filter === "Needs Human") return status === "pending";
      if (filter === "Auto-Answered") return status === "answered";
      return status === "flagged";
    });
  }, [conversations, filter]);

  const filterCount = (f: FilterKey): number => {
    if (f === "All") return conversations.length;
    if (f === "Needs Human") return counts.pending;
    if (f === "Auto-Answered") return counts.answered;
    return counts.flagged;
  };

  const insertSnippet = (faq: any) => {
    const answer = (faq?.answer || "").trim();
    if (!answer) return;
    setReplyText((prev) => (prev.trim() ? `${prev.trim()}\n\n${answer}` : answer));
    setSnippetsOpen(false);
    window.setTimeout(() => textareaRef.current?.focus(), 30);
  };

  if (!ready) {
    return (
      <DashboardPage>
        <LoadingState label="Connecting to inbox…" />
      </DashboardPage>
    );
  }

  if (!eventId) {
    return (
      <DashboardPage>
        <NoEventState />
      </DashboardPage>
    );
  }

  if (loading) {
    return (
      <DashboardPage>
        <LoadingState label="Loading conversations…" />
      </DashboardPage>
    );
  }

  if (loadError && conversations.length === 0) {
    return (
      <DashboardPage>
        <ErrorState message={loadError} onRetry={refreshConversations} />
      </DashboardPage>
    );
  }

  const channelKey = activeConv ? getChannelKey(activeConv) : "web";
  const meta = CHANNEL_META[normalizeChannel(channelKey)];
  const ChannelIcon = CHANNEL_ICONS[channelKey] || Globe;

  return (
    <DashboardPage className="flex h-[calc(100dvh-3.5rem)] max-w-none flex-col overflow-hidden p-0">
      {/* Slim header */}
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/[0.06] px-4 py-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <h1 className="text-[15px] font-semibold tracking-[-0.02em] text-white">Live Inbox</h1>
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.1em]",
              sseConnected
                ? "border-emerald-500/25 bg-emerald-500/[0.08] text-emerald-300"
                : "border-white/[0.08] bg-white/[0.03] text-zinc-500"
            )}
          >
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                sseConnected ? "live-ring bg-emerald-400" : "bg-zinc-600"
              )}
            />
            {sseConnected ? "SSE stream live" : "Reconnecting…"}
          </span>
        </div>
        <div className="hidden items-center gap-1.5 font-mono text-[10px] text-zinc-500 sm:flex">
          <span className="rounded-md border border-amber-500/20 bg-amber-500/[0.07] px-2 py-0.5 text-amber-300">
            {counts.pending} need human
          </span>
          <span className="rounded-md border border-emerald-500/20 bg-emerald-500/[0.07] px-2 py-0.5 text-emerald-300">
            {counts.answered} auto-resolved
          </span>
        </div>
      </div>

      {/* 3-pane body */}
      <div className="flex min-h-0 flex-1">
        {/* ============================ PANE 1: STREAM ============================ */}
        <aside
          className={cn(
            "w-full shrink-0 flex-col border-r border-white/[0.06] bg-[#07080b]/60 lg:flex lg:w-[320px] xl:w-[340px]",
            selectedId ? "hidden lg:flex" : "flex"
          )}
        >
          {/* Filters */}
          <div className="shrink-0 border-b border-white/[0.06] px-3 py-3">
            <div className="flex flex-wrap gap-1.5">
              {FILTERS.map((f) => {
                const active = filter === f;
                return (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFilter(f)}
                    className={cn(
                      "relative rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
                      active
                        ? "border-white/[0.14] bg-white/[0.08] text-white"
                        : "border-transparent bg-white/[0.02] text-zinc-500 hover:bg-white/[0.04] hover:text-zinc-300"
                    )}
                  >
                    {f}
                    <span className="ml-1.5 font-mono text-[10px] text-zinc-500 tnum">
                      {filterCount(f)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* List */}
          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            {filtered.length === 0 ? (
              <div className="px-4 py-14 text-center">
                <MessageCircle className="mx-auto h-5 w-5 text-zinc-600" strokeWidth={1.5} />
                <p className="mt-2 text-xs text-zinc-500">
                  {conversations.length === 0
                    ? "No conversations yet. Messages from connected channels appear here in real time."
                    : "Nothing matches this filter."}
                </p>
              </div>
            ) : (
              <AnimatePresence initial={false}>
                {filtered.map((conv) => {
                  const key = getChannelKey(conv);
                  const ch = CHANNEL_META[normalizeChannel(key)];
                  const ChIcon = CHANNEL_ICONS[key] || Globe;
                  const status = getConversationStatus(conv);
                  const confidence = getConfidence(conv);
                  const active = String(conv._id) === String(selectedId);
                  const when = conv.lastMessageAt || conv.updatedAt || conv.createdAt;
                  return (
                    <motion.button
                      key={conv._id}
                      layout="position"
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, x: -10 }}
                      transition={{ duration: 0.18 }}
                      type="button"
                      data-cursor="inspect"
                      data-cursor-label="Inspect"
                      onClick={() => {
                        setSelectedId(String(conv._id));
                        setContextOpen(false);
                      }}
                      className={cn(
                        "relative mb-1 flex w-full flex-col rounded-xl border px-3 py-2.5 text-left transition-colors",
                        active
                          ? "border-indigo-400/25 bg-white/[0.06]"
                          : "border-transparent hover:border-white/[0.07] hover:bg-white/[0.025]"
                      )}
                    >
                      {active && (
                        <motion.span
                          layoutId="inbox-active-conv"
                          className="pointer-events-none absolute inset-0 rounded-xl border border-indigo-400/20"
                          transition={{ type: "spring", stiffness: 420, damping: 36 }}
                        />
                      )}
                      <div className="flex items-start gap-2.5">
                        <span className="relative shrink-0">
                          <span
                            className={cn(
                              "flex h-8 w-8 items-center justify-center rounded-full border text-[11px] font-semibold",
                              ch.bg,
                              ch.border,
                              ch.color
                            )}
                          >
                            {getUserLabel(conv).charAt(0).toUpperCase()}
                          </span>
                          <span className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full border border-[#07080b] bg-[#12141c]">
                            <ChIcon className={cn("h-2.5 w-2.5", ch.color)} strokeWidth={1.5} />
                          </span>
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-xs font-medium text-zinc-100">
                              {getUserLabel(conv)}
                            </span>
                            <span className="shrink-0 font-mono text-[10px] text-zinc-600">
                              {relativeTime(when)}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-[11px] text-zinc-500">
                            {getConversationSnippet(conv)}
                          </p>
                        </div>
                      </div>
                      <div className="mt-2.5 flex items-center justify-between gap-2 pl-[42px]">
                        <StatusBadge tone={statusTone(status)} dot>
                          {getStatusLabel(status)}
                        </StatusBadge>
                        <div className="flex items-center gap-1.5">
                          {confidence != null && (
                            <span
                              className={cn(
                                "rounded-full border px-1.5 py-0.5 font-mono text-[9px] tnum",
                                confidence >= threshold
                                  ? "border-emerald-500/20 bg-emerald-500/[0.07] text-emerald-300"
                                  : "border-amber-500/20 bg-amber-500/[0.07] text-amber-300"
                              )}
                            >
                              {confidence.toFixed(2)}
                            </span>
                          )}
                          <span className={cn("font-mono text-[9px] uppercase tracking-[0.1em]", ch.color)}>
                            {ch.label}
                          </span>
                        </div>
                      </div>
                    </motion.button>
                  );
                })}
              </AnimatePresence>
            )}
          </div>
        </aside>

        {/* ============================ PANE 2: THREAD ============================ */}
        <section
          className={cn(
            "min-w-0 flex-1 flex-col bg-[#08090c]/40",
            selectedId ? "flex" : "hidden lg:flex"
          )}
        >
          {activeConv ? (
            <>
              {/* Thread header */}
              <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/[0.06] bg-[#07080b]/60 px-4 py-3 sm:px-5">
                <div className="flex min-w-0 items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setSelectedId("")}
                    aria-label="Back to conversations"
                    className="rounded-lg border border-white/[0.07] bg-white/[0.03] p-1.5 text-zinc-400 transition-colors hover:text-white lg:hidden"
                  >
                    <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
                  </button>
                  <span
                    className={cn(
                      "hidden h-9 w-9 shrink-0 items-center justify-center rounded-full border text-xs font-semibold sm:flex",
                      meta.bg,
                      meta.border,
                      meta.color
                    )}
                  >
                    {getUserLabel(activeConv).charAt(0).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="truncate text-sm font-semibold tracking-[-0.01em] text-white">
                        {getUserLabel(activeConv)}
                      </h2>
                      <StatusBadge tone={statusTone(getConversationStatus(activeConv))} dot>
                        {getStatusLabel(getConversationStatus(activeConv))}
                      </StatusBadge>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 truncate font-mono text-[10px] text-zinc-500">
                      <ChannelIcon className={cn("h-3 w-3 shrink-0", meta.color)} strokeWidth={1.5} />
                      {meta.label}
                      {getUserHandle(activeConv) ? ` · ${getUserHandle(activeConv)}` : ""}
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      refreshConversations();
                      if (selectedId) reloadMessages(selectedId, true);
                    }}
                    aria-label="Refresh thread"
                    className="rounded-lg border border-white/[0.07] bg-white/[0.03] p-2 text-zinc-400 transition-colors hover:border-white/15 hover:text-white"
                  >
                    <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setContextOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.07] bg-white/[0.03] px-2.5 py-2 text-[11px] font-medium text-zinc-300 transition-colors hover:border-white/15 hover:text-white xl:hidden"
                  >
                    <Info className="h-3.5 w-3.5" strokeWidth={1.5} />
                    Context
                  </button>
                </div>
              </div>

              {/* Messages */}
              <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-5 sm:px-6">
                {messagesLoading ? (
                  <div className="flex items-center justify-center gap-2 py-16 text-xs text-zinc-500">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-400" strokeWidth={1.5} />
                    Loading thread…
                  </div>
                ) : messagesError ? (
                  <div className="mx-auto max-w-sm rounded-xl border border-rose-500/20 bg-rose-500/[0.06] px-3.5 py-3 text-center text-xs text-rose-200">
                    {messagesError}
                    <button
                      type="button"
                      onClick={() => reloadMessages(selectedId)}
                      className="mt-2 block w-full rounded-lg border border-white/10 bg-white/[0.04] py-1.5 text-[11px] text-white hover:bg-white/[0.08]"
                    >
                      Retry
                    </button>
                  </div>
                ) : messages.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center text-center">
                    <MessageCircle className="h-7 w-7 text-zinc-700" strokeWidth={1.5} />
                    <p className="mt-2 text-xs text-zinc-500">No messages loaded for this conversation.</p>
                  </div>
                ) : (
                  <AnimatePresence initial={false}>
                    {messages.map((msg, idx) => {
                      const role = normalizeMessageRole(msg);
                      const text = messageText(msg);
                      const conf = getConfidenceFromMessage(msg);
                      const faq = getFaqFromMessage(msg);
                      const isUser = role === "user";
                      const isAgent = role === "agent";
                      const senderName = msg?.senderName || (isAgent ? "Agent-FAQ" : role === "human" ? "Human admin" : getUserLabel(activeConv));
                      return (
                        <motion.div
                          key={msg._id || `${idx}-${msg.createdAt || ""}`}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.22 }}
                          className={cn("flex flex-col", isUser ? "items-start" : "items-end")}
                        >
                          <div className={cn("mb-1 flex items-center gap-2 text-[10px]", isUser ? "flex-row" : "flex-row-reverse")}>
                            <span
                              className={cn(
                                "flex h-5 w-5 items-center justify-center rounded-full border",
                                isUser
                                  ? "border-white/10 bg-white/[0.05] text-zinc-400"
                                  : isAgent
                                    ? "border-indigo-400/25 bg-indigo-500/15 text-indigo-300"
                                    : "border-emerald-400/25 bg-emerald-500/15 text-emerald-300"
                              )}
                            >
                              {isUser ? (
                                <UserIcon className="h-2.5 w-2.5" strokeWidth={1.5} />
                              ) : isAgent ? (
                                <Bot className="h-2.5 w-2.5" strokeWidth={1.5} />
                              ) : (
                                <ShieldCheck className="h-2.5 w-2.5" strokeWidth={1.5} />
                              )}
                            </span>
                            <span className="font-medium text-zinc-300">{senderName}</span>
                            {!isUser && (
                              <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-zinc-600">
                                {isAgent ? "AI agent" : "human"}
                              </span>
                            )}
                            <span className="font-mono text-[10px] text-zinc-600">
                              {formatClock(msg.createdAt)}
                            </span>
                          </div>

                          <div
                            className={cn(
                              "max-w-[85%] rounded-2xl border px-3.5 py-2.5 text-[13px] leading-relaxed sm:max-w-[78%]",
                              isUser
                                ? "rounded-tl-md border-white/[0.07] bg-white/[0.035] text-zinc-100"
                                : isAgent
                                  ? "rounded-tr-md border-indigo-500/20 bg-indigo-500/[0.07] text-zinc-100"
                                  : "rounded-tr-md border-emerald-500/20 bg-emerald-500/[0.06] text-zinc-100"
                            )}
                          >
                            <p className="whitespace-pre-wrap break-words">{text || <span className="italic text-zinc-500">(empty message)</span>}</p>

                            {isAgent && (conf != null || faq) && (
                              <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-indigo-500/15 pt-2">
                                {conf != null && (
                                  <span
                                    className={cn(
                                      "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] tnum",
                                      conf >= threshold
                                        ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-300"
                                        : "border-amber-500/25 bg-amber-500/10 text-amber-300"
                                    )}
                                  >
                                    <Sparkles className="h-2.5 w-2.5" strokeWidth={1.5} />
                                    {conf.toFixed(2)} similarity
                                  </span>
                                )}
                                {faq && (
                                  <span className="inline-flex max-w-full items-center gap-1 truncate rounded-full border border-white/[0.08] bg-black/20 px-2 py-0.5 font-mono text-[10px] text-zinc-400">
                                    <Database className="h-2.5 w-2.5 shrink-0" strokeWidth={1.5} />
                                    <span className="truncate">{faq}</span>
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                )}
                <div ref={threadEndRef} />
              </div>

              {/* Composer */}
              <div className="relative shrink-0 border-t border-white/[0.06] bg-[#07080b]/80 p-3 sm:p-4">
                {/* Quick-insert FAQ snippets */}
                <AnimatePresence>
                  {snippetsOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6, scale: 0.98 }}
                      transition={{ duration: 0.16 }}
                      className="surface-elevated absolute bottom-full left-3 right-3 z-30 mb-2 max-h-64 overflow-y-auto rounded-2xl p-1.5 sm:left-4 sm:right-4"
                    >
                      <div className="flex items-center justify-between px-2.5 py-1.5">
                        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                          Insert FAQ answer
                        </span>
                        <button
                          type="button"
                          onClick={() => setSnippetsOpen(false)}
                          aria-label="Close snippets"
                          className="rounded-md p-1 text-zinc-500 hover:text-white"
                        >
                          <X className="h-3 w-3" strokeWidth={1.5} />
                        </button>
                      </div>
                      {faqs.length === 0 ? (
                        <div className="px-2.5 py-4 text-xs text-zinc-500">
                          No FAQs in this workspace yet.
                        </div>
                      ) : (
                        faqs.slice(0, 12).map((faq, i) => (
                          <button
                            key={faq._id || faq.id || i}
                            type="button"
                            onClick={() => insertSnippet(faq)}
                            className="block w-full rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-white/[0.05]"
                          >
                            <div className="truncate text-xs font-medium text-zinc-100">
                              {faq.question || faq.q}
                            </div>
                            <div className="mt-0.5 line-clamp-1 text-[11px] text-zinc-500">
                              {faq.answer || faq.a}
                            </div>
                          </button>
                        ))
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] focus-within:border-indigo-400/40 focus-within:bg-white/[0.035]">
                  <textarea
                    ref={textareaRef}
                    rows={2}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                        e.preventDefault();
                        sendReply();
                      }
                    }}
                    placeholder="Write a reply… sent through the connected channel bot"
                    disabled={sendingReply}
                    className="w-full resize-none bg-transparent px-3.5 pb-1 pt-3 text-[13px] leading-relaxed text-white placeholder:text-zinc-600 focus:outline-none"
                  />
                  <div className="flex items-center justify-between gap-2 px-2.5 pb-2.5">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSnippetsOpen((v) => !v)}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] transition-colors",
                          snippetsOpen
                            ? "border-white/[0.14] bg-white/[0.06] text-white"
                            : "border-white/[0.07] bg-white/[0.02] text-zinc-400 hover:border-white/15 hover:text-white"
                        )}
                      >
                        <BookOpen className="h-3 w-3" strokeWidth={1.5} />
                        FAQ snippet
                      </button>
                      <span className="hidden font-mono text-[10px] text-zinc-600 sm:inline">
                        ⌘+Enter to send
                      </span>
                    </div>
                    <MagneticButton
                      size="sm"
                      onClick={sendReply}
                      disabled={sendingReply || !replyText.trim()}
                      pull={3}
                      data-cursor="reply"
                    >
                      {sendingReply ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.5} />
                          Sending…
                        </>
                      ) : (
                        <>
                          <Send className="h-3.5 w-3.5" strokeWidth={1.5} />
                          Send Reply
                        </>
                      )}
                    </MagneticButton>
                  </div>
                </div>
                {replyError && (
                  <p className="mt-2 flex items-center gap-1.5 font-mono text-[11px] text-rose-300">
                    <AlertTriangle className="h-3 w-3" strokeWidth={1.5} />
                    {replyError}
                  </p>
                )}
              </div>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/[0.08] bg-white/[0.025]">
                <MessageCircle className="h-5 w-5 text-zinc-500" strokeWidth={1.5} />
              </span>
              <p className="mt-3 text-sm font-medium text-zinc-300">Select a conversation</p>
              <p className="mt-1 max-w-xs text-xs leading-relaxed text-zinc-500">
                Choose a thread from the stream to inspect messages, reply as a human, or promote
                the resolution to your knowledge base.
              </p>
            </div>
          )}
        </section>

        {/* ============================ PANE 3: CONTEXT ============================ */}
        <aside className="hidden w-[320px] shrink-0 flex-col overflow-y-auto border-l border-white/[0.06] bg-[#07080b]/60 xl:flex xl:w-[340px]">
          {activeConv ? (
            <ContextPanel
              conv={activeConv}
              messages={messages}
              eventId={eventId}
              draftReply={replyText}
              threshold={threshold}
              onPromoted={() => {
                refreshConversations();
              }}
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center px-6 text-center">
              <Database className="h-5 w-5 text-zinc-700" strokeWidth={1.5} />
              <p className="mt-2 text-xs text-zinc-500">
                Context and one-click training appear here once you select a conversation.
              </p>
            </div>
          )}
        </aside>
      </div>

      {/* Context drawer below xl */}
      <SlideOverDrawer
        open={contextOpen && Boolean(activeConv)}
        onClose={() => setContextOpen(false)}
        title="Conversation context"
        subtitle={activeConv ? `${getUserLabel(activeConv)} · ${meta.label}` : undefined}
        width="max-w-md"
      >
        {activeConv && (
          <ContextPanel
            conv={activeConv}
            messages={messages}
            eventId={eventId}
            draftReply={replyText}
            threshold={threshold}
            embedded
            onPromoted={() => refreshConversations()}
          />
        )}
      </SlideOverDrawer>
    </DashboardPage>
  );
}
