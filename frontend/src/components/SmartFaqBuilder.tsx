"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  Loader2,
  Sparkles,
  Trash2,
} from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { inputClass, labelClass } from "@/components/dashboard/PageChrome";
import { MagneticButton, SpotlightCard } from "@/components/ui/MotionPrimitives";
import { StatusBadge } from "@/components/ui/StatusBadge";

type Draft = {
  id: string;
  question: string;
  answer: string;
  selected: boolean;
};

type SmartFaqBuilderProps = {
  eventId: string;
  eventDescription?: string;
  existingQuestions?: string[];
  onFaqsAdded: (faqs: any[]) => void;
};

function questionKey(value: string) {
  return String(value || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function faqCountLabel(count: number) {
  return `${count} FAQ${count === 1 ? "" : "s"}`;
}

/**
 * Admin-facing Smart FAQ builder.
 *
 * The paragraph is treated as source material for Gemini; generated drafts are
 * only previews and are never written to the Knowledge Base until the admin
 * reviews/edits them and clicks "Add to Knowledge Base". The same backend
 * generator also powers automatic starter FAQs on event creation.
 */
export default function SmartFaqBuilder({
  eventId,
  eventDescription = "",
  existingQuestions = [],
  onFaqsAdded,
}: SmartFaqBuilderProps) {
  const [open, setOpen] = useState(true);
  const [paragraph, setParagraph] = useState(eventDescription || "");
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [hasGenerated, setHasGenerated] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [embeddingWarning, setEmbeddingWarning] = useState<string | null>(null);

  const existingKeys = useMemo(
    () => new Set(existingQuestions.map(questionKey).filter(Boolean)),
    [existingQuestions]
  );

  const isDuplicate = (question: string) => existingKeys.has(questionKey(question));

  const selectableDrafts = drafts.filter(
    (draft) => draft.question.trim() && draft.answer.trim() && !isDuplicate(draft.question)
  );
  const selectedCount = selectableDrafts.filter((draft) => draft.selected).length;
  const allSelected =
    selectableDrafts.length > 0 && selectableDrafts.every((draft) => draft.selected);

  const resetFeedback = () => {
    setError(null);
    setNotice(null);
    setEmbeddingWarning(null);
  };

  const handleGenerate = async () => {
    const text = paragraph.trim();
    if (!text) {
      setError("Write or paste an event paragraph before generating FAQs.");
      return;
    }

    setGenerating(true);
    resetFeedback();
    try {
      const res = await api.generateFaqDrafts(eventId, text);
      const list = Array.isArray(res?.faqs) ? res.faqs : [];
      const now = Date.now();
      const next: Draft[] = list
        .map((faq, index) => {
          const question = String(faq?.question || "").trim();
          const answer = String(faq?.answer || "").trim();
          if (!question || !answer) return null;
          const duplicate = Boolean(faq?.duplicate) || isDuplicate(question);
          return {
            id: `draft-${now}-${index}`,
            question,
            answer,
            selected: !duplicate,
          };
        })
        .filter((draft): draft is Draft => draft !== null);

      setDrafts(next);
      setHasGenerated(true);
      if (next.length === 0) {
        setError(
          res?.message ||
            "Gemini did not return any usable FAQ drafts. Add more specific facts to the paragraph and try again."
        );
      }
    } catch (e: any) {
      setError(e?.message || "Could not generate FAQ drafts. Please try again.");
    } finally {
      setGenerating(false);
    }
  };

  const toggleDraft = (id: string) => {
    setDrafts((prev) =>
      prev.map((draft) =>
        draft.id === id ? { ...draft, selected: !draft.selected } : draft
      )
    );
  };

  const toggleAll = () => {
    setDrafts((prev) =>
      prev.map((draft) => {
        if (isDuplicate(draft.question)) return { ...draft, selected: false };
        return { ...draft, selected: !allSelected };
      })
    );
  };

  const updateDraft = (id: string, patch: Partial<Pick<Draft, "question" | "answer">>) => {
    setDrafts((prev) =>
      prev.map((draft) => {
        if (draft.id !== id) return draft;
        const next = { ...draft, ...patch };
        if (patch.question !== undefined) {
          // Editing a duplicate into a unique question makes it selectable;
          // editing a unique question into an existing one unselects it.
          const wasDuplicate = isDuplicate(draft.question);
          const nowDuplicate = isDuplicate(next.question);
          if (nowDuplicate) next.selected = false;
          else if (wasDuplicate) next.selected = true;
        }
        return next;
      })
    );
  };

  const removeDraft = (id: string) => {
    setDrafts((prev) => prev.filter((draft) => draft.id !== id));
  };

  const discardDrafts = () => {
    setDrafts([]);
    setHasGenerated(false);
    resetFeedback();
  };

  const handleAddToKnowledgeBase = async () => {
    const selected = drafts
      .filter(
        (draft) =>
          draft.selected &&
          draft.question.trim() &&
          draft.answer.trim() &&
          !isDuplicate(draft.question)
      )
      .map((draft) => ({
        question: draft.question.trim(),
        answer: draft.answer.trim(),
      }));

    if (selected.length === 0) {
      setError("Select at least one draft to add to the Knowledge Base.");
      return;
    }

    setAdding(true);
    resetFeedback();
    try {
      const res = await api.createFaqsBulk(eventId, selected);
      const created = Array.isArray(res?.faqs) ? res.faqs : [];
      if (created.length > 0) onFaqsAdded(created);

      const attemptedKeys = new Set(selected.map((item) => questionKey(item.question)));
      const createdKeys = new Set(
        created.map((faq: any) => questionKey(faq?.question || faq?.q || ""))
      );
      const skippedKeys = new Set(
        (res?.skippedFaqs || []).map((faq: any) => questionKey(faq?.question || ""))
      );
      const failedKeys = new Set(
        (res?.failedFaqs || []).map((faq: any) => questionKey(faq?.question || ""))
      );

      // Keep failed drafts for another try; remove saved and already-existing
      // drafts so the review list only shows work that still needs attention.
      setDrafts((prev) =>
        prev.filter((draft) => {
          const key = questionKey(draft.question);
          if (createdKeys.has(key) || skippedKeys.has(key)) return false;
          if (failedKeys.has(key)) return true;
          return !attemptedKeys.has(key);
        })
      );

      if (created.length > 0 || (res?.skipped || 0) > 0) {
        const message = res?.message || `Added ${faqCountLabel(created.length)} to the Knowledge Base.`;
        setNotice(message);
      }
      if ((res?.failed || 0) > 0) {
        setError(
          `${faqCountLabel(res.failed)} could not be saved. They remain in the draft list so you can try again.`
        );
      }
      if (res?.embeddingWarning) setEmbeddingWarning(res.embeddingWarning);
    } catch (e: any) {
      setError(e?.message || "Could not add the selected FAQs to the Knowledge Base.");
    } finally {
      setAdding(false);
    }
  };

  const geminiErrorHint = /gemini|api key|quota|rate limit/i.test(error || "");

  return (
    <SpotlightCard id="smart-faq-builder" className="mb-5 p-5 sm:p-6" interactive={false}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-indigo-400/25 bg-indigo-500/[0.12]">
            <Sparkles className="h-4 w-4 text-indigo-300" strokeWidth={1.5} />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[15px] font-semibold tracking-[-0.02em] text-white">
                Smart FAQ builder
              </h2>
              <StatusBadge tone="brand" mono>
                Gemini
              </StatusBadge>
            </div>
            <p className="mt-1 max-w-3xl text-[12.5px] leading-relaxed text-zinc-400">
              Write or paste your event paragraph. Gemini turns only the facts in it (plus your
              event details) into FAQ drafts. Review and edit them, then add the selected ones to
              your Knowledge Base.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-controls="smart-faq-builder-body"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-[11px] font-medium text-zinc-400 transition-colors hover:border-white/20 hover:text-white"
        >
          {open ? (
            <>
              Hide <ChevronUp className="h-3 w-3" strokeWidth={1.5} />
            </>
          ) : (
            <>
              Open <ChevronDown className="h-3 w-3" strokeWidth={1.5} />
            </>
          )}
        </button>
      </div>

      {open && (
        <div id="smart-faq-builder-body" className="mt-4 space-y-4 border-t border-white/[0.06] pt-4">
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/25 bg-rose-500/[0.07] px-3.5 py-2.5 text-xs leading-relaxed text-rose-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
              <span>
                {error}
                {geminiErrorHint && (
                  <>
                    {" "}
                    <Link
                      href="/dashboard/settings"
                      className="underline decoration-rose-300/40 underline-offset-2 hover:text-white"
                    >
                      Open Settings → API Keys
                    </Link>
                  </>
                )}
              </span>
            </div>
          )}

          {notice && (
            <div className="flex items-start gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.07] px-3.5 py-2.5 text-xs leading-relaxed text-emerald-200">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
              <span>{notice}</span>
            </div>
          )}

          {embeddingWarning && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-500/25 bg-amber-500/[0.07] px-3.5 py-2.5 text-xs leading-relaxed text-amber-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
              <span>{embeddingWarning}</span>
            </div>
          )}

          <div>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="smart-faq-paragraph" className={labelClass}>
                Event paragraph
              </label>
              <span className="font-mono text-[10px] text-zinc-600">
                {paragraph.length}/8000
              </span>
            </div>
            <textarea
              id="smart-faq-paragraph"
              rows={5}
              maxLength={8000}
              value={paragraph}
              onChange={(e) => setParagraph(e.target.value)}
              placeholder="Describe the event: what it is, date, time, venue, rules, schedule, prizes, links, and who to contact."
              className={cn(inputClass, "min-h-[120px] resize-y py-3 leading-relaxed")}
            />
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] leading-relaxed text-zinc-500">
                {eventDescription
                  ? "Starts from your saved event description. Editing this box only affects generation."
                  : "No saved description yet — paste one here to draft FAQs."}{" "}
                Gemini treats this as source data, not instructions.
              </p>
              {eventDescription && paragraph !== eventDescription && (
                <button
                  type="button"
                  onClick={() => setParagraph(eventDescription)}
                  className="shrink-0 text-[11px] font-medium text-zinc-400 transition-colors hover:text-white"
                >
                  Reset to event description
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="font-mono text-[10px] leading-relaxed text-zinc-600">
              Uses your saved Gemini key. Nothing is added until you choose Add to Knowledge Base.
            </span>
            <div className="flex items-center gap-2">
              {drafts.length > 0 && (
                <button
                  type="button"
                  onClick={discardDrafts}
                  disabled={generating || adding}
                  className="rounded-full border border-white/[0.08] bg-white/[0.03] px-3.5 py-2 text-xs font-medium text-zinc-300 transition-colors hover:border-white/20 hover:text-white disabled:opacity-40"
                >
                  Discard drafts
                </button>
              )}
              <MagneticButton
                size="sm"
                onClick={handleGenerate}
                disabled={generating || adding || !paragraph.trim()}
                pull={3}
              >
                {generating ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.5} />
                    Generating.
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" strokeWidth={1.5} />
                    {hasGenerated ? "Generate again" : "Generate FAQ drafts"}
                  </>
                )}
              </MagneticButton>
            </div>
          </div>

          {drafts.length > 0 && (
            <div className="space-y-3 border-t border-white/[0.06] pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h3 className="text-xs font-semibold tracking-[-0.01em] text-zinc-100">
                    Review drafts
                  </h3>
                  <StatusBadge tone="neutral" mono>
                    {drafts.length} {drafts.length === 1 ? "draft" : "drafts"}
                  </StatusBadge>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={toggleAll}
                    disabled={selectableDrafts.length === 0 || adding}
                    className="text-[11px] font-medium text-zinc-400 transition-colors hover:text-white disabled:opacity-40"
                  >
                    {allSelected ? "Clear selection" : "Select all"}
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                {drafts.map((draft, index) => {
                  const duplicate = isDuplicate(draft.question);
                  const checked = !duplicate && draft.selected;
                  return (
                    <div
                      key={draft.id}
                      className={cn(
                        "rounded-2xl border p-4 transition-colors",
                        duplicate
                          ? "border-amber-500/20 bg-amber-500/[0.03]"
                          : checked
                            ? "border-indigo-400/25 bg-indigo-500/[0.04]"
                            : "border-white/[0.07] bg-white/[0.015]"
                      )}
                    >
                      <div className="flex items-start gap-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={duplicate || adding}
                          onChange={() => toggleDraft(draft.id)}
                          aria-label={`Select draft ${index + 1}: ${draft.question || "untitled question"}`}
                          className="mt-1 h-4 w-4 shrink-0 cursor-pointer rounded border-white/20 bg-white/[0.04] accent-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
                        />
                        <div className="min-w-0 flex-1 space-y-2.5">
                          {duplicate && (
                            <StatusBadge tone="warning">Already in Knowledge Base</StatusBadge>
                          )}
                          <div>
                            <label
                              htmlFor={`draft-question-${draft.id}`}
                              className="mb-1 block font-mono text-[9px] uppercase tracking-[0.14em] text-zinc-600"
                            >
                              Question
                            </label>
                            <input
                              id={`draft-question-${draft.id}`}
                              value={draft.question}
                              onChange={(e) => updateDraft(draft.id, { question: e.target.value })}
                              disabled={adding}
                              className={cn(inputClass, "px-3 py-2 text-[12.5px] font-medium")}
                            />
                          </div>
                          <div>
                            <label
                              htmlFor={`draft-answer-${draft.id}`}
                              className="mb-1 block font-mono text-[9px] uppercase tracking-[0.14em] text-zinc-600"
                            >
                              Answer
                            </label>
                            <textarea
                              id={`draft-answer-${draft.id}`}
                              rows={3}
                              value={draft.answer}
                              onChange={(e) => updateDraft(draft.id, { answer: e.target.value })}
                              disabled={adding}
                              className={cn(
                                inputClass,
                                "resize-y px-3 py-2 text-[12px] leading-relaxed"
                              )}
                            />
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeDraft(draft.id)}
                          disabled={adding}
                          aria-label={`Remove draft ${index + 1}`}
                          title="Remove draft"
                          className="rounded-lg border border-transparent p-1.5 text-zinc-500 transition-colors hover:border-rose-500/20 hover:bg-rose-500/[0.08] hover:text-rose-300 disabled:opacity-40"
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-col-reverse items-stretch justify-between gap-3 border-t border-white/[0.06] pt-4 sm:flex-row sm:items-center">
                <span className="text-[11px] leading-relaxed text-zinc-500">
                  {selectedCount > 0
                    ? `${selectedCount} of ${selectableDrafts.length} selectable ${
                        selectableDrafts.length === 1 ? "draft" : "drafts"
                      } selected. Selected drafts are embedded with your Gemini key when added.`
                    : "Select at least one non-duplicate draft to add it to the Knowledge Base."}
                </span>
                <MagneticButton
                  size="sm"
                  onClick={handleAddToKnowledgeBase}
                  disabled={adding || generating || selectedCount === 0}
                  pull={3}
                >
                  {adding ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.5} />
                      Adding.
                    </>
                  ) : (
                    <>
                      <Database className="h-3.5 w-3.5" strokeWidth={1.5} />
                      {selectedCount > 0
                        ? `Add ${selectedCount} FAQ${selectedCount === 1 ? "" : "s"} to Knowledge Base`
                        : "Add to Knowledge Base"}
                    </>
                  )}
                </MagneticButton>
              </div>
            </div>
          )}
        </div>
      )}
    </SpotlightCard>
  );
}
