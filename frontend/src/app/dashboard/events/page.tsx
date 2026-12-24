"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  Calendar,
  Plus,
  ArrowUpRight,
  Hash,
  Copy,
  Check,
  Layers,
  Sparkles,
  RefreshCw,
} from "lucide-react";
import { useActiveEvent } from "@/components/dashboard/DashboardShell";
import { DashboardPage, PageHeader, LoadingState } from "@/components/dashboard/PageChrome";
import { SpotlightCard, MagneticButton } from "@/components/ui/MotionPrimitives";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { cn } from "@/lib/utils";

const GRADIENTS = [
  "from-indigo-500/25 via-violet-500/10 to-transparent",
  "from-sky-500/25 via-indigo-500/10 to-transparent",
  "from-emerald-500/25 via-teal-500/10 to-transparent",
  "from-amber-500/20 via-rose-500/10 to-transparent",
];

export default function EventsPage() {
  const router = useRouter();
  const { events, eventId, ready, setActiveEventId, refreshEvents } = useActiveEvent();
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshEvents();
    } finally {
      setRefreshing(false);
    }
  };

  const copyCode = async (e: React.MouseEvent, id: string, code: string) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1600);
    } catch {
      /* ignore clipboard failures */
    }
  };

  const openWorkspace = (id: string) => {
    setActiveEventId(id);
    router.push("/dashboard");
  };

  const openFaqBuilder = (id: string) => {
    setActiveEventId(id);
    router.push("/dashboard/knowledge?builder=1");
  };

  const formatDate = (value?: string) => {
    if (!value) return "—";
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString(undefined, { dateStyle: "medium" });
  };

  return (
    <DashboardPage className="max-w-6xl">
      <PageHeader
        eyebrow="Workspaces · events"
        title="Events"
        description="Each event is an isolated AI context — its own FAQs, vector index, channels, inbox and team. Switch between them from the top bar at any time."
        actions={
          <>
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs text-zinc-300 transition-colors hover:border-white/20 hover:text-white disabled:opacity-40"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "animate-spin")} strokeWidth={1.5} />
              Refresh
            </button>
            <Link href="/dashboard/events/create">
              <MagneticButton size="sm" pull={3}>
                <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
                Create event
              </MagneticButton>
            </Link>
          </>
        }
      />

      {!ready ? (
        <LoadingState label="Loading events…" />
      ) : events.length === 0 ? (
        <SpotlightCard className="flex flex-col items-center justify-center px-6 py-16 text-center" interactive={false}>
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-indigo-400/25 bg-indigo-500/10">
            <Calendar className="h-6 w-6 text-indigo-300" strokeWidth={1.5} />
          </span>
          <h3 className="mt-4 text-base font-semibold tracking-[-0.02em] text-white">No events yet</h3>
          <p className="mt-1.5 max-w-sm text-[13px] leading-relaxed text-zinc-400">
            Create your first event to give the AI context to learn from. A starter FAQ set is
            generated automatically after you save.
          </p>
          <Link href="/dashboard/events/create" className="mt-5">
            <MagneticButton size="sm" pull={3}>
              <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
              Create event
            </MagneticButton>
          </Link>
        </SpotlightCard>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {events.map((event: any, i: number) => {
            const id = event._id || event.inviteCode || String(i);
            const isActive = event._id === eventId;
            const gradient = GRADIENTS[i % GRADIENTS.length];
            return (
              <motion.div
                key={id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04, duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              >
                <SpotlightCard
                  className={cn(
                    "group flex h-full flex-col overflow-hidden",
                    isActive && "border-indigo-400/25"
                  )}
                  interactive
                >
                  {/* Header band */}
                  <div className="relative h-24 overflow-hidden border-b border-white/[0.06] bg-black/30">
                    <div className={cn("absolute inset-0 bg-gradient-to-br", gradient)} />
                    <div className="absolute inset-0 bg-dot-grid opacity-50" />
                    <div className="absolute left-4 top-4 flex items-center gap-2">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.1] bg-white/[0.05] backdrop-blur">
                        <Layers className="h-4 w-4 text-indigo-200" strokeWidth={1.5} />
                      </span>
                      {isActive && (
                        <StatusBadge tone="brand" dot>
                          Active
                        </StatusBadge>
                      )}
                    </div>
                    {event.inviteCode && (
                      <button
                        type="button"
                        onClick={(e) => copyCode(e, id, event.inviteCode)}
                        title="Copy invite code"
                        className="absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-black/30 px-2.5 py-1 font-mono text-[10px] text-zinc-200 backdrop-blur transition-colors hover:border-white/25 hover:text-white"
                      >
                        <Hash className="h-3 w-3" strokeWidth={1.5} />
                        {event.inviteCode}
                        {copiedId === id ? (
                          <Check className="h-3 w-3 text-emerald-400" strokeWidth={2} />
                        ) : (
                          <Copy className="h-3 w-3 text-zinc-500" strokeWidth={1.5} />
                        )}
                      </button>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col p-5">
                    <h3 className="text-[15px] font-semibold leading-snug tracking-[-0.02em] text-white">
                      {event.name || "Untitled event"}
                    </h3>
                    {event.description ? (
                      <p className="mt-1.5 line-clamp-2 text-[12px] leading-relaxed text-zinc-400">
                        {event.description}
                      </p>
                    ) : (
                      <p className="mt-1.5 text-[12px] italic text-zinc-600">No description yet</p>
                    )}

                    <div className="mt-4 flex items-center gap-2 font-mono text-[10px] text-zinc-500">
                      <Calendar className="h-3 w-3" strokeWidth={1.5} />
                      Created {formatDate(event.createdAt)}
                    </div>

                    <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-4">
                      <button
                        type="button"
                        onClick={() => openWorkspace(event._id)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-200 transition-colors hover:text-white"
                      >
                        {isActive ? "Open workspace" : "Switch to event"}
                        <ArrowUpRight
                          className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                          strokeWidth={1.5}
                        />
                      </button>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openFaqBuilder(event._id)}
                          title="Draft FAQs from this event's description"
                          className="inline-flex items-center gap-1 rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-[10px] font-medium text-zinc-300 transition-colors hover:border-indigo-400/30 hover:bg-indigo-500/[0.08] hover:text-indigo-200"
                        >
                          <Sparkles className="h-3 w-3" strokeWidth={1.5} />
                          Draft FAQs
                        </button>
                        {isActive && (
                          <span className="font-mono text-[10px] text-indigo-300">current</span>
                        )}
                      </div>
                    </div>
                  </div>
                </SpotlightCard>
              </motion.div>
            );
          })}

          {/* Create-new card */}
          <Link
            href="/dashboard/events/create"
            className="group flex min-h-[280px] flex-col items-center justify-center rounded-2xl border border-dashed border-white/[0.1] bg-white/[0.01] p-6 text-center transition-colors hover:border-indigo-400/30 hover:bg-indigo-500/[0.04]"
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.03] transition-transform group-hover:scale-105 group-hover:border-indigo-400/30">
              <Plus className="h-5 w-5 text-zinc-400 transition-colors group-hover:text-indigo-300" strokeWidth={1.5} />
            </span>
            <h3 className="mt-4 text-sm font-semibold tracking-[-0.02em] text-white">
              Create new event
            </h3>
            <p className="mt-1.5 max-w-[210px] text-[12px] leading-relaxed text-zinc-500">
              Set up a new event context and let the AI draft starter FAQs.
            </p>
            <span className="mt-4 inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-indigo-300/80">
              <Sparkles className="h-3 w-3" strokeWidth={1.5} />
              AI auto-seeded
            </span>
          </Link>
        </div>
      )}
    </DashboardPage>
  );
}
