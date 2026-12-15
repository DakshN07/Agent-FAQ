"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  Zap,
  Check,
  X,
  Edit3,
  Loader2,
  AlertTriangle,
  Sparkles,
  ArrowLeft,
  ArrowRight,
  Database,
  CheckCircle2,
  Eye,
  CornerDownLeft,
} from "lucide-react";
import { api } from "@/lib/api";
import { useActiveEvent } from "@/components/dashboard/DashboardShell";
import {
  DashboardPage,
  PageHeader,
  LoadingState,
  ErrorState,
  NoEventState,
  SectionLabel,
} from "@/components/dashboard/PageChrome";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { MagneticButton, SpotlightCard } from "@/components/ui/MotionPrimitives";

type Suggestion = {
  id: string;
  q: string;
  count: number;
  draft: string;
};

type UnknownQuestion = {
  id: string;
  q: string;
  count: number;
};

function normalizeSuggestion(s: any, idx = 0): Suggestion {
  return {
    id: String(s?._id || s?.id || `sugg-${idx}`),
    q: s?.text || s?.question || s?.query || "Unknown question",
    count: Number(s?.count ?? s?.frequency ?? s?.occurrences ?? 1) || 1,
    draft:
      s?.suggestedAnswer ||
      s?.draftAnswer ||
      s?.answer ||
      s?.suggested_answer ||
      s?.draft ||
      "",
  };
}

function normalizeUnknown(u: any, idx = 0): UnknownQuestion {
  return {
    id: String(u?._id || u?.id || `unknown-${idx}`),
    q: u?.text || u?.question || u?.query || "Unknown question",
    count: Number(u?.count ?? u?.frequency ?? u?.occurrences ?? 1) || 1,
  };
}

export default function AISuggestionsPage() {
  const { eventId, ready } = useActiveEvent();

  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [unknowns, setUnknowns] = useState<UnknownQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [index, setIndex] = useState(0);

  const [draft, setDraft] = useState("");
  const [approving, setApproving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [syncedToast, setSyncedToast] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const toastTimer = useRef<number | null>(null);

  const load = useCallback(async () => {
    if (!eventId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const [suggRes, unknownRes] = await Promise.allSettled([
      api.getSuggestions(eventId),
      api.getUnknownQuestions(eventId),
    ]);

    if (suggRes.status === "fulfilled") {
      const list = Array.isArray(suggRes.value)
        ? suggRes.value
        : Array.isArray((suggRes.value as any)?.data)
          ? (suggRes.value as any).data
          : [];
      setSuggestions(list.map((s: any, i: number) => normalizeSuggestion(s, i)));
    } else {
      setSuggestions([]);
    }

    if (unknownRes.status === "fulfilled") {
      const list = Array.isArray(unknownRes.value)
        ? unknownRes.value
        : Array.isArray((unknownRes.value as any)?.data)
          ? (unknownRes.value as any).data
          : [];
      setUnknowns(list.map((u: any, i: number) => normalizeUnknown(u, i)));
    } else {
      setUnknowns([]);
    }

    if (suggRes.status === "rejected" && unknownRes.status === "rejected") {
      setError((suggRes.reason as any)?.message || "Could not load the suggestions queue.");
    }
    setIndex(0);
    setLoading(false);
  }, [eventId]);

  useEffect(() => {
    if (!ready) return;
    setSyncedToast(null);
    load();
  }, [ready, eventId, load]);

  const active = suggestions[index] || null;

  // Load draft for the active suggestion
  useEffect(() => {
    setDraft(active?.draft || "");
    setActionError(null);
  }, [active?.id, active?.draft]);

  useEffect(() => {
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    };
  }, []);

  const showToast = (text: string) => {
    setSyncedToast(text);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setSyncedToast(null), 2800);
  };

  const advance = (removedId: string) => {
    const remaining = suggestions.filter((s) => s.id !== removedId);
    setSuggestions(remaining);
    setIndex((i) => Math.min(i, Math.max(0, remaining.length - 1)));
  };

  const approve = useCallback(async () => {
    if (!active || !eventId || approving) return;
    if (!draft.trim()) {
      setActionError("Write or keep a drafted answer before syncing to the knowledge base.");
      textareaRef.current?.focus();
      return;
    }
    setApproving(true);
    setActionError(null);
    try {
      await api.createFaq({
        eventId,
        question: active.q,
        answer: draft.trim(),
        platforms: [],
      });
      const approvedQuestion = active.q;
      setUnknowns((prev) => prev.filter((u) => u.q !== approvedQuestion));
      advance(active.id);
      showToast("Approved & synced to Qdrant");
    } catch (e: any) {
      setActionError(e?.message || "Could not approve this suggestion.");
    } finally {
      setApproving(false);
    }
  }, [active, eventId, approving, draft]);

  const dismiss = useCallback(() => {
    if (!active || approving) return;
    advance(active.id);
  }, [active, approving]);

  // Keyboard shortcuts (Enter approve, Esc dismiss) when not inside another input
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!active) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      const editingOtherField = tag === "input" || (tag === "textarea" && target !== textareaRef.current);
      if (editingOtherField) return;
      if (e.key === "Enter" && !e.shiftKey && !e.metaKey && !e.ctrlKey) {
        // Inside the answer editor Enter approves; Shift+Enter inserts a newline
        if (tag === "textarea" || !target?.closest("button, a")) {
          e.preventDefault();
          approve();
        }
      } else if (e.key === "Escape") {
        e.preventDefault();
        dismiss();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, approve, dismiss]);

  const watching = useMemo(() => {
    const queuedQuestions = new Set(suggestions.map((s) => s.q.trim().toLowerCase()));
    return unknowns
      .filter((u) => !queuedQuestions.has(u.q.trim().toLowerCase()))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);
  }, [unknowns, suggestions]);

  if (!ready) {
    return (
      <DashboardPage>
        <LoadingState label="Loading suggestions…" />
      </DashboardPage>
    );
  }

  if (!eventId) {
    return (
      <DashboardPage>
        <PageHeader eyebrow="Knowledge" title="AI Suggestions" />
        <NoEventState />
      </DashboardPage>
    );
  }

  const totalAsks = suggestions.reduce((sum, s) => sum + s.count, 0);

  return (
    <DashboardPage>
      <PageHeader
        eyebrow="Knowledge · self-learning loop"
        title="AI Suggestions"
        description="Questions the agent couldn't answer with confidence, clustered by frequency. Approve an answer to embed it into Qdrant instantly — or dismiss it from the queue."
        actions={
          <>
            <StatusBadge tone="warning" dot pulse={suggestions.length > 0}>
              {suggestions.length} pending {suggestions.length === 1 ? "suggestion" : "suggestions"}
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

      {syncedToast && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.08] px-3.5 py-2.5 text-xs text-emerald-200"
        >
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
          {syncedToast}
          <span className="ml-auto font-mono text-[10px] text-emerald-300/70">FAQ re-embedded in Qdrant</span>
        </motion.div>
      )}

      {loading ? (
        <LoadingState label="Clustering unknown questions…" />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          {/* Review queue */}
          <div>
            {!active ? (
              <SpotlightCard className="p-10 text-center" interactive={false}>
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.08]">
                  <CheckCircle2 className="h-5 w-5 text-emerald-400" strokeWidth={1.5} />
                </span>
                <h2 className="mt-4 text-base font-semibold tracking-[-0.02em] text-white">
                  Queue is clear
                </h2>
                <p className="mx-auto mt-1.5 max-w-md text-[13px] leading-relaxed text-zinc-400">
                  No unknown questions have been asked 3+ times yet. As users ask things the agent
                  can&apos;t confidently answer, they&apos;ll cluster here automatically with a
                  drafted answer.
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                  <Link
                    href="/dashboard/ai-console"
                    className="inline-flex items-center gap-2 rounded-full border border-white/[0.09] bg-white/[0.04] px-4 py-2 text-xs font-medium text-zinc-200 transition-colors hover:border-white/20 hover:bg-white/[0.07]"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-indigo-300" strokeWidth={1.5} />
                    Test a phrasing in AI Console
                  </Link>
                  <Link
                    href="/dashboard/knowledge"
                    className="rounded-full px-4 py-2 text-xs font-medium text-zinc-400 transition-colors hover:text-white"
                  >
                    Browse knowledge base
                  </Link>
                </div>
              </SpotlightCard>
            ) : (
              <div>
                {/* Queue meta + navigation */}
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                    <Zap className="h-3.5 w-3.5 text-indigo-300" strokeWidth={1.5} />
                    Review card {index + 1} of {suggestions.length}
                    <span className="text-zinc-700">·</span>
                    <span className="text-zinc-600">{totalAsks} asks clustered</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setIndex((i) => Math.max(0, i - 1))}
                      disabled={index === 0}
                      aria-label="Previous suggestion"
                      className="rounded-lg border border-white/[0.07] bg-white/[0.03] p-1.5 text-zinc-400 transition-colors hover:text-white disabled:opacity-30"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setIndex((i) => Math.min(suggestions.length - 1, i + 1))}
                      disabled={index >= suggestions.length - 1}
                      aria-label="Next suggestion"
                      className="rounded-lg border border-white/[0.07] bg-white/[0.03] p-1.5 text-zinc-400 transition-colors hover:text-white disabled:opacity-30"
                    >
                      <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                    </button>
                  </div>
                </div>

                {/* Stacked deck */}
                <div className="relative">
                  {suggestions.length > index + 1 && (
                    <>
                      <div className="absolute inset-x-4 -bottom-2 top-4 rounded-2xl border border-white/[0.05] bg-[#090a0e] opacity-70" />
                      {suggestions.length > index + 2 && (
                        <div className="absolute inset-x-8 -bottom-4 top-8 rounded-2xl border border-white/[0.04] bg-[#08090c] opacity-50" />
                      )}
                    </>
                  )}

                  <AnimatePresence mode="wait">
                    <motion.div
                      key={active.id}
                      initial={{ opacity: 0, x: 36, rotate: 0.6 }}
                      animate={{ opacity: 1, x: 0, rotate: 0 }}
                      exit={{ opacity: 0, x: -36, rotate: -0.6 }}
                      transition={{ type: "spring", stiffness: 380, damping: 34 }}
                      className="relative"
                    >
                      <SpotlightCard className="p-5 sm:p-6" interactive={false}>
                        <div className="flex items-center justify-between gap-3">
                          <StatusBadge tone="warning" dot>
                            Unanswered · clustered {active.count}×
                          </StatusBadge>
                          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-600">
                            #{active.id.slice(-6)}
                          </span>
                        </div>

                        <div className="mt-4 rounded-xl border border-white/[0.07] bg-black/30 p-4">
                          <div className="font-mono text-[9px] uppercase tracking-[0.14em] text-zinc-600">
                            User question
                          </div>
                          <p className="mt-1.5 text-[15px] font-medium leading-snug tracking-[-0.01em] text-zinc-100">
                            &ldquo;{active.q}&rdquo;
                          </p>
                        </div>

                        <div className="mt-4">
                          <div className="mb-1.5 flex items-center justify-between gap-2">
                            <label htmlFor="suggestion-answer" className="flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                              <Sparkles className="h-3.5 w-3.5 text-indigo-300" strokeWidth={1.5} />
                              Drafted answer
                              {!active.draft && (
                                <span className="font-mono text-[10px] font-normal text-amber-300/80">
                                  · write one to approve
                                </span>
                              )}
                            </label>
                            <button
                              type="button"
                              onClick={() => textareaRef.current?.focus()}
                              className="inline-flex items-center gap-1 text-[11px] text-zinc-500 transition-colors hover:text-zinc-200"
                            >
                              <Edit3 className="h-3 w-3" strokeWidth={1.5} />
                              Edit
                            </button>
                          </div>
                          <textarea
                            id="suggestion-answer"
                            ref={textareaRef}
                            rows={5}
                            value={draft}
                            onChange={(e) => {
                              setDraft(e.target.value);
                              if (actionError) setActionError(null);
                            }}
                            placeholder="Write a clear, self-contained answer. It will become a new FAQ embedded into Qdrant…"
                            className="w-full resize-y rounded-xl border border-white/[0.08] bg-white/[0.025] px-3.5 py-3 text-[13px] leading-relaxed text-white placeholder:text-zinc-600 transition-colors focus:border-indigo-400/50 focus:bg-white/[0.04] focus:outline-none"
                          />
                        </div>

                        {actionError && (
                          <p className="mt-2.5 flex items-start gap-1.5 text-[11px] leading-relaxed text-rose-300">
                            <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" strokeWidth={1.5} />
                            {actionError}
                          </p>
                        )}

                        <div className="mt-5 flex flex-col-reverse items-stretch justify-between gap-3 border-t border-white/[0.06] pt-4 sm:flex-row sm:items-center">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] text-zinc-600">
                            <span className="flex items-center gap-1">
                              <kbd className="rounded border border-white/[0.08] bg-white/[0.03] px-1.5 py-0.5">↵</kbd>
                              approve
                            </span>
                            <span className="flex items-center gap-1">
                              <kbd className="rounded border border-white/[0.08] bg-white/[0.03] px-1.5 py-0.5">esc</kbd>
                              dismiss
                            </span>
                            <span className="hidden items-center gap-1 sm:flex">
                              <kbd className="rounded border border-white/[0.08] bg-white/[0.03] px-1.5 py-0.5">⇧↵</kbd>
                              newline
                            </span>
                          </div>
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={dismiss}
                              disabled={approving}
                              className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-4 py-2 text-xs font-medium text-zinc-300 transition-colors hover:border-rose-500/25 hover:bg-rose-500/[0.08] hover:text-rose-200 disabled:opacity-50"
                            >
                              <X className="h-3.5 w-3.5" strokeWidth={1.5} />
                              Dismiss
                            </button>
                            <MagneticButton size="sm" onClick={approve} disabled={approving} pull={3}>
                              {approving ? (
                                <>
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.5} />
                                  Syncing…
                                </>
                              ) : (
                                <>
                                  <Check className="h-3.5 w-3.5" strokeWidth={2} />
                                  Approve &amp; Sync
                                </>
                              )}
                            </MagneticButton>
                          </div>
                        </div>
                      </SpotlightCard>
                    </motion.div>
                  </AnimatePresence>
                </div>

                {approving && (
                  <p className="mt-5 flex items-center gap-2 font-mono text-[10px] text-zinc-600">
                    <CornerDownLeft className="h-3 w-3" strokeWidth={1.5} />
                    POST /api/faqs → embedding → Qdrant upsert
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Watching list */}
          <div className="space-y-4">
            <SpotlightCard className="p-5" interactive={false}>
              <SectionLabel
                right={<span className="font-mono text-[10px] text-zinc-600">{watching.length}</span>}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Eye className="h-3 w-3" strokeWidth={1.5} />
                  Watching unknowns
                </span>
              </SectionLabel>
              {watching.length === 0 ? (
                <p className="text-[12px] leading-relaxed text-zinc-500">
                  No sub-threshold questions being tracked right now. Unknowns appear here as they
                  are logged from Live Inbox conversations.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {watching.map((u) => (
                    <li
                      key={u.id}
                      className="flex items-start justify-between gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5"
                    >
                      <span className="text-[12px] leading-snug text-zinc-300">{u.q}</span>
                      <span className="shrink-0 rounded-full border border-white/[0.07] bg-black/25 px-2 py-0.5 font-mono text-[10px] text-zinc-400 tnum">
                        {u.count}×
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-3 font-mono text-[10px] leading-relaxed text-zinc-600">
                Questions asked 3+ times move into the review deck on the left.
              </p>
            </SpotlightCard>

            <SpotlightCard className="p-5" interactive={false}>
              <SectionLabel>How approval works</SectionLabel>
              <p className="text-[12px] leading-relaxed text-zinc-400">
                Approving creates a real FAQ in this workspace. The backend embeds the question into
                Qdrant immediately, so the very next user message with similar meaning can be
                auto-answered at the same threshold as every other entry.
              </p>
              <div className="mt-3 flex items-center gap-2 font-mono text-[10px] text-zinc-600">
                <span className="rounded border border-white/[0.07] bg-white/[0.03] px-1.5 py-0.5">POST</span>
                /api/faqs
              </div>
            </SpotlightCard>
          </div>
        </div>
      )}
    </DashboardPage>
  );
}
