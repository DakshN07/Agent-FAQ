"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  RefreshCw,
  MessageSquare,
  CheckCircle2,
  AlertTriangle,
  Activity,
  Loader2,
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
  SectionLabel,
} from "@/components/dashboard/PageChrome";
import { PlatformBarChart, ResolutionDonut } from "@/components/dashboard/Charts";
import { SpotlightCard, CountUp } from "@/components/ui/MotionPrimitives";
import { StatusBadge, CHANNEL_META } from "@/components/ui/StatusBadge";

const CHANNELS = [
  { key: "discord", icon: Hash },
  { key: "slack", icon: MessageCircle },
  { key: "telegram", icon: Send },
  { key: "web", icon: Globe },
] as const;

export default function AnalyticsPage() {
  const { eventId, ready } = useActiveEvent();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!eventId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.getAnalytics(eventId);
      setData(res || {});
    } catch (e: any) {
      setError(e?.message || "Could not load analytics for this workspace.");
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    if (!ready) return;
    load();
  }, [ready, load]);

  const derived = useMemo(() => {
    const total = Number(data?.totalQueries ?? 0) || 0;
    const matched = Number(data?.matched ?? 0) || 0;
    const unmatched = Number(data?.unmatched ?? 0) || 0;
    const resolvedRate = total > 0 ? (matched / total) * 100 : 0;
    const perPlatform = data?.perPlatform || {};
    const platformRows = CHANNELS.map((c) => ({
      ...c,
      meta: CHANNEL_META[c.key],
      value: Number(perPlatform[c.key] ?? 0) || 0,
    }));
    const platformTotal = platformRows.reduce((s, r) => s + r.value, 0);
    return { total, matched, unmatched, resolvedRate, platformRows, platformTotal };
  }, [data]);

  if (!ready) {
    return (
      <DashboardPage>
        <LoadingState label="Loading analytics…" />
      </DashboardPage>
    );
  }

  if (!eventId) {
    return (
      <DashboardPage>
        <PageHeader eyebrow="System" title="Analytics" />
        <NoEventState />
      </DashboardPage>
    );
  }

  return (
    <DashboardPage>
      <PageHeader
        eyebrow="System · performance"
        title="Analytics"
        description="How your support agent is performing — volume, auto-resolution and where conversations come from."
        actions={
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.09] bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-zinc-200 transition-colors hover:border-white/20 hover:bg-white/[0.07] disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.5} />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} />
            )}
            Refresh
          </button>
        }
      />

      {loading && !data ? (
        <LoadingState label="Crunching conversation metrics…" />
      ) : error && !data ? (
        <ErrorState message={error} onRetry={load} />
      ) : (
        <>
          {/* Summary strip */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              {
                label: "Total queries",
                display: <CountUp value={derived.total} className="text-2xl font-semibold tracking-[-0.03em] text-white" />,
                icon: Activity,
                color: "text-indigo-300",
                sub: "all channels",
              },
              {
                label: "Auto-resolved",
                display: <CountUp value={derived.matched} className="text-2xl font-semibold tracking-[-0.03em] text-white" />,
                icon: CheckCircle2,
                color: "text-emerald-400",
                sub: `${derived.resolvedRate.toFixed(1)}% of queries`,
              },
              {
                label: "Escalated",
                display: <CountUp value={derived.unmatched} className="text-2xl font-semibold tracking-[-0.03em] text-white" />,
                icon: AlertTriangle,
                color: "text-amber-400",
                sub: "sent to human review",
              },
              {
                label: "Platforms active",
                display: (
                  <span className="text-2xl font-semibold tracking-[-0.03em] text-white tnum">
                    {derived.platformRows.filter((r) => r.value > 0).length}
                    <span className="text-sm text-zinc-500"> / 4</span>
                  </span>
                ),
                icon: BarChart3,
                color: "text-violet-300",
                sub: "with recorded queries",
              },
            ].map((kpi) => {
              const Icon = kpi.icon;
              return (
                <SpotlightCard key={kpi.label} className="p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                        {kpi.label}
                      </div>
                      <div className="mt-2">{kpi.display}</div>
                    </div>
                    <Icon className={cn("h-4 w-4 shrink-0", kpi.color)} strokeWidth={1.5} />
                  </div>
                  <div className="mt-2 text-[11px] text-zinc-500">{kpi.sub}</div>
                </SpotlightCard>
              );
            })}
          </div>

          {/* Charts */}
          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[1.15fr_1fr]">
            <SpotlightCard className="p-5 sm:p-6" interactive={false}>
              <SectionLabel
                right={
                  <span className="font-mono text-[10px] text-zinc-600">
                    {derived.total.toLocaleString()} queries
                  </span>
                }
              >
                Queries by platform
              </SectionLabel>
              <PlatformBarChart perPlatform={data?.perPlatform} height={240} />
            </SpotlightCard>

            <SpotlightCard className="p-5 sm:p-6" interactive={false}>
              <SectionLabel>Resolution breakdown</SectionLabel>
              <ResolutionDonut matched={derived.matched} unmatched={derived.unmatched} />
            </SpotlightCard>
          </div>

          {/* Channel table */}
          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[1.3fr_1fr]">
            <SpotlightCard className="overflow-hidden" interactive={false}>
              <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
                <div>
                  <div className="text-sm font-semibold tracking-[-0.02em] text-white">Channel share</div>
                  <div className="mt-0.5 text-[11px] text-zinc-500">Distribution of support volume</div>
                </div>
                <StatusBadge tone="neutral" mono>
                  {derived.platformTotal} attributed
                </StatusBadge>
              </div>
              <div className="divide-y divide-white/[0.05]">
                {derived.platformRows.map((row) => {
                  const Icon = row.icon;
                  const pct = derived.platformTotal > 0 ? (row.value / derived.platformTotal) * 100 : 0;
                  return (
                    <div key={row.key} className="flex items-center gap-3 px-5 py-3.5">
                      <span
                        className={cn(
                          "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border",
                          row.meta.bg,
                          row.meta.border
                        )}
                      >
                        <Icon className={cn("h-4 w-4", row.meta.color)} strokeWidth={1.5} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-zinc-200">{row.meta.label}</span>
                          <span className="font-mono text-[11px] text-zinc-400 tnum">
                            {row.value.toLocaleString()}
                            <span className="ml-1.5 text-zinc-600">{pct.toFixed(1)}%</span>
                          </span>
                        </div>
                        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.05]">
                          <div
                            className="h-full rounded-full transition-[width] duration-700"
                            style={{ width: `${pct}%`, backgroundColor: row.meta.hex }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </SpotlightCard>

            <SpotlightCard className="p-5 sm:p-6" interactive={false}>
              <SectionLabel>Reading your metrics</SectionLabel>
              <div className="space-y-4">
                <div>
                  <div className="flex items-center gap-2 text-xs font-medium text-zinc-100">
                    <MessageSquare className="h-3.5 w-3.5 text-indigo-300" strokeWidth={1.5} />
                    Auto-resolution rate
                  </div>
                  <p className="mt-1.5 text-[12px] leading-relaxed text-zinc-400">
                    The share of queries answered from a confident FAQ match without a human. A low
                    rate usually means either your threshold is strict or there are gaps in the
                    knowledge base.
                  </p>
                </div>
                <div>
                  <div className="flex items-center gap-2 text-xs font-medium text-zinc-100">
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-400" strokeWidth={1.5} />
                    Escalations
                  </div>
                  <p className="mt-1.5 text-[12px] leading-relaxed text-zinc-400">
                    Every escalated question is logged and clustered in AI Suggestions. Approving a
                    suggestion embeds a new FAQ and moves similar future questions into the
                    auto-resolved bucket.
                  </p>
                </div>
                {derived.total === 0 && (
                  <p className="rounded-xl border border-white/[0.07] bg-black/25 px-3 py-2.5 font-mono text-[10px] leading-relaxed text-zinc-500">
                    No queries recorded for this workspace yet. Connect a channel or test the agent
                    in AI Console to see activity here.
                  </p>
                )}
              </div>
            </SpotlightCard>
          </div>
        </>
      )}
    </DashboardPage>
  );
}
