"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  MessageSquare,
  CheckCircle2,
  Inbox,
  Gauge,
  ArrowUpRight,
  Sparkles,
  Database,
  Zap,
  Settings as SettingsIcon,
  ArrowRight,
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
import {
  PlatformBarChart,
  ResolutionDonut,
  MiniSparkline,
} from "@/components/dashboard/Charts";
import {
  SpotlightCard,
  CountUp,
  relativeTime,
} from "@/components/ui/MotionPrimitives";
import {
  StatusBadge,
  CHANNEL_META,
  normalizeChannel,
} from "@/components/ui/StatusBadge";
import {
  getChannelKey,
  getConfidence,
  getConversationStatus,
  getStatusLabel,
  getUserLabel,
} from "@/components/dashboard/utils";
import { cn } from "@/lib/utils";

type Analytics = {
  totalQueries?: number;
  matched?: number;
  unmatched?: number;
  perPlatform?: Record<string, number>;
  avgConfidence?: number;
  averageConfidence?: number;
  avgConfidenceScore?: number;
  daily?: { date?: string; count?: number; queries?: number }[];
  trend?: number[];
  [key: string]: any;
};

export default function DashboardOverviewPage() {
  const { eventId, ready, events, user } = useActiveEvent();
  const router = useRouter();

  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [conversations, setConversations] = useState<any[]>([]);
  const [threshold, setThreshold] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!eventId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const [analyticsRes, convRes, settingsRes] = await Promise.allSettled([
      api.getAnalytics(eventId),
      api.getConversations(eventId, undefined, 1, 50),
      api.getSettings(),
    ]);

    if (analyticsRes.status === "fulfilled") {
      setAnalytics(analyticsRes.value || {});
    } else {
      setAnalytics(null);
    }

    if (convRes.status === "fulfilled") {
      const list = Array.isArray((convRes.value as any)?.data)
        ? (convRes.value as any).data
        : Array.isArray(convRes.value)
          ? (convRes.value as any)
          : [];
      setConversations(list);
    } else {
      setConversations([]);
    }

    if (settingsRes.status === "fulfilled" && settingsRes.value?.similarityThreshold !== undefined) {
      setThreshold(Number(settingsRes.value.similarityThreshold));
    }

    if (analyticsRes.status === "rejected" && convRes.status === "rejected") {
      setError(
        (analyticsRes.reason as any)?.message || "Could not load workspace metrics."
      );
    }
    setLoading(false);
  }, [eventId]);

  useEffect(() => {
    if (!ready) return;
    load();
  }, [ready, load]);

  if (!ready) {
    return (
      <DashboardPage>
        <LoadingState label="Preparing workspace…" />
      </DashboardPage>
    );
  }

  if (!eventId) {
    return (
      <DashboardPage>
        <PageHeader
          eyebrow="Overview"
          title="Command center"
          description="Select or create an event workspace to see live support metrics."
        />
        <NoEventState />
      </DashboardPage>
    );
  }

  if (loading && !analytics) {
    return (
      <DashboardPage>
        <PageHeader eyebrow="Overview" title="Command center" />
        <LoadingState label="Loading workspace metrics…" />
      </DashboardPage>
    );
  }

  if (error && !analytics) {
    return (
      <DashboardPage>
        <PageHeader eyebrow="Overview" title="Command center" />
        <ErrorState message={error} onRetry={load} />
      </DashboardPage>
    );
  }

  const total = Number(analytics?.totalQueries ?? (Number(analytics?.matched || 0) + Number(analytics?.unmatched || 0))) || 0;
  const matched = Number(analytics?.matched ?? 0);
  const unmatched = Number(analytics?.unmatched ?? 0);
  const resolvedRate = total > 0 ? (matched / total) * 100 : 0;
  const pendingConvs = conversations.filter((c) => getConversationStatus(c) === "pending");
  const unanswered = conversations.length > 0 ? pendingConvs.length : unmatched;
  const rawConfidence =
    analytics?.avgConfidence ?? analytics?.averageConfidence ?? analytics?.avgConfidenceScore;
  const confidencePct =
    typeof rawConfidence === "number" && Number.isFinite(rawConfidence)
      ? rawConfidence <= 1
        ? rawConfidence * 100
        : rawConfidence
      : null;

  const sparkValues: number[] = Array.isArray(analytics?.trend)
    ? (analytics!.trend as number[])
    : Array.isArray(analytics?.daily)
      ? analytics!.daily.map((d) => Number(d.count ?? d.queries ?? 0))
      : [];

  const kpis = [
    {
      label: "Total Queries",
      value: total,
      display: <CountUp value={total} className="text-[2.1rem] font-semibold leading-none tracking-[-0.035em] text-white" />,
      icon: MessageSquare,
      iconColor: "text-indigo-300",
      sub: "Across every connected channel",
      badge: <StatusBadge tone="brand" mono>live</StatusBadge>,
      footer: (
        <div className="flex items-end justify-between gap-3">
          <span className="font-mono text-[10px] text-zinc-600">
            {analytics?.matched != null || analytics?.unmatched != null
              ? `${matched.toLocaleString()} matched · ${unmatched.toLocaleString()} escalated`
              : "Awaiting first conversation"}
          </span>
          <MiniSparkline values={sparkValues} color="#818CF8" />
        </div>
      ),
    },
    {
      label: "Auto-Resolution Rate",
      value: resolvedRate,
      display: (
        <div className="flex items-baseline gap-1">
          {total > 0 ? (
            <CountUp
              value={resolvedRate}
              decimals={1}
              suffix="%"
              className="text-[2.1rem] font-semibold leading-none tracking-[-0.035em] text-white"
            />
          ) : (
            <span className="text-[2.1rem] font-semibold leading-none tracking-[-0.035em] text-white">—</span>
          )}
        </div>
      ),
      icon: CheckCircle2,
      iconColor: "text-emerald-400",
      sub: "Answered without human intervention",
      badge: (
        <StatusBadge tone="success" mono>
          ≥ {threshold != null ? threshold.toFixed(2) : "0.85"}
        </StatusBadge>
      ),
      footer: (
        <div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${Math.min(100, resolvedRate)}%` }}
              transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
              className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-emerald-400"
            />
          </div>
          <div className="mt-2 flex justify-between font-mono text-[10px] text-zinc-600">
            <span>{matched.toLocaleString()} auto-resolved</span>
            <span>{unmatched.toLocaleString()} escalated</span>
          </div>
        </div>
      ),
    },
    {
      label: "Unanswered Queue",
      value: unanswered,
      display: <CountUp value={unanswered} className="text-[2.1rem] font-semibold leading-none tracking-[-0.035em] text-white" />,
      icon: Inbox,
      iconColor: "text-amber-400",
      sub: "Waiting for a human reply",
      badge: (
        <StatusBadge tone={unanswered > 0 ? "warning" : "neutral"} dot pulse={unanswered > 0}>
          {unanswered > 0 ? "needs review" : "all clear"}
        </StatusBadge>
      ),
      footer: (
        <Link
          href="/dashboard/inbox"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-300 transition-colors hover:text-indigo-200"
        >
          Open Live Inbox
          <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} />
        </Link>
      ),
    },
    {
      label: "Avg Semantic Confidence",
      value: confidencePct ?? 0,
      display: confidencePct != null ? (
        <CountUp
          value={confidencePct}
          decimals={1}
          suffix="%"
          className="text-[2.1rem] font-semibold leading-none tracking-[-0.035em] text-white"
        />
      ) : (
        <span className="text-[2.1rem] font-semibold leading-none tracking-[-0.035em] text-white">—</span>
      ),
      icon: Gauge,
      iconColor: "text-violet-300",
      sub: "Mean similarity of top matches",
      badge:
        confidencePct != null ? (
          <StatusBadge
            tone={threshold != null && confidencePct >= threshold * 100 ? "success" : "warning"}
            dot
          >
            {threshold != null && confidencePct >= threshold * 100 ? "healthy" : "below target"}
          </StatusBadge>
        ) : (
          <StatusBadge tone="neutral">not reported</StatusBadge>
        ),
      footer: (
        <span className="font-mono text-[10px] text-zinc-600">
          {threshold != null ? `Auto-answer cutoff at ${threshold.toFixed(2)}` : "Uses workspace default cutoff"}
        </span>
      ),
    },
  ];

  const recent = conversations.slice(0, 6);
  const activeEventName =
    events.find((e) => e._id === eventId)?.name ||
    events.find((e) => e._id === eventId)?.title ||
    "Active workspace";

  return (
    <DashboardPage>
      <PageHeader
        eyebrow={`Overview · ${activeEventName}`}
        title={user?.username ? `Welcome back, ${user.username}` : "Command center"}
        description="A live pulse of your support agent across every connected channel."
        actions={
          <>
            <Link
              href="/dashboard/ai-console"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.09] bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-zinc-200 transition-colors hover:border-white/20 hover:bg-white/[0.07]"
            >
              <Sparkles className="h-3.5 w-3.5 text-indigo-300" strokeWidth={1.5} />
              Test AI Console
            </Link>
            <Link
              href="/dashboard/inbox"
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-b from-indigo-500 to-indigo-600 px-3.5 py-2 text-xs font-medium text-white shadow-[inset_0_1px_0_0_rgba(255,255,255,0.18),0_8px_24px_-8px_rgba(99,102,241,0.7)] transition-all hover:from-indigo-400 hover:to-indigo-500"
            >
              Open Live Inbox
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
            </Link>
          </>
        }
      />

      {/* KPI grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <SpotlightCard key={kpi.label} className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                    {kpi.label}
                  </div>
                  <div className="mt-2.5">{kpi.display}</div>
                </div>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.03]">
                  <Icon className={cn("h-4 w-4", kpi.iconColor)} strokeWidth={1.5} />
                </span>
              </div>
              <div className="mt-3 flex items-center gap-2">
                {kpi.badge}
                <span className="truncate text-[11px] text-zinc-500">{kpi.sub}</span>
              </div>
              <div className="mt-4 border-t border-white/[0.06] pt-3.5">{kpi.footer}</div>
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
                {total.toLocaleString()} queries
              </span>
            }
          >
            Platform distribution
          </SectionLabel>
          <PlatformBarChart perPlatform={analytics?.perPlatform} />
        </SpotlightCard>

        <SpotlightCard className="p-5 sm:p-6" interactive={false}>
          <SectionLabel>Resolution breakdown</SectionLabel>
          <ResolutionDonut matched={matched} unmatched={unmatched} />
        </SpotlightCard>
      </div>

      {/* Recent conversations + quick actions */}
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[1.6fr_1fr]">
        <SpotlightCard className="overflow-hidden" interactive={false}>
          <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
            <div>
              <div className="text-sm font-semibold tracking-[-0.02em] text-white">Recent conversations</div>
              <div className="mt-0.5 text-[11px] text-zinc-500">Latest threads across every channel</div>
            </div>
            <Link
              href="/dashboard/inbox"
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-300 transition-colors hover:text-indigo-200"
            >
              View all
              <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} />
            </Link>
          </div>

          {recent.length === 0 ? (
            <div className="px-5 py-12 text-center">
              <Inbox className="mx-auto h-6 w-6 text-zinc-600" strokeWidth={1.5} />
              <p className="mt-2 text-xs text-zinc-500">
                No conversations yet. Messages from connected channels will show up here in real time.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.05]">
              {recent.map((conv) => {
                const channelKey = getChannelKey(conv);
                const chMeta = CHANNEL_META[normalizeChannel(channelKey)];
                const status = getConversationStatus(conv);
                const confidence = getConfidence(conv);
                const when = conv.lastMessageAt || conv.updatedAt || conv.createdAt;
                return (
                  <button
                    key={conv._id}
                    type="button"
                    data-cursor="inspect"
                    onClick={() => {
                      try {
                        window.sessionStorage.setItem("agent_faq_focus_conversation", String(conv._id));
                      } catch {
                        /* ignore */
                      }
                      router.push("/dashboard/inbox");
                    }}
                    className="flex w-full items-center gap-3 px-5 py-3 text-left transition-colors hover:bg-white/[0.025]"
                  >
                    <span
                      className={cn(
                        "flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold",
                        chMeta.bg,
                        chMeta.border,
                        chMeta.color
                      )}
                    >
                      {getUserLabel(conv).charAt(0).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-xs font-medium text-zinc-100">
                          {getUserLabel(conv)}
                        </span>
                        <span className={cn("shrink-0 font-mono text-[10px]", chMeta.color)}>
                          {chMeta.label}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-zinc-500">
                        {conv.lastMessage?.text || conv.subject || conv.text || "Conversation"}
                      </div>
                    </div>
                    {confidence != null && (
                      <span className="hidden shrink-0 rounded-full border border-white/[0.07] bg-white/[0.03] px-2 py-0.5 font-mono text-[10px] text-zinc-400 sm:inline-block tnum">
                        {confidence.toFixed(2)}
                      </span>
                    )}
                    <StatusBadge
                      tone={status === "answered" ? "success" : status === "flagged" ? "danger" : "warning"}
                      dot
                      className="hidden shrink-0 md:inline-flex"
                    >
                      {getStatusLabel(status)}
                    </StatusBadge>
                    <span className="hidden w-14 shrink-0 text-right font-mono text-[10px] text-zinc-600 lg:block">
                      {relativeTime(when)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </SpotlightCard>

        <div className="space-y-4">
          <SpotlightCard className="p-5 sm:p-6" interactive={false}>
            <SectionLabel>Quick actions</SectionLabel>
            <div className="space-y-1.5">
              {[
                { href: "/dashboard/inbox", icon: Inbox, title: "Open Live Inbox", desc: "Reply to escalated conversations", accent: "text-emerald-400" },
                { href: "/dashboard/ai-console", icon: Sparkles, title: "AI Console", desc: "Run a question through the RAG pipeline", accent: "text-indigo-300" },
                { href: "/dashboard/knowledge", icon: Database, title: "Knowledge Base", desc: "Add or refine FAQs", accent: "text-sky-300" },
                { href: "/dashboard/suggestions", icon: Zap, title: "AI Suggestions", desc: "Approve clustered unknowns", accent: "text-amber-300" },
                { href: "/dashboard/settings", icon: SettingsIcon, title: "Settings", desc: "Tune threshold & sessions", accent: "text-violet-300" },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="group flex items-center gap-3 rounded-xl border border-transparent px-2.5 py-2 transition-colors hover:border-white/[0.07] hover:bg-white/[0.03]"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.07] bg-white/[0.025]">
                      <Icon className={cn("h-4 w-4", item.accent)} strokeWidth={1.5} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-medium text-zinc-100">{item.title}</span>
                      <span className="block truncate text-[11px] text-zinc-500">{item.desc}</span>
                    </span>
                    <ArrowUpRight
                      className="h-3.5 w-3.5 shrink-0 text-zinc-600 transition-colors group-hover:text-zinc-300"
                      strokeWidth={1.5}
                    />
                  </Link>
                );
              })}
            </div>
          </SpotlightCard>

          <SpotlightCard className="p-5" interactive={false}>
            <div className="flex items-center justify-between">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                  Auto-answer threshold
                </div>
                <div className="mt-1.5 flex items-baseline gap-2">
                  <span className="font-mono text-2xl font-semibold tracking-tight text-white tnum">
                    {threshold != null ? threshold.toFixed(2) : "—"}
                  </span>
                  <span className="text-[11px] text-zinc-500">similarity cutoff</span>
                </div>
              </div>
              <Link
                href="/dashboard/settings"
                className="rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-[11px] font-medium text-zinc-300 transition-colors hover:border-white/20 hover:text-white"
              >
                Tune
              </Link>
            </div>
            <div className="relative mt-4 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
              <div
                className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-indigo-500 to-indigo-400"
                style={{ width: `${(threshold ?? 0.85) * 100}%` }}
              />
              <span
                className="absolute top-1/2 h-3 w-0.5 -translate-y-1/2 rounded-full bg-white"
                style={{ left: `${(threshold ?? 0.85) * 100}%` }}
              />
            </div>
            <div className="mt-2 flex justify-between font-mono text-[10px] text-zinc-600">
              <span>0.1 permissive</span>
              <span>1.0 strict</span>
            </div>
          </SpotlightCard>
        </div>
      </div>
    </DashboardPage>
  );
}
