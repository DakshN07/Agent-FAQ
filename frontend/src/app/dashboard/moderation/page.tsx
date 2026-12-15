"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Ban,
  RotateCcw,
  ShieldCheck,
  Hash,
  MessageCircle,
  Send,
  Globe,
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
} from "@/components/dashboard/PageChrome";
import { StatusBadge, CHANNEL_META, normalizeChannel } from "@/components/ui/StatusBadge";
import { SpotlightCard, relativeTime } from "@/components/ui/MotionPrimitives";

type FlagStatus = "Flagged" | "Blocked" | "Dismissed";

type FlaggedItem = {
  id: string;
  name: string;
  platform: string;
  channelKey: "discord" | "slack" | "telegram" | "web";
  reason: string;
  severity: string;
  status: FlagStatus;
  createdAt?: string;
};

const CHANNEL_ICONS: Record<string, React.ComponentType<{ className?: string; strokeWidth?: number }>> = {
  discord: Hash,
  slack: MessageCircle,
  telegram: Send,
  web: Globe,
};

function severityTone(sev: string): "danger" | "warning" | "info" | "neutral" {
  const s = sev.toLowerCase();
  if (s === "high" || s === "critical") return "danger";
  if (s === "medium") return "warning";
  if (s === "low") return "info";
  return "neutral";
}

function statusTone(status: FlagStatus): "warning" | "danger" | "neutral" {
  if (status === "Flagged") return "warning";
  if (status === "Blocked") return "danger";
  return "neutral";
}

export default function ModerationPage() {
  const { eventId, ready } = useActiveEvent();
  const [items, setItems] = useState<FlaggedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"All" | FlagStatus>("All");

  const load = useCallback(async () => {
    if (!eventId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const events = await api.getModerationEvents(eventId);
      const list = Array.isArray(events)
        ? events
        : Array.isArray((events as any)?.data)
          ? (events as any).data
          : [];
      setItems(
        list.map((e: any, idx: number) => {
          const platformRaw = e?.platform || e?.channel || "Web";
          return {
            id: String(e?._id || `mod-${idx}`),
            name: e?.userId?.username || e?.userId?.email || e?.user || e?.username || `User_${idx + 1}`,
            platform: platformRaw,
            channelKey: normalizeChannel(platformRaw),
            reason: e?.reason || e?.message || e?.text || "Policy violation",
            severity: e?.severity || "Medium",
            status: e?.status === "Blocked" || e?.status === "Dismissed" ? e.status : "Flagged",
            createdAt: e?.createdAt || e?.timestamp,
          };
        })
      );
    } catch (e: any) {
      setError(e?.message || "Could not load moderation events.");
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    if (!ready) return;
    load();
  }, [ready, load]);

  const setStatus = (id: string, status: FlagStatus) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, status } : item)));
  };

  const counts = useMemo(() => {
    const c = { Flagged: 0, Blocked: 0, Dismissed: 0 };
    items.forEach((i) => {
      c[i.status] += 1;
    });
    return c;
  }, [items]);

  const filtered = useMemo(
    () => (filter === "All" ? items : items.filter((i) => i.status === filter)),
    [items, filter]
  );

  if (!ready) {
    return (
      <DashboardPage>
        <LoadingState label="Opening moderation queue…" />
      </DashboardPage>
    );
  }

  if (!eventId) {
    return (
      <DashboardPage>
        <PageHeader eyebrow="Knowledge · Trust & safety" title="Moderation" />
        <NoEventState />
      </DashboardPage>
    );
  }

  return (
    <DashboardPage>
      <PageHeader
        eyebrow="Knowledge · trust & safety"
        title="Moderation"
        description="Spam, toxic messages and prompt-injection attempts flagged by the moderation agent across your connected channels."
        actions={
          <>
            <StatusBadge tone="warning" dot pulse={counts.Flagged > 0}>
              {counts.Flagged} flagged
            </StatusBadge>
            <StatusBadge tone="danger" dot>
              {counts.Blocked} blocked
            </StatusBadge>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-full border border-white/[0.07] bg-white/[0.025] p-1">
          {(["All", "Flagged", "Blocked", "Dismissed"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={cn(
                "rounded-full px-3 py-1.5 text-[11px] font-medium transition-colors",
                filter === f
                  ? "bg-white/[0.08] text-white"
                  : "text-zinc-500 hover:text-zinc-300"
              )}
            >
              {f}
              <span className="ml-1.5 font-mono text-[10px] text-zinc-500 tnum">
                {f === "All" ? items.length : counts[f]}
              </span>
            </button>
          ))}
        </div>
        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-600">
          live from moderation pipeline
        </span>
      </div>

      {loading ? (
        <LoadingState label="Loading moderation events…" />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : filtered.length === 0 ? (
        <SpotlightCard className="p-10 text-center" interactive={false}>
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.08]">
            <ShieldCheck className="h-5 w-5 text-emerald-400" strokeWidth={1.5} />
          </span>
          <h2 className="mt-4 text-base font-semibold tracking-[-0.02em] text-white">
            {items.length === 0 ? "No flagged activity" : "Nothing in this view"}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-[13px] leading-relaxed text-zinc-400">
            {items.length === 0
              ? "The moderation agent screens every incoming message before retrieval. Spam, toxic content and prompt-injection attempts will appear here."
              : "Try a different status filter to see other triage decisions."}
          </p>
        </SpotlightCard>
      ) : (
        <SpotlightCard className="overflow-hidden" interactive={false}>
          {/* Desktop table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-white/[0.06] bg-white/[0.015] font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500">
                  <th className="px-5 py-3 font-medium">User</th>
                  <th className="px-4 py-3 font-medium">Platform</th>
                  <th className="px-4 py-3 font-medium">Reason</th>
                  <th className="px-4 py-3 font-medium">Severity</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => {
                  const meta = CHANNEL_META[item.channelKey];
                  const Icon = CHANNEL_ICONS[item.channelKey] || Globe;
                  return (
                    <tr
                      key={item.id}
                      className="border-b border-white/[0.04] transition-colors last:border-b-0 hover:bg-white/[0.02]"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.04] text-[10px] font-semibold text-zinc-300">
                            {item.name.charAt(0).toUpperCase()}
                          </span>
                          <div className="min-w-0">
                            <div className="truncate font-medium text-zinc-100">{item.name}</div>
                            {item.createdAt && (
                              <div className="font-mono text-[10px] text-zinc-600">
                                {relativeTime(item.createdAt)}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className={cn("inline-flex items-center gap-1.5 font-mono text-[10px]", meta.color)}>
                          <Icon className="h-3 w-3" strokeWidth={1.5} />
                          {meta.label}
                        </span>
                      </td>
                      <td className="max-w-xs px-4 py-3.5 text-zinc-300">
                        <span className="line-clamp-2">{item.reason}</span>
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge tone={severityTone(item.severity)} mono>
                          {item.severity}
                        </StatusBadge>
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge tone={statusTone(item.status)} dot>
                          {item.status}
                        </StatusBadge>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          {item.status === "Flagged" ? (
                            <>
                              <button
                                type="button"
                                onClick={() => setStatus(item.id, "Dismissed")}
                                className="rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-[10px] font-medium text-zinc-400 transition-colors hover:border-white/20 hover:text-white"
                              >
                                Dismiss
                              </button>
                              <button
                                type="button"
                                onClick={() => setStatus(item.id, "Blocked")}
                                className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-b from-rose-500 to-rose-600 px-2.5 py-1.5 text-[10px] font-medium text-white shadow-[0_6px_18px_-8px_rgba(244,63,94,0.7)] transition-all hover:from-rose-400 hover:to-rose-500"
                              >
                                <Ban className="h-3 w-3" strokeWidth={1.5} />
                                Block user
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setStatus(item.id, "Flagged")}
                              className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-[10px] font-medium text-zinc-400 transition-colors hover:border-white/20 hover:text-white"
                            >
                              <RotateCcw className="h-3 w-3" strokeWidth={1.5} />
                              Reopen
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="divide-y divide-white/[0.05] md:hidden">
            {filtered.map((item) => {
              const meta = CHANNEL_META[item.channelKey];
              const Icon = CHANNEL_ICONS[item.channelKey] || Globe;
              return (
                <div key={item.id} className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-xs font-medium text-zinc-100">{item.name}</div>
                      <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] text-zinc-600">
                        <Icon className={cn("h-3 w-3", meta.color)} strokeWidth={1.5} />
                        {meta.label}
                        {item.createdAt && <span>· {relativeTime(item.createdAt)}</span>}
                      </div>
                    </div>
                    <StatusBadge tone={statusTone(item.status)} dot>
                      {item.status}
                    </StatusBadge>
                  </div>
                  <p className="mt-2.5 text-xs leading-relaxed text-zinc-400">{item.reason}</p>
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <StatusBadge tone={severityTone(item.severity)} mono>
                      {item.severity}
                    </StatusBadge>
                    {item.status === "Flagged" ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setStatus(item.id, "Dismissed")}
                          className="rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-[10px] text-zinc-400"
                        >
                          Dismiss
                        </button>
                        <button
                          type="button"
                          onClick={() => setStatus(item.id, "Blocked")}
                          className="rounded-lg bg-rose-500 px-2.5 py-1.5 text-[10px] font-medium text-white"
                        >
                          Block
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setStatus(item.id, "Flagged")}
                        className="rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-[10px] text-zinc-400"
                      >
                        Reopen
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </SpotlightCard>
      )}
    </DashboardPage>
  );
}
