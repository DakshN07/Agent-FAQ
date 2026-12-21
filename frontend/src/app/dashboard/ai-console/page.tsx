"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  Sparkles,
  Send,
  Bot,
  User as UserIcon,
  Loader2,
  Database,
  AlertTriangle,
  ArrowUpRight,
  CornerDownLeft,
  Gauge,
  ShieldCheck,
} from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useActiveEvent } from "@/components/dashboard/DashboardShell";
import {
  DashboardPage,
  PageHeader,
  SectionLabel,
} from "@/components/dashboard/PageChrome";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { MagneticButton } from "@/components/ui/MotionPrimitives";
import { SpotlightCard } from "@/components/ui/MotionPrimitives";

type ConsoleMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  confidence?: number | null;
  matched?: boolean;
  error?: boolean;
  pending?: boolean;
};

const SAMPLE_PROMPTS = [
  "How do I connect my Discord bot?",
  "What's your refund policy?",
  "Can I import existing FAQs from Discord?",
  "How do I reset my password?",
];

export default function AIConsolePage() {
  const { eventId, events } = useActiveEvent();
  const [messages, setMessages] = useState<ConsoleMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [threshold, setThreshold] = useState(0.85);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    api
      .getSettings()
      .then((s) => {
        if (s?.similarityThreshold !== undefined) setThreshold(Number(s.similarityThreshold));
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [messages.length]);

  const send = async (override?: string) => {
    const question = (override ?? input).trim();
    if (!question || sending) return;
    setInput("");
    setSending(true);

    const userMsg: ConsoleMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text: question,
    };
    const pendingId = `a-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      userMsg,
      { id: pendingId, role: "assistant", text: "", pending: true },
    ]);

    try {
      const res = await api.askAI(question, eventId || undefined);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === pendingId
            ? {
                id: pendingId,
                role: "assistant",
                text: res?.answer || "(empty response)",
                confidence: typeof res?.confidence === "number" ? res.confidence : null,
                matched: Boolean(res?.matched),
              }
            : m
        )
      );
    } catch (e: any) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === pendingId
            ? {
                id: pendingId,
                role: "assistant",
                text: e?.message || "The pipeline request failed. Check the API connection and try again.",
                error: true,
              }
            : m
        )
      );
    } finally {
      setSending(false);
      window.setTimeout(() => inputRef.current?.focus(), 40);
    }
  };

  const activeEventName =
    events.find((e) => e._id === eventId)?.name ||
    events.find((e) => e._id === eventId)?.title ||
    "";

  return (
    <DashboardPage className="flex h-[calc(100dvh-3.5rem)] max-w-none flex-col overflow-hidden">
      <div className="shrink-0">
        <PageHeader
          eyebrow="AI Console · LangGraph + vector search"
          title="Test the pipeline"
          description="Ask a question exactly as a user would. It runs through the same graph as your channel bots — moderation, vector retrieval, threshold routing and reply drafting."
          actions={
            <>
              <StatusBadge tone={eventId ? "brand" : "neutral"} dot>
                {eventId ? activeEventName || "Workspace context" : "No workspace context"}
              </StatusBadge>
              <Link
                href="/dashboard/knowledge"
                className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.09] bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-zinc-200 transition-colors hover:border-white/20 hover:bg-white/[0.07]"
              >
                <Database className="h-3.5 w-3.5 text-indigo-300" strokeWidth={1.5} />
                Knowledge Base
              </Link>
            </>
          }
        />
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        {/* Console */}
        <div className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-white/[0.07] bg-[#0b0c10] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.07)]">
          <div className="flex shrink-0 items-center justify-between border-b border-white/[0.06] px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-indigo-400/25 bg-indigo-500/15">
                <Sparkles className="h-3.5 w-3.5 text-indigo-300" strokeWidth={1.5} />
              </span>
              <span className="text-xs font-medium text-zinc-200">RAG console</span>
            </div>
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-600">
              threshold {threshold.toFixed(2)}
            </span>
          </div>

          {/* Transcript */}
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-5 sm:px-6">
            {messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center py-10 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-indigo-400/20 bg-indigo-500/[0.08]">
                  <Sparkles className="h-5 w-5 text-indigo-300" strokeWidth={1.5} />
                </span>
                <h2 className="mt-4 text-base font-semibold tracking-[-0.02em] text-white">
                  Run a real question through the agent
                </h2>
                <p className="mt-1.5 max-w-md text-[13px] leading-relaxed text-zinc-400">
                  You&apos;ll see the exact answer, semantic confidence and whether it crossed your
                  auto-answer threshold — the same decision the bot makes in production.
                </p>
                <div className="mt-5 flex max-w-lg flex-wrap justify-center gap-2">
                  {SAMPLE_PROMPTS.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => send(p)}
                      disabled={sending}
                      className="rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-[11px] text-zinc-300 transition-colors hover:border-indigo-400/30 hover:bg-indigo-500/[0.08] hover:text-white disabled:opacity-50"
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <AnimatePresence initial={false}>
                {messages.map((msg) => {
                  const isUser = msg.role === "user";
                  const conf = msg.confidence;
                  const confPct = conf != null ? (conf <= 1 ? conf * 100 : conf) : null;
                  return (
                    <motion.div
                      key={msg.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.22 }}
                      className={cn("flex items-start gap-3", isUser ? "justify-end" : "justify-start")}
                    >
                      {!isUser && (
                        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-indigo-400/25 bg-indigo-500/15">
                          <Bot className="h-3.5 w-3.5 text-indigo-300" strokeWidth={1.5} />
                        </span>
                      )}
                      <div className={cn("min-w-0 max-w-[85%] sm:max-w-[75%]", isUser && "flex flex-col items-end")}>
                        <div
                          className={cn(
                            "rounded-2xl border px-3.5 py-2.5 text-[13px] leading-relaxed",
                            isUser
                              ? "rounded-tr-md border-white/[0.09] bg-white/[0.055] text-zinc-100"
                              : msg.error
                                ? "rounded-tl-md border-rose-500/25 bg-rose-500/[0.07] text-rose-100"
                                : "rounded-tl-md border-indigo-500/20 bg-indigo-500/[0.06] text-zinc-100"
                          )}
                        >
                          {msg.pending ? (
                            <span className="flex items-center gap-2 text-xs text-zinc-400">
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-300" strokeWidth={1.5} />
                              Embedding → semantic FAQ search → drafting reply…
                            </span>
                          ) : (
                            <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                          )}

                          {!isUser && !msg.pending && !msg.error && (
                            <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-white/[0.07] pt-2">
                              {confPct != null && (
                                <span
                                  className={cn(
                                    "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] tnum",
                                    confPct >= threshold * 100
                                      ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-300"
                                      : "border-amber-500/25 bg-amber-500/10 text-amber-300"
                                  )}
                                >
                                  <Gauge className="h-2.5 w-2.5" strokeWidth={1.5} />
                                  {confPct.toFixed(1)}% confidence
                                </span>
                              )}
                              <span
                                className={cn(
                                  "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px]",
                                  msg.matched
                                    ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-300"
                                    : "border-amber-500/25 bg-amber-500/10 text-amber-300"
                                )}
                              >
                                {msg.matched ? (
                                  <>
                                    <ShieldCheck className="h-2.5 w-2.5" strokeWidth={1.5} />
                                    matched FAQ · auto-answer path
                                  </>
                                ) : (
                                  <>
                                    <AlertTriangle className="h-2.5 w-2.5" strokeWidth={1.5} />
                                    below threshold · human review path
                                  </>
                                )}
                              </span>
                            </div>
                          )}
                        </div>
                        <span className="mt-1 font-mono text-[10px] text-zinc-600">
                          {isUser ? "you" : "agent-faq · /api/ai/ask"}
                        </span>
                      </div>
                      {isUser && (
                        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.05]">
                          <UserIcon className="h-3.5 w-3.5 text-zinc-400" strokeWidth={1.5} />
                        </span>
                      )}
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            )}
            <div ref={endRef} />
          </div>

          {/* Composer */}
          <div className="shrink-0 border-t border-white/[0.06] bg-[#07080b]/80 p-3 sm:p-4">
            <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] focus-within:border-indigo-400/40 focus-within:bg-white/[0.035]">
              <textarea
                ref={inputRef}
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    send();
                  }
                }}
                placeholder="Ask a user question… (Enter to run, Shift+Enter for newline)"
                disabled={sending}
                className="w-full resize-none bg-transparent px-3.5 pb-1 pt-3 text-[13px] leading-relaxed text-white placeholder:text-zinc-600 focus:outline-none"
              />
              <div className="flex items-center justify-between gap-2 px-2.5 pb-2.5">
                <span className="hidden items-center gap-1.5 font-mono text-[10px] text-zinc-600 sm:flex">
                  <CornerDownLeft className="h-3 w-3" strokeWidth={1.5} />
                  Enter to send
                </span>
                <MagneticButton
                  size="sm"
                  onClick={() => send()}
                  disabled={sending || !input.trim()}
                  pull={3}
                >
                  {sending ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.5} />
                      Running…
                    </>
                  ) : (
                    <>
                      <Send className="h-3.5 w-3.5" strokeWidth={1.5} />
                      Send
                    </>
                  )}
                </MagneticButton>
              </div>
            </div>
          </div>
        </div>

        {/* Side info */}
        <div className="hidden min-h-0 flex-col gap-4 overflow-y-auto lg:flex">
          <SpotlightCard className="p-5" interactive={false}>
            <SectionLabel>How routing works</SectionLabel>
            <ol className="space-y-3">
              {[
                { n: "01", title: "Moderation", desc: "Spam, toxicity and prompt-injection patterns are screened before retrieval." },
                { n: "02", title: "Vector search", desc: "Your question is embedded and matched against the workspace FAQ embeddings." },
                { n: "03", title: "Threshold decision", desc: `Strong matches (≥ ${threshold.toFixed(2)}) are answered automatically; weaker ones escalate.` },
                { n: "04", title: "Human loop", desc: "Escalated questions land in Live Inbox and cluster into AI Suggestions." },
              ].map((step) => (
                <li key={step.n} className="flex gap-3">
                  <span className="mt-0.5 font-mono text-[10px] text-indigo-300">{step.n}</span>
                  <span>
                    <span className="block text-xs font-medium text-zinc-100">{step.title}</span>
                    <span className="mt-0.5 block text-[11px] leading-relaxed text-zinc-500">{step.desc}</span>
                  </span>
                </li>
              ))}
            </ol>
          </SpotlightCard>

          <SpotlightCard className="p-5" interactive={false}>
            <SectionLabel>Tip</SectionLabel>
            <p className="text-[12px] leading-relaxed text-zinc-400">
              Testing a phrasing that should match an existing FAQ? Try 3–4 variations to verify
              your threshold before tuning it in Settings.
            </p>
            <Link
              href="/dashboard/settings"
              className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-indigo-300 transition-colors hover:text-indigo-200"
            >
              Tune similarity threshold
              <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} />
            </Link>
          </SpotlightCard>
        </div>
      </div>
    </DashboardPage>
  );
}
