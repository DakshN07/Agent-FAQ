"use client";

import { useEffect, useState } from "react";
import { X, Loader2, Check, AlertCircle, Hash, SlidersHorizontal } from "lucide-react";
import { api } from "@/lib/api";

/**
 * Pick which channels the connected bot answers in.
 *
 * Leaving everything unchecked means "answer everywhere the bot can see" —
 * which is the default right after connecting. Selecting specific channels
 * narrows the adapter's allow-list so the bot stays quiet elsewhere.
 */
type Props = {
  eventId: string;
  platform: "discord" | "slack";
  platformName: string;
  onClose: () => void;
  onSaved: () => void;
};

export default function ChannelPickerDialog({
  eventId,
  platform,
  platformName,
  onClose,
  onSaved,
}: Props) {
  const [channels, setChannels] = useState<{ id: string; name: string; topic?: string }[] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .getIntegrationChannels(eventId, platform)
      .then((res) => {
        if (cancelled) return;
        setChannels(res.channels || []);
        setSelected(new Set(res.selected || []));
      })
      .catch((e: any) => {
        if (!cancelled) setError(e?.message || `Could not list ${platformName} channels.`);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [eventId, platform, platformName]);

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSave = async () => {
    setError(null);
    setSaving(true);
    try {
      await api.setIntegrationChannels(eventId, platform, Array.from(selected));
      onSaved();
    } catch (e: any) {
      setError(e?.message || "Could not save the channel selection.");
      setSaving(false);
    }
  };

  const answersEverywhere = selected.size === 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-2xl border border-white/[0.1] bg-[#0b0c10] p-6 text-zinc-100 shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="channel-picker-title"
      >
        <div className="mb-1 flex items-start justify-between gap-3">
          <div>
            <h2 id="channel-picker-title" className="flex items-center gap-2 text-lg font-semibold">
              <SlidersHorizontal className="h-4 w-4 text-indigo-300" strokeWidth={1.5} />
              {platformName} channels
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-zinc-400">
              Choose where the bot should answer. Select none to answer in every channel it can see.
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-md p-1 text-zinc-500 transition-colors hover:bg-white/[0.06] hover:text-zinc-200 cursor-pointer"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex-1 min-h-0 overflow-y-auto pr-1">
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-zinc-500" strokeWidth={1.5} />
            </div>
          ) : channels && channels.length > 0 ? (
            <ul className="space-y-1.5">
              {channels.map((channel) => {
                const checked = selected.has(channel.id);
                return (
                  <li key={channel.id}>
                    <label
                      className={`flex cursor-pointer items-center gap-3 rounded-lg border p-2.5 transition-colors ${
                        checked
                          ? "border-indigo-400/40 bg-indigo-500/10"
                          : "border-white/[0.07] bg-white/[0.02] hover:bg-white/[0.04]"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggle(channel.id)}
                        className="h-4 w-4 cursor-pointer accent-indigo-500"
                      />
                      <Hash className="h-3.5 w-3.5 shrink-0 text-zinc-500" strokeWidth={1.5} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm text-zinc-100">{channel.name}</span>
                        {channel.topic && (
                          <span className="block truncate text-xs text-zinc-500">{channel.topic}</span>
                        )}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="py-6 text-center text-sm text-zinc-500">
              No readable channels found. Make sure the bot was added to the server/workspace and can
              see the channels you want it to cover.
            </p>
          )}
        </div>

        <div className="mt-4 flex items-center justify-between gap-3 text-[11px] text-zinc-500">
          <span>
            {answersEverywhere
              ? "Answering in all channels"
              : `${selected.size} channel${selected.size === 1 ? "" : "s"} selected`}
          </span>
          {!answersEverywhere && (
            <button
              type="button"
              onClick={() => setSelected(new Set())}
              className="text-indigo-300 transition-colors hover:text-indigo-200 cursor-pointer"
            >
              Clear selection
            </button>
          )}
        </div>

        {error && (
          <div className="mt-3 flex items-start gap-2 rounded-lg border border-rose-500/25 bg-rose-500/10 p-3 text-xs text-rose-300">
            <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
            <span>{error}</span>
          </div>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button
            onClick={onClose}
            className="rounded-lg px-4 py-2 text-sm font-medium text-zinc-400 transition-colors hover:bg-white/[0.05] hover:text-zinc-200 cursor-pointer"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving || loading}
            className="flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-medium text-black transition-colors hover:bg-zinc-200 disabled:opacity-50 cursor-pointer"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            Save channels
          </button>
        </div>
      </div>
    </div>
  );
}
