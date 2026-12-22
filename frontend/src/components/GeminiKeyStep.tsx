"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  Check,
  ExternalLink,
  KeyRound,
  Loader2,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { api } from "@/lib/api";

/**
 * Optional bring-your-own Gemini key.
 *
 * Gemini is not used for matching or answering - Mistral does that. It is used
 * once per event to turn the organizer's description into starter FAQs. Google
 * AI Studio currently offers a free tier, so we recommend it without making it
 * mandatory.
 */

const GEMINI_KEYS_URL = "https://aistudio.google.com/apikey";

type Props = {
  onDone?: () => void;
  skippable?: boolean;
};

export function GeminiKeyStep({ onDone, skippable = true }: Props) {
  const [apiKey, setApiKey] = useState("");
  const [reveal, setReveal] = useState(false);
  const [checking, setChecking] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .getGeminiKeyStatus()
      .then((s) => {
        if (cancelled) return;
        if (s.configured) setSaved(true);
      })
      .catch(() => {
        // A failed status check is not fatal - the user can still add a key.
      })
      .finally(() => {
        if (!cancelled) setChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmed = apiKey.trim();
    if (!trimmed) {
      setError("Paste your Gemini API key first.");
      return;
    }

    setSaving(true);
    try {
      await api.saveGeminiKey(trimmed);
      setSaved(true);
      setApiKey("");
      setReveal(false);
    } catch (err: any) {
      setError(err?.message || "Could not save that key. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async () => {
    setError(null);
    setSaving(true);
    try {
      await api.removeGeminiKey();
      setSaved(false);
    } catch (err: any) {
      setError(err?.message || "Could not remove that key.");
    } finally {
      setSaving(false);
    }
  };

  if (saved) {
    return (
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-4">
          <Check className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
          <div className="flex-1">
            <p className="text-sm font-medium text-emerald-300">Gemini API key saved</p>
            <p className="mt-1 text-xs text-emerald-400/80">
              Verified and encrypted. New events can turn their description into starter FAQs.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {onDone && (
            <button
              type="button"
              onClick={onDone}
              className="min-w-[160px] flex-1 cursor-pointer rounded-lg bg-white px-5 py-2.5 font-semibold text-black transition-colors hover:bg-gray-200"
            >
              Continue
            </button>
          )}
          <button
            type="button"
            onClick={handleRemove}
            disabled={saving}
            className="flex cursor-pointer items-center gap-1.5 text-xs text-gray-400 transition-colors hover:text-red-400 disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Use a different key
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-5">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="flex items-center gap-2 text-lg font-semibold">
            <Sparkles className="h-5 w-5 text-amber-300" />
            Optional — Gemini starter FAQs
          </h3>
          <span className="rounded-full border border-emerald-400/25 bg-emerald-500/10 px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] text-emerald-300">
            Free tier
          </span>
        </div>
        <p className="text-xs leading-relaxed text-gray-400">
          (We recommend adding a Gemini key — it&apos;s free, and it turns your event description
          into a ready-to-use FAQ pack. Your wallet will thank you.)
        </p>
        <p className="text-xs leading-relaxed text-gray-500">
          Mistral still does the matching and answering. Gemini only writes the first draft of your
          FAQs from the description you provide.
        </p>
      </div>

      <ol className="space-y-2 rounded-xl border border-white/10 bg-black/20 p-4 text-xs text-gray-400">
        <li className="flex gap-2">
          <span className="font-semibold text-amber-300">1.</span>
          <span>
            Open{" "}
            <a
              href={GEMINI_KEYS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-amber-300 underline hover:text-amber-200"
            >
              aistudio.google.com/apikey
              <ExternalLink className="h-3 w-3" />
            </a>
          </span>
        </li>
        <li className="flex gap-2">
          <span className="font-semibold text-amber-300">2.</span>
          <span>Click <span className="text-gray-300">Create API key</span> and copy it.</span>
        </li>
        <li className="flex gap-2">
          <span className="font-semibold text-amber-300">3.</span>
          <span>Paste it below. We verify it with Google, then store it encrypted.</span>
        </li>
      </ol>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-xs text-red-400">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="space-y-2">
        <label className="text-sm font-medium text-gray-300">Gemini API key</label>
        <div className="relative">
          <input
            type={reveal ? "text" : "password"}
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="e.g. AIza..."
            autoComplete="off"
            spellCheck={false}
            className="w-full rounded-lg border border-white/10 bg-black/50 px-4 py-2.5 pr-20 font-mono text-sm text-white placeholder:text-gray-600 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
          />
          <button
            type="button"
            onClick={() => setReveal((v) => !v)}
            className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer text-[11px] text-gray-500 transition-colors hover:text-gray-300"
          >
            {reveal ? "Hide" : "Show"}
          </button>
        </div>
      </div>

      <div className="flex items-start gap-2 text-[11px] text-gray-500">
        <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>
          Your key is encrypted with AES-256-GCM before storage and is never sent back to the
          browser. It is only used for starter FAQ generation, and there is no shared server key.
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-3 pt-1">
        <button
          type="submit"
          disabled={saving || checking}
          className="flex cursor-pointer items-center gap-2 rounded-lg bg-white px-5 py-2.5 font-semibold text-black transition-colors hover:bg-gray-200 disabled:opacity-50"
        >
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          <KeyRound className="h-4 w-4" />
          Save Gemini key
        </button>
        {skippable && (
          <button
            type="button"
            onClick={onDone}
            disabled={!onDone}
            className="cursor-pointer text-xs text-gray-500 transition-colors hover:text-gray-300 disabled:opacity-40"
          >
            Skip — I&apos;ll add FAQs manually
          </button>
        )}
      </div>
    </form>
  );
}

export default GeminiKeyStep;
