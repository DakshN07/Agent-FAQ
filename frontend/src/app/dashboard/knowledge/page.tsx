"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Plus,
  Search,
  Database,
  Edit3,
  Trash2,
  Loader2,
  AlertTriangle,
  Check,
  Sparkles,
  SlidersHorizontal,
  Hash,
  MessageCircle,
  Send,
  Globe,
  BookOpen,
  ArrowUpRight,
  SplitSquareHorizontal,
} from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useActiveEvent } from "@/components/dashboard/DashboardShell";
import {
  DashboardPage,
  PageHeader,
  LoadingState,
  ErrorState,
  NoEventState,
  inputClass,
  labelClass,
} from "@/components/dashboard/PageChrome";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SlideOverDrawer } from "@/components/ui/SlideOverDrawer";
import { MagneticButton } from "@/components/ui/MotionPrimitives";
import { SpotlightCard } from "@/components/ui/MotionPrimitives";
import SmartFaqBuilder from "@/components/SmartFaqBuilder";

type Faq = {
  id: string;
  q: string;
  a: string;
  platforms: string[];
  count: number;
  updatedAt?: string;
};

const PLATFORM_OPTIONS = [
  { key: "discord", label: "Discord", icon: Hash, color: "text-[#8b95ff]" },
  { key: "slack", label: "Slack", icon: MessageCircle, color: "text-[#ff6b93]" },
  { key: "telegram", label: "Telegram", icon: Send, color: "text-[#5cc6f5]" },
  { key: "web", label: "Web", icon: Globe, color: "text-emerald-400" },
];

function normalizeFaq(f: any, idx = 0): Faq {
  return {
    id: String(f?._id || f?.id || `faq-${idx}`),
    q: f?.question || f?.q || "",
    a: f?.answer || f?.a || "",
    platforms: Array.isArray(f?.platforms) ? f.platforms : [],
    count: Number(f?.count ?? f?.usage ?? 0) || 0,
    updatedAt: f?.updatedAt || f?.createdAt || undefined,
  };
}

/* --------------------------------------------------------------------------
   Minimal, safe markdown renderer for the live preview
   -------------------------------------------------------------------------- */
function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function inlineFormat(escapedLine: string): string {
  return escapedLine
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
}

function renderMarkdown(source: string): string {
  const lines = (source || "").replace(/\r\n/g, "\n").split("\n");
  const html: string[] = [];
  let inCode = false;
  let codeBuffer: string[] = [];
  let listType: "ul" | "ol" | null = null;

  const closeList = () => {
    if (listType) {
      html.push(`</${listType}>`);
      listType = null;
    }
  };

  for (const raw of lines) {
    const line = raw;
    if (line.trim().startsWith("```")) {
      if (inCode) {
        html.push(`<pre><code>${escapeHtml(codeBuffer.join("\n"))}</code></pre>`);
        codeBuffer = [];
        inCode = false;
      } else {
        closeList();
        inCode = true;
      }
      continue;
    }
    if (inCode) {
      codeBuffer.push(line);
      continue;
    }

    const escaped = inlineFormat(escapeHtml(line));
    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    if (heading) {
      closeList();
      const level = heading[1].length;
      html.push(`<h${level}>${inlineFormat(escapeHtml(heading[2]))}</h${level}>`);
      continue;
    }
    if (/^\s*[-*]\s+/.test(line)) {
      if (listType !== "ul") {
        closeList();
        html.push("<ul>");
        listType = "ul";
      }
      html.push(`<li>${inlineFormat(escapeHtml(line.replace(/^\s*[-*]\s+/, "")))}</li>`);
      continue;
    }
    if (/^\s*\d+\.\s+/.test(line)) {
      if (listType !== "ol") {
        closeList();
        html.push("<ol>");
        listType = "ol";
      }
      html.push(`<li>${inlineFormat(escapeHtml(line.replace(/^\s*\d+\.\s+/, "")))}</li>`);
      continue;
    }
    if (/^\s*>\s?/.test(line)) {
      closeList();
      html.push(`<blockquote>${inlineFormat(escapeHtml(line.replace(/^\s*>\s?/, "")))}</blockquote>`);
      continue;
    }
    if (line.trim() === "") {
      closeList();
      continue;
    }
    closeList();
    html.push(`<p>${escaped}</p>`);
  }
  closeList();
  if (inCode) {
    html.push(`<pre><code>${escapeHtml(codeBuffer.join("\n"))}</code></pre>`);
  }
  return html.join("");
}

/* ==========================================================================
   FAQ editor drawer
   ========================================================================== */

function FaqEditorDrawer({
  open,
  onClose,
  eventId,
  editing,
  threshold,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  eventId: string;
  editing: Faq | null;
  threshold: number;
  onSaved: (faq: Faq, isNew: boolean) => void;
}) {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [platforms, setPlatforms] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState<"split" | "write" | "preview">("split");

  const [testPhrase, setTestPhrase] = useState("");
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ answer: string; confidence: number; matched: boolean } | null>(null);
  const [testError, setTestError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuestion(editing?.q || "");
    setAnswer(editing?.a || "");
    setPlatforms(editing?.platforms || []);
    setSaveError(null);
    setTestPhrase("");
    setTestResult(null);
    setTestError(null);
    setPreviewMode("split");
  }, [open, editing]);

  const isNew = !editing || editing.id === "new";

  const togglePlatform = (key: string) => {
    setPlatforms((prev) => (prev.includes(key) ? prev.filter((p) => p !== key) : [...prev, key]));
  };

  const handleSave = async () => {
    if (!question.trim() || !answer.trim()) {
      setSaveError("Both a question and an answer are required.");
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      if (isNew) {
        const created = await api.createFaq({
          eventId,
          question: question.trim(),
          answer: answer.trim(),
          platforms,
        });
        const saved: Faq = normalizeFaq({
          ...(created || {}),
          _id: created?._id || created?.id || `faq-${Date.now()}`,
          question: created?.question || question.trim(),
          answer: created?.answer || answer.trim(),
          platforms: created?.platforms || platforms,
        });
        onSaved(saved, true);
      } else if (editing) {
        await api.updateFaq(editing.id, {
          question: question.trim(),
          answer: answer.trim(),
          platforms,
        });
        onSaved({ ...editing, q: question.trim(), a: answer.trim(), platforms }, false);
      }
      onClose();
    } catch (e: any) {
      setSaveError(e?.message || "Could not save the FAQ. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const runSemanticTest = async () => {
    const phrase = testPhrase.trim();
    if (!phrase || testing) return;
    setTesting(true);
    setTestError(null);
    setTestResult(null);
    try {
      const res = await api.askAI(phrase, eventId);
      setTestResult({
        answer: res?.answer || "",
        confidence: typeof res?.confidence === "number" ? res.confidence : 0,
        matched: Boolean(res?.matched),
      });
    } catch (e: any) {
      setTestError(e?.message || "Could not run the semantic test.");
    } finally {
      setTesting(false);
    }
  };

  const testConfidencePct = testResult
    ? testResult.confidence <= 1
      ? testResult.confidence * 100
      : testResult.confidence
    : null;
  const testPasses = testResult ? (testConfidencePct ?? 0) >= threshold * 100 || testResult.matched : false;
  const previewHtml = useMemo(() => renderMarkdown(answer), [answer]);

  return (
    <SlideOverDrawer
      open={open}
      onClose={onClose}
      title={isNew ? "New FAQ" : "Edit FAQ"}
      subtitle="Changes are embedded automatically so the agent can retrieve them immediately."
      width="max-w-2xl"
      footer={
        <div className="flex items-center justify-between gap-3">
          <span className="font-mono text-[10px] text-zinc-600">
            {isNew ? "POST /api/faqs" : "PUT /api/faqs/:id"}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-white/[0.08] bg-white/[0.03] px-4 py-2 text-xs font-medium text-zinc-300 transition-colors hover:border-white/20 hover:text-white"
            >
              Cancel
            </button>
            <MagneticButton size="sm" onClick={handleSave} disabled={saving} pull={3}>
              {saving ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.5} />
                  Saving…
                </>
              ) : (
                <>
                  <Check className="h-3.5 w-3.5" strokeWidth={2} />
                  {isNew ? "Create & embed FAQ" : "Save changes"}
                </>
              )}
            </MagneticButton>
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        {saveError && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-500/25 bg-rose-500/[0.07] px-3 py-2.5 text-xs text-rose-200">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
            {saveError}
          </div>
        )}

        <div>
          <label htmlFor="faq-question" className={labelClass}>
            Question
          </label>
          <input
            id="faq-question"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="e.g. How do I connect my Discord bot?"
            className={inputClass}
          />
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label htmlFor="faq-answer" className="text-xs font-medium text-zinc-300">
              Answer <span className="text-zinc-600">(markdown supported)</span>
            </label>
            <div className="flex items-center gap-0.5 rounded-lg border border-white/[0.07] bg-white/[0.02] p-0.5">
              {(
                [
                  { key: "write", label: "Write" },
                  { key: "split", label: "Split" },
                  { key: "preview", label: "Preview" },
                ] as const
              ).map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => setPreviewMode(m.key)}
                  className={cn(
                    "rounded-md px-2 py-1 text-[10px] font-medium transition-colors",
                    previewMode === m.key
                      ? "bg-white/[0.08] text-white"
                      : "text-zinc-500 hover:text-zinc-300"
                  )}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className={cn("grid gap-3", previewMode === "split" && "md:grid-cols-2")}>
            {previewMode !== "preview" && (
              <textarea
                id="faq-answer"
                rows={previewMode === "split" ? 10 : 8}
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                placeholder={"Explain the resolution clearly.\n\n- Use **bold** for emphasis\n- Wrap `commands` in backticks"}
                className={cn(inputClass, "resize-y font-mono text-[12px] leading-relaxed")}
              />
            )}
            {previewMode !== "write" && (
              <div className="min-h-[180px] overflow-y-auto rounded-xl border border-white/[0.07] bg-black/30 p-4">
                <div className="mb-2 flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.14em] text-zinc-600">
                  <BookOpen className="h-3 w-3" strokeWidth={1.5} />
                  Live markdown preview
                </div>
                {answer.trim() ? (
                  <div
                    className="md-preview text-[13px] text-zinc-200"
                    dangerouslySetInnerHTML={{ __html: previewHtml }}
                  />
                ) : (
                  <p className="text-xs text-zinc-600">Your formatted answer will render here.</p>
                )}
              </div>
            )}
          </div>
        </div>

        <div>
          <div className={labelClass}>Platform availability</div>
          <div className="flex flex-wrap gap-2">
            {PLATFORM_OPTIONS.map((p) => {
              const Icon = p.icon;
              const active = platforms.includes(p.key);
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => togglePlatform(p.key)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                    active
                      ? "border-indigo-400/35 bg-indigo-500/[0.12] text-white"
                      : "border-white/[0.08] bg-white/[0.02] text-zinc-400 hover:border-white/20 hover:text-zinc-200"
                  )}
                >
                  <Icon className={cn("h-3.5 w-3.5", active ? p.color : "text-zinc-500")} strokeWidth={1.5} />
                  {p.label}
                  {active && <Check className="h-3 w-3 text-indigo-300" strokeWidth={2} />}
                </button>
              );
            })}
          </div>
          <p className="mt-2 font-mono text-[10px] text-zinc-600">
            Leave empty to make the FAQ available on every channel.
          </p>
        </div>

        {/* Test semantic match */}
        <div className="rounded-2xl border border-indigo-500/20 bg-indigo-500/[0.04] p-4">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-indigo-400/25 bg-indigo-500/15">
              <Sparkles className="h-3.5 w-3.5 text-indigo-300" strokeWidth={1.5} />
            </span>
            <div>
              <div className="text-xs font-semibold text-zinc-100">Test semantic match</div>
              <div className="font-mono text-[10px] text-zinc-500">
                How would a user phrasing score against your indexed FAQs?
              </div>
            </div>
          </div>

          <div className="mt-3 flex gap-2">
            <input
              value={testPhrase}
              onChange={(e) => setTestPhrase(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  runSemanticTest();
                }
              }}
              placeholder="Type a user phrasing, e.g. “connect bot to discord”"
              className={cn(inputClass, "py-2 text-[12px]")}
            />
            <button
              type="button"
              onClick={runSemanticTest}
              disabled={testing || !testPhrase.trim()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.05] px-3.5 text-xs font-medium text-white transition-colors hover:border-white/20 hover:bg-white/[0.09] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {testing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.5} />
              ) : (
                <SplitSquareHorizontal className="h-3.5 w-3.5" strokeWidth={1.5} />
              )}
              Test
            </button>
          </div>

          {testError && (
            <p className="mt-2.5 font-mono text-[11px] text-rose-300">{testError}</p>
          )}

          {testResult && testConfidencePct != null && (
            <div className="mt-3 rounded-xl border border-white/[0.07] bg-black/30 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500">
                  Similarity result
                </span>
                <span
                  className={cn(
                    "rounded-full border px-2 py-0.5 font-mono text-[10px]",
                    testPasses
                      ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-300"
                      : "border-amber-500/25 bg-amber-500/10 text-amber-300"
                  )}
                >
                  {testPasses ? "Would auto-answer" : "Would escalate to human"}
                </span>
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="font-mono text-2xl font-semibold tracking-tight text-white tnum">
                  {testConfidencePct >= 100 ? "1.00" : (testConfidencePct / 100).toFixed(2)}
                </span>
                <span className="font-mono text-[10px] text-zinc-500">
                  vs threshold {threshold.toFixed(2)} · {testResult.matched ? "matched" : "unmatched"}
                </span>
              </div>
              <div className="relative mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                <div
                  className={cn(
                    "h-full rounded-full",
                    testPasses ? "bg-gradient-to-r from-indigo-500 to-emerald-400" : "bg-amber-400"
                  )}
                  style={{ width: `${Math.min(100, testConfidencePct)}%` }}
                />
                <span
                  className="absolute top-1/2 h-3 w-0.5 -translate-y-1/2 rounded-full bg-white/70"
                  style={{ left: `${threshold * 100}%` }}
                />
              </div>
              {testResult.answer && (
                <p className="mt-2.5 line-clamp-3 border-t border-white/[0.06] pt-2.5 text-[11px] leading-relaxed text-zinc-400">
                  <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-zinc-600">
                    Pipeline answer ·{" "}
                  </span>
                  {testResult.answer}
                </p>
              )}
              <p className="mt-2 font-mono text-[9px] leading-relaxed text-zinc-600">
                Runs the real /api/ai/ask pipeline against currently indexed FAQs. Save first, then
                test the new phrasing.
              </p>
            </div>
          )}
        </div>
      </div>
    </SlideOverDrawer>
  );
}

/* ==========================================================================
   Knowledge Base page
   ========================================================================== */

export default function KnowledgeBasePage() {
  const { eventId, events, ready } = useActiveEvent();

  const [faqs, setFaqs] = useState<Faq[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [threshold, setThreshold] = useState(0.85);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<Faq | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const loadFaqs = useCallback(async () => {
    if (!eventId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await api.getFaqs(eventId);
      const list = Array.isArray(data) ? data : Array.isArray((data as any)?.data) ? (data as any).data : [];
      setFaqs(list.map((f: any, i: number) => normalizeFaq(f, i)));
    } catch (e: any) {
      setError(e?.message || "Could not load the knowledge base.");
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    if (!ready) return;
    setDrawerOpen(false);
    setEditing(null);
    setConfirmDeleteId(null);
    loadFaqs();
    api
      .getSettings()
      .then((s) => {
        if (s?.similarityThreshold !== undefined) setThreshold(Number(s.similarityThreshold));
      })
      .catch(() => {});
  }, [ready, eventId, loadFaqs]);

  // Open the drawer automatically when navigated from the command palette
  useEffect(() => {
    if (!ready) return;
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get("new") === "1") {
        setEditing({ id: "new", q: "", a: "", platforms: [], count: 0 });
        setDrawerOpen(true);
        window.history.replaceState(null, "", window.location.pathname);
      }
    } catch {
      /* ignore */
    }
  }, [ready]);

  // Scroll to the Smart FAQ builder when navigated from an event card.
  useEffect(() => {
    if (!ready) return;
    let timer: number | undefined;
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get("builder") === "1") {
        timer = window.setTimeout(() => {
          document
            .getElementById("smart-faq-builder")
            ?.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 80);
        window.history.replaceState(null, "", window.location.pathname);
      }
    } catch {
      /* ignore */
    }
    return () => {
      if (timer) window.clearTimeout(timer);
    };
  }, [ready]);

  const openNew = () => {
    setEditing({ id: "new", q: "", a: "", platforms: [], count: 0 });
    setDrawerOpen(true);
  };

  const openEdit = (faq: Faq) => {
    setEditing(faq);
    setDrawerOpen(true);
  };

  const handleSaved = (faq: Faq, isNew: boolean) => {
    if (isNew) setFaqs((prev) => [faq, ...prev]);
    else setFaqs((prev) => prev.map((f) => (f.id === faq.id ? faq : f)));
  };

  const handleFaqsAdded = useCallback((created: any[]) => {
    const mapped = created
      .map((faq, index) => normalizeFaq(faq, index))
      .filter((faq) => faq.q && faq.a);
    if (mapped.length === 0) return;
    setFaqs((prev) => {
      const existingIds = new Set(prev.map((faq) => faq.id));
      return [...mapped.filter((faq) => !existingIds.has(faq.id)), ...prev];
    });
  }, []);

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    setActionError(null);
    try {
      await api.deleteFaq(id);
      setFaqs((prev) => prev.filter((f) => f.id !== id));
      setConfirmDeleteId(null);
    } catch (e: any) {
      setActionError(e?.message || "Could not delete the FAQ.");
    } finally {
      setDeletingId(null);
    }
  };

  const activeEvent = useMemo(
    () => events.find((event) => event._id === eventId),
    [events, eventId]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return faqs;
    return faqs.filter(
      (f) => f.q.toLowerCase().includes(q) || f.a.toLowerCase().includes(q)
    );
  }, [faqs, search]);

  if (!ready) {
    return (
      <DashboardPage>
        <LoadingState label="Opening knowledge base…" />
      </DashboardPage>
    );
  }

  if (!eventId) {
    return (
      <DashboardPage>
        <PageHeader eyebrow="Knowledge" title="Knowledge Base" />
        <NoEventState />
      </DashboardPage>
    );
  }

  return (
    <DashboardPage>
      <PageHeader
        eyebrow="Knowledge · vector index"
        title="Knowledge Base"
        description="Every FAQ is embedded and retrieved semantically. Write in markdown, test phrasings against your threshold, and keep answers channel-ready."
        actions={
          <>
            <Link
              href="/dashboard/integrations"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.09] bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-zinc-200 transition-colors hover:border-white/20 hover:bg-white/[0.07]"
            >
              Import from channels
              <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} />
            </Link>
            <MagneticButton size="sm" onClick={openNew} pull={3}>
              <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
              Add FAQ
            </MagneticButton>
          </>
        }
      />

      <SmartFaqBuilder
        key={eventId}
        eventId={eventId}
        eventDescription={(activeEvent as any)?.description || ""}
        existingQuestions={faqs.map((faq) => faq.q)}
        onFaqsAdded={handleFaqsAdded}
      />

      {/* Toolbar */}
      <div className="mb-4 flex flex-col items-stretch justify-between gap-3 sm:flex-row sm:items-center">
        <div className="relative w-full sm:max-w-sm">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600"
            strokeWidth={1.5}
          />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search questions and answers…"
            className={cn(inputClass, "py-2 pl-10 text-[13px]")}
          />
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge tone="brand" mono>
            {faqs.length} {faqs.length === 1 ? "entry" : "entries"}
          </StatusBadge>
          <StatusBadge tone="neutral" mono>
            <SlidersHorizontal className="h-3 w-3" strokeWidth={1.5} />
            threshold {threshold.toFixed(2)}
          </StatusBadge>
        </div>
      </div>

      {actionError && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-rose-500/25 bg-rose-500/[0.07] px-3.5 py-2.5 text-xs text-rose-200">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
          {actionError}
        </div>
      )}

      {loading ? (
        <LoadingState label="Loading FAQs…" />
      ) : error ? (
        <ErrorState message={error} onRetry={loadFaqs} />
      ) : faqs.length === 0 ? (
        <SpotlightCard className="p-10 text-center" interactive={false}>
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-white/[0.08] bg-white/[0.03]">
            <Database className="h-5 w-5 text-indigo-300" strokeWidth={1.5} />
          </span>
          <h2 className="mt-4 text-base font-semibold tracking-[-0.02em] text-white">
            Your vector index is empty
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-[13px] leading-relaxed text-zinc-400">
            Add your first FAQ manually, or connect Discord and import pinned Q&amp;A in a
            few clicks. The agent starts answering as soon as entries are indexed.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <MagneticButton size="sm" onClick={openNew} pull={3}>
              <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
              Add your first FAQ
            </MagneticButton>
            <Link
              href="/dashboard/integrations"
              className="rounded-full border border-white/[0.09] bg-white/[0.04] px-4 py-2 text-xs font-medium text-zinc-200 transition-colors hover:border-white/20 hover:bg-white/[0.07]"
            >
              Connect a channel
            </Link>
          </div>
        </SpotlightCard>
      ) : filtered.length === 0 ? (
        <div className="surface rounded-2xl px-6 py-14 text-center">
          <p className="text-sm text-zinc-400">No FAQs match &ldquo;{search}&rdquo;.</p>
          <button
            type="button"
            onClick={() => setSearch("")}
            className="mt-3 text-xs font-medium text-indigo-300 hover:text-indigo-200"
          >
            Clear search
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {filtered.map((faq) => (
            <SpotlightCard key={faq.id} className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <h3 className="text-[14px] font-semibold leading-snug tracking-[-0.01em] text-white">
                    {faq.q}
                  </h3>
                  <p className="mt-2 line-clamp-4 whitespace-pre-wrap text-[12.5px] leading-relaxed text-zinc-400">
                    {faq.a}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {confirmDeleteId === faq.id ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleDelete(faq.id)}
                        disabled={deletingId === faq.id}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/15 px-2 py-1.5 text-[10px] font-medium text-rose-200 transition-colors hover:bg-rose-500/25 disabled:opacity-50"
                      >
                        {deletingId === faq.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" strokeWidth={1.5} />
                        ) : null}
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded-lg border border-white/[0.08] bg-white/[0.03] px-2 py-1.5 text-[10px] text-zinc-400 hover:text-white"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => openEdit(faq)}
                        aria-label={`Edit FAQ: ${faq.q}`}
                        title="Edit FAQ"
                        className="rounded-lg border border-transparent p-1.5 text-zinc-500 transition-colors hover:border-white/[0.08] hover:bg-white/[0.04] hover:text-white"
                      >
                        <Edit3 className="h-3.5 w-3.5" strokeWidth={1.5} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(faq.id)}
                        aria-label={`Delete FAQ: ${faq.q}`}
                        title="Delete FAQ"
                        className="rounded-lg border border-transparent p-1.5 text-zinc-500 transition-colors hover:border-rose-500/20 hover:bg-rose-500/[0.08] hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-3">
                {faq.platforms.length === 0 ? (
                  <span className="rounded-full border border-white/[0.07] bg-white/[0.02] px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.1em] text-zinc-500">
                    all channels
                  </span>
                ) : (
                  faq.platforms.map((p) => {
                    const opt = PLATFORM_OPTIONS.find((o) => o.key === p.toLowerCase());
                    if (!opt) return null;
                    const Icon = opt.icon;
                    return (
                      <span
                        key={p}
                        className="inline-flex items-center gap-1 rounded-full border border-white/[0.07] bg-white/[0.02] px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.1em] text-zinc-400"
                      >
                        <Icon className={cn("h-2.5 w-2.5", opt.color)} strokeWidth={1.5} />
                        {opt.label}
                      </span>
                    );
                  })
                )}
                <span className="ml-auto flex items-center gap-2 font-mono text-[10px] text-zinc-600">
                  {faq.count > 0 && <span>{faq.count} uses</span>}
                  {faq.updatedAt && (
                    <span>
                      updated{" "}
                      {new Date(faq.updatedAt).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                      })}
                    </span>
                  )}
                </span>
              </div>
            </SpotlightCard>
          ))}
        </div>
      )}

      {editing && (
        <FaqEditorDrawer
          open={drawerOpen}
          onClose={() => {
            setDrawerOpen(false);
            setEditing(null);
          }}
          eventId={eventId}
          editing={editing}
          threshold={threshold}
          onSaved={handleSaved}
        />
      )}
    </DashboardPage>
  );
}
