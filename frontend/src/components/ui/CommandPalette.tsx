"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Search,
  LayoutDashboard,
  Inbox,
  Sparkles,
  Database,
  Shield,
  Plug,
  BarChart3,
  Users,
  Settings,
  Plus,
  PanelLeft,
  CalendarDays,
  CornerDownLeft,
  Command,
  Zap,
  Check,
} from "lucide-react";
import { cn } from "@/lib/utils";

export type PaletteEvent = { _id: string; name?: string; title?: string };

type CommandItem = {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  keywords?: string;
  run: () => void;
  active?: boolean;
};

export function CommandPalette({
  open,
  onOpenChange,
  events,
  activeEventId,
  onSelectEvent,
  onToggleSidebar,
  onCreateEvent,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  events: PaletteEvent[];
  activeEventId?: string | null;
  onSelectEvent: (id: string) => void;
  onToggleSidebar: () => void;
  onCreateEvent?: () => void;
}) {
  const router = useRouter();
  const shouldReduceMotion = useReducedMotion();
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Global ⌘K / Ctrl+K toggle
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setIndex(0);
      // Focus after paint so the entrance animation isn't janky
      const t = window.setTimeout(() => inputRef.current?.focus(), 30);
      return () => window.clearTimeout(t);
    }
  }, [open]);

  const go = (path: string) => {
    onOpenChange(false);
    router.push(path);
  };

  const items = useMemo<CommandItem[]>(() => {
    const navigate: CommandItem[] = [
      { id: "nav-overview", group: "Navigate", label: "Overview", hint: "Dashboard home", icon: LayoutDashboard, run: () => go("/dashboard") },
      { id: "nav-inbox", group: "Navigate", label: "Live Inbox", hint: "Real-time conversations", icon: Inbox, keywords: "messages conversations sse", run: () => go("/dashboard/inbox") },
      { id: "nav-console", group: "Navigate", label: "AI Console", hint: "Test the RAG pipeline", icon: Sparkles, keywords: "agent chat rag test", run: () => go("/dashboard/ai-console") },
      { id: "nav-knowledge", group: "Navigate", label: "Knowledge Base", hint: "FAQs & semantic match tester", icon: Database, keywords: "faq faqs docs", run: () => go("/dashboard/knowledge") },
      { id: "nav-suggestions", group: "Navigate", label: "AI Suggestions", hint: "Unknown questions to review", icon: Zap, keywords: "learning cluster approval", run: () => go("/dashboard/suggestions") },
      { id: "nav-moderation", group: "Navigate", label: "Moderation", hint: "Spam, toxicity & injection flags", icon: Shield, keywords: "safety toxic filter", run: () => go("/dashboard/moderation") },
      { id: "nav-integrations", group: "Navigate", label: "Integrations", hint: "Discord & Telegram (Slack, web soon)", icon: Plug, keywords: "channels connect discord slack telegram widget", run: () => go("/dashboard/integrations") },
      { id: "nav-analytics", group: "Navigate", label: "Analytics", hint: "Resolution & platform breakdown", icon: BarChart3, keywords: "charts stats metrics", run: () => go("/dashboard/analytics") },
      { id: "nav-team", group: "Navigate", label: "Team", hint: "Members & roles", icon: Users, keywords: "members invite roles rbac", run: () => go("/dashboard/team") },
      { id: "nav-settings", group: "Navigate", label: "Settings", hint: "Threshold, security, API keys", icon: Settings, keywords: "threshold similarity gemini api key password", run: () => go("/dashboard/settings") },
      { id: "nav-events", group: "Navigate", label: "Events", hint: "All workspaces & events", icon: CalendarDays, keywords: "workspace switch", run: () => go("/dashboard/events") },
    ];

    const actions: CommandItem[] = [
      {
        id: "act-new-faq",
        group: "Actions",
        label: "Create a new FAQ",
        hint: "Opens the knowledge composer",
        icon: Plus,
        keywords: "add knowledge",
        run: () => {
          onOpenChange(false);
          router.push("/dashboard/knowledge?new=1");
        },
      },
      {
        id: "act-unanswered",
        group: "Actions",
        label: "Jump to unanswered conversations",
        hint: "Live Inbox · Needs human filter",
        icon: Inbox,
        keywords: "pending escalate human review",
        run: () => {
          onOpenChange(false);
          if (typeof window !== "undefined") {
            window.sessionStorage.setItem("agent_faq_inbox_filter", "Needs Human");
          }
          router.push("/dashboard/inbox");
        },
      },
      {
        id: "act-new-event",
        group: "Actions",
        label: "Create a new event",
        hint: "New workspace",
        icon: CalendarDays,
        keywords: "workspace org",
        run: () => {
          onOpenChange(false);
          (onCreateEvent ?? (() => router.push("/dashboard/events/create")))();
        },
      },
      {
        id: "act-toggle-sidebar",
        group: "Actions",
        label: "Toggle sidebar",
        hint: "Collapse / expand the rail",
        icon: PanelLeft,
        keywords: "rail nav layout",
        run: () => {
          onOpenChange(false);
          onToggleSidebar();
        },
      },
    ];

    const eventItems: CommandItem[] = events.map((ev) => ({
      id: `event-${ev._id}`,
      group: "Switch event",
      label: ev.name || ev.title || "Untitled event",
      hint: ev._id === activeEventId ? "Active workspace" : "Switch to this workspace",
      icon: ev._id === activeEventId ? Check : CalendarDays,
      keywords: "event workspace switch",
      active: ev._id === activeEventId,
      run: () => {
        onOpenChange(false);
        onSelectEvent(ev._id);
      },
    }));

    return [...navigate, ...actions, ...eventItems];
  }, [events, activeEventId, onOpenChange, onSelectEvent, onToggleSidebar, onCreateEvent, router]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => {
      const hay = `${item.label} ${item.hint ?? ""} ${item.keywords ?? ""} ${item.group}`.toLowerCase();
      return q.split(/\s+/).every((token) => hay.includes(token));
    });
  }, [items, query]);

  useEffect(() => {
    setIndex((i) => Math.min(i, Math.max(0, filtered.length - 1)));
  }, [filtered.length]);

  // Reset highlight when the query changes
  useEffect(() => {
    setIndex(0);
  }, [query]);

  // Keep the highlighted row in view
  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-idx="${index}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [index]);

  const runItem = (item?: CommandItem) => {
    if (!item) return;
    item.run();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setIndex((i) => (filtered.length === 0 ? 0 : (i + 1) % filtered.length));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setIndex((i) => (filtered.length === 0 ? 0 : (i - 1 + filtered.length) % filtered.length));
    } else if (e.key === "Enter") {
      e.preventDefault();
      runItem(filtered[index]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      onOpenChange(false);
    }
  };

  // Group items while preserving global index for keyboard navigation
  const grouped: { group: string; rows: { item: CommandItem; idx: number }[] }[] = [];
  filtered.forEach((item, idx) => {
    const last = grouped[grouped.length - 1];
    if (last && last.group === item.group) last.rows.push({ item, idx });
    else grouped.push({ group: item.group, rows: [{ item, idx }] });
  });

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[100] flex items-start justify-center px-4 pt-[12vh] sm:pt-[16vh]">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="absolute inset-0 bg-black/70 backdrop-blur-[6px]"
            onClick={() => onOpenChange(false)}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Command palette"
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -14, scale: 0.97 }}
            animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -10, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 460, damping: 34 }}
            className="surface-elevated relative z-10 w-full max-w-xl overflow-hidden rounded-2xl"
            onKeyDown={handleKeyDown}
          >
            {/* Search row */}
            <div className="flex items-center gap-3 border-b border-white/[0.07] px-4 py-3.5">
              <Search className="h-4 w-4 shrink-0 text-zinc-500" strokeWidth={1.5} />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Jump to a page, switch event, or run an action…"
                data-cursor="text"
                className="flex-1 bg-transparent text-sm text-white placeholder:text-zinc-600 focus:outline-none"
                autoComplete="off"
                spellCheck={false}
              />
              <kbd className="hidden items-center gap-1 rounded-md border border-white/[0.08] bg-white/[0.03] px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 sm:inline-flex">
                ESC
              </kbd>
            </div>

            {/* Results */}
            <div ref={listRef} className="max-h-[min(420px,52vh)] overflow-y-auto px-2 py-2">
              {filtered.length === 0 ? (
                <div className="px-4 py-10 text-center">
                  <p className="text-sm text-zinc-400">No results for &ldquo;{query}&rdquo;</p>
                  <p className="mt-1 text-xs text-zinc-600">Try searching for inbox, knowledge, settings or an event name.</p>
                </div>
              ) : (
                grouped.map(({ group, rows }) => (
                  <div key={group} className="mb-1.5 last:mb-0">
                    <div className="px-2.5 pb-1 pt-2 text-[10px] font-mono font-medium uppercase tracking-[0.16em] text-zinc-600">
                      {group}
                    </div>
                    {rows.map(({ item, idx }) => {
                      const Icon = item.icon;
                      const active = idx === index;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          data-idx={idx}
                          onMouseMove={() => setIndex(idx)}
                          onClick={() => runItem(item)}
                          className={cn(
                            "flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors",
                            active ? "bg-white/[0.065] text-white" : "text-zinc-300 hover:bg-white/[0.03]"
                          )}
                        >
                          <span
                            className={cn(
                              "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border",
                              active
                                ? "border-indigo-400/30 bg-indigo-500/15 text-indigo-300"
                                : "border-white/[0.07] bg-white/[0.025] text-zinc-400"
                            )}
                          >
                            <Icon className="h-4 w-4" strokeWidth={1.5} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13px] font-medium">{item.label}</span>
                            {item.hint && <span className="block truncate text-[11px] text-zinc-500">{item.hint}</span>}
                          </span>
                          {active && (
                            <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-zinc-500" strokeWidth={1.5} />
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))
              )}
            </div>

            {/* Footer hints */}
            <div className="flex items-center justify-between border-t border-white/[0.07] bg-black/30 px-4 py-2.5 text-[10px] text-zinc-600">
              <div className="flex items-center gap-3">
                <span className="flex items-center gap-1">
                  <kbd className="rounded border border-white/[0.08] bg-white/[0.03] px-1 py-0.5 font-mono">↑</kbd>
                  <kbd className="rounded border border-white/[0.08] bg-white/[0.03] px-1 py-0.5 font-mono">↓</kbd>
                  navigate
                </span>
                <span className="flex items-center gap-1">
                  <kbd className="rounded border border-white/[0.08] bg-white/[0.03] px-1 py-0.5 font-mono">↵</kbd>
                  select
                </span>
              </div>
              <span className="flex items-center gap-1 font-mono">
                <Command className="h-3 w-3" strokeWidth={1.5} />K
              </span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export default CommandPalette;
