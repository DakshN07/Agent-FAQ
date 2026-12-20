"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  LayoutDashboard,
  Inbox,
  Sparkles,
  Database,
  Zap,
  Shield,
  Plug,
  BarChart3,
  Users,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  ChevronDown,
  Check,
  Copy,
  Plus,
  LogOut,
  CalendarDays,
  Menu,
  X,
  Command,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  api,
  getStoredActiveEventId,
  setStoredActiveEventId,
  getStoredUser,
} from "@/lib/api";
import AppErrorBoundary from "@/components/AppErrorBoundary";
import { CommandPalette, type PaletteEvent } from "@/components/ui/CommandPalette";

/* ==========================================================================
   Active event context — lets any dashboard page react to workspace switches
   ========================================================================== */

type StoredUser = {
  id?: string;
  username?: string;
  email?: string;
  org?: string;
  role?: string;
  plan?: string;
};

type ActiveEventContextValue = {
  eventId: string;
  events: PaletteEvent[];
  ready: boolean;
  user: StoredUser | null;
  setActiveEventId: (id: string) => void;
  refreshEvents: () => Promise<void>;
};

const ActiveEventContext = createContext<ActiveEventContextValue>({
  eventId: "",
  events: [],
  ready: false,
  user: null,
  setActiveEventId: () => {},
  refreshEvents: async () => {},
});

export function useActiveEvent() {
  return useContext(ActiveEventContext);
}

/* ==========================================================================
   Navigation model
   ========================================================================== */

type NavItem = {
  name: string;
  href: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  exact?: boolean;
  live?: boolean;
};

const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Core",
    items: [
      { name: "Overview", href: "/dashboard", icon: LayoutDashboard, exact: true },
      { name: "Live Inbox", href: "/dashboard/inbox", icon: Inbox, live: true },
      { name: "AI Console", href: "/dashboard/ai-console", icon: Sparkles },
    ],
  },
  {
    label: "Knowledge",
    items: [
      { name: "Knowledge Base", href: "/dashboard/knowledge", icon: Database },
      { name: "AI Suggestions", href: "/dashboard/suggestions", icon: Zap },
      { name: "Moderation", href: "/dashboard/moderation", icon: Shield },
    ],
  },
  {
    label: "System",
    items: [
      { name: "Integrations", href: "/dashboard/integrations", icon: Plug },
      { name: "Analytics", href: "/dashboard/analytics", icon: BarChart3 },
      { name: "Team", href: "/dashboard/team", icon: Users },
      { name: "Settings", href: "/dashboard/settings", icon: Settings },
    ],
  },
];

function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden>
      <defs>
        <linearGradient id="dash-logo-grad" x1="4" y1="3" x2="28" y2="29" gradientUnits="userSpaceOnUse">
          <stop stopColor="#A5B4FC" />
          <stop offset="0.55" stopColor="#6366F1" />
          <stop offset="1" stopColor="#8B5CF6" />
        </linearGradient>
      </defs>
      <rect x="1.5" y="1.5" width="29" height="29" rx="8.5" stroke="rgba(255,255,255,0.14)" fill="#0B0C10" />
      <path d="M9 21.5V13.2L16 9l7 4.2v8.3" stroke="url(#dash-logo-grad)" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M12.5 21.5v-5l3.5-2.1 3.5 2.1v5" stroke="rgba(199,210,254,0.65)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="16" cy="18.6" r="1.35" fill="#C7D2FE" />
    </svg>
  );
}

export default function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const shouldReduceMotion = useReducedMotion();

  const [events, setEvents] = useState<PaletteEvent[]>([]);
  const [eventId, setEventId] = useState<string>("");
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<StoredUser | null>(null);
  const [needsHumanCount, setNeedsHumanCount] = useState(0);

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [eventMenuOpen, setEventMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const eventMenuRef = useRef<HTMLDivElement>(null);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  /* ----------------------------- bootstrap ----------------------------- */
  useEffect(() => {
    setUser(getStoredUser());
    const stored = getStoredActiveEventId() || "";
    if (stored) setEventId(stored);
    try {
      setCollapsed(localStorage.getItem("agent_faq_sidebar_collapsed") === "1");
    } catch {
      /* ignore */
    }
  }, []);

  const refreshEvents = useCallback(async () => {
    try {
      const data = await api.getEvents();
      const list: PaletteEvent[] = Array.isArray(data) ? data : [];
      setEvents(list);
      const stored = getStoredActiveEventId() || "";
      // Only keep a stored selection if it still exists for this account.
      // A stale id (deleted event, or another account on the same browser)
      // otherwise leaves every page stuck on "No event selected".
      if (stored && list.some((ev) => ev._id === stored)) {
        setEventId(stored);
      } else if (list.length > 0) {
        setStoredActiveEventId(list[0]._id);
        setEventId(list[0]._id);
      } else {
        setEventId("");
      }
    } catch {
      // Leave any cached selection in place; individual pages surface errors.
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    refreshEvents();
  }, [refreshEvents]);

  // Re-sync after navigating (e.g. creating a new event sets the active id)
  useEffect(() => {
    const stored = getStoredActiveEventId() || "";
    if (
      stored &&
      stored !== eventId &&
      (events.length === 0 || events.some((ev) => ev._id === stored))
    ) {
      setEventId(stored);
    }
    setMobileOpen(false);
    setEventMenuOpen(false);
    setProfileMenuOpen(false);
  }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  // Newly created events should appear in the switcher when we land on /dashboard
  useEffect(() => {
    if (pathname === "/dashboard") refreshEvents();
  }, [pathname, refreshEvents]);

  const setActiveEventId = useCallback((id: string) => {
    setStoredActiveEventId(id);
    setEventId(id);
    setEventMenuOpen(false);
    try {
      window.dispatchEvent(new CustomEvent("agentfaq:event-changed", { detail: id }));
    } catch {
      /* ignore */
    }
  }, []);

  /* ------------------------- inbox unread badge ------------------------- */
  useEffect(() => {
    if (!eventId) {
      setNeedsHumanCount(0);
      return;
    }
    let cancelled = false;
    const load = async () => {
      try {
        const res = await api.getConversations(eventId);
        if (cancelled) return;
        const list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
        const pending = list.filter((c: any) => {
          const status = String(c?.status || "").toLowerCase();
          if (c?.needsHuman === true) return true;
          return status === "pending" || status === "escalated" || status === "needs_human" || status === "open";
        }).length;
        setNeedsHumanCount(pending);
      } catch {
        /* silent — badge is best-effort */
      }
    };
    load();
    const interval = window.setInterval(load, 30000);
    const onUpdate = () => load();
    window.addEventListener("agentfaq:inbox-updated", onUpdate);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
      window.removeEventListener("agentfaq:inbox-updated", onUpdate);
    };
  }, [eventId, pathname]);

  /* --------------------------- outside clicks --------------------------- */
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (eventMenuRef.current && !eventMenuRef.current.contains(e.target as Node)) {
        setEventMenuOpen(false);
      }
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setEventMenuOpen(false);
        setProfileMenuOpen(false);
        setMobileOpen(false);
      }
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onEsc);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onEsc);
    };
  }, []);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("agent_faq_sidebar_collapsed", next ? "1" : "0");
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const activeEvent = useMemo(
    () => events.find((ev) => ev._id === eventId),
    [events, eventId]
  );
  const activeEventName = activeEvent?.name || activeEvent?.title || "Select event";
  const inviteCode =
    (activeEvent as any)?.inviteCode ||
    (activeEvent as any)?.invite_code ||
    (activeEvent as any)?.joinCode ||
    (activeEvent as any)?.code ||
    "";

  const copyInviteCode = async () => {
    if (!inviteCode) return;
    try {
      await navigator.clipboard.writeText(String(inviteCode));
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1600);
    } catch {
      /* clipboard unavailable */
    }
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } finally {
      if (typeof window !== "undefined") window.location.href = "/login";
    }
  };

  const displayName = user?.username || user?.org || "Account";
  const displayEmail = user?.email || "";
  const initial = (user?.username || user?.org || user?.email || "U").charAt(0).toUpperCase();

  const isActive = (item: NavItem) =>
    item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(item.href + "/");

  const contextValue = useMemo<ActiveEventContextValue>(
    () => ({ eventId, events, ready, user, setActiveEventId, refreshEvents }),
    [eventId, events, ready, user, setActiveEventId, refreshEvents]
  );

  const effectiveCollapsed = collapsed && !mobileOpen;

  return (
    <ActiveEventContext.Provider value={contextValue}>
      <div className="flex h-screen w-full overflow-hidden bg-[#050507] text-zinc-100">
        {/* Mobile overlay */}
        <AnimatePresence>
          {mobileOpen && (
            <motion.div
              key="mobile-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm lg:hidden"
            />
          )}
        </AnimatePresence>

        {/* ================================ SIDEBAR ================================ */}
        <motion.aside
          initial={false}
          animate={{ width: effectiveCollapsed ? 68 : 240 }}
          transition={
            shouldReduceMotion
              ? { duration: 0 }
              : { type: "spring", stiffness: 420, damping: 38, mass: 0.9 }
          }
          className={cn(
            "fixed inset-y-0 left-0 z-50 flex h-full shrink-0 flex-col overflow-hidden border-r border-white/[0.06] bg-[#08090c] lg:relative lg:z-30 lg:translate-x-0",
            mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
          )}
        >
          <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-indigo-500/[0.06] to-transparent" />

          {/* Logo + collapse */}
          <div
            className={cn(
              "relative flex h-14 shrink-0 items-center border-b border-white/[0.06]",
              effectiveCollapsed ? "justify-center px-2" : "justify-between px-4"
            )}
          >
            <Link href="/dashboard" className="flex items-center gap-2.5" aria-label="Agent-FAQ dashboard">
              <LogoMark className="h-8 w-8 shrink-0" />
              <AnimatePresence initial={false}>
                {!effectiveCollapsed && (
                  <motion.span
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -6 }}
                    transition={{ duration: 0.15 }}
                    className="whitespace-nowrap text-[15px] font-semibold tracking-[-0.02em] text-white"
                  >
                    Agent-FAQ
                  </motion.span>
                )}
              </AnimatePresence>
            </Link>

            {!effectiveCollapsed && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={toggleCollapsed}
                  aria-label="Collapse sidebar"
                  className="hidden rounded-lg border border-transparent p-1.5 text-zinc-500 transition-colors hover:border-white/[0.08] hover:bg-white/[0.04] hover:text-white lg:inline-flex"
                >
                  <PanelLeftClose className="h-4 w-4" strokeWidth={1.5} />
                </button>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close menu"
                  className="rounded-lg p-1.5 text-zinc-500 hover:text-white lg:hidden"
                >
                  <X className="h-4 w-4" strokeWidth={1.5} />
                </button>
              </div>
            )}
          </div>

          {effectiveCollapsed && (
            <div className="flex justify-center border-b border-white/[0.06] py-2.5">
              <button
                type="button"
                onClick={toggleCollapsed}
                aria-label="Expand sidebar"
                className="rounded-lg border border-transparent p-1.5 text-zinc-500 transition-colors hover:border-white/[0.08] hover:bg-white/[0.04] hover:text-white"
              >
                <PanelLeftOpen className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </div>
          )}

          {/* Nav */}
          <nav className="flex-1 space-y-5 overflow-y-auto overflow-x-hidden px-2.5 py-4 scrollbar-none">
            {NAV_GROUPS.map((group) => (
              <div key={group.label}>
                {effectiveCollapsed ? (
                  <div className="mx-auto mb-2 h-px w-6 bg-white/[0.07]" />
                ) : (
                  <div className="mb-1.5 px-2.5 font-mono text-[9px] font-medium uppercase tracking-[0.18em] text-zinc-600">
                    {group.label}
                  </div>
                )}
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const active = isActive(item);
                    const Icon = item.icon;
                    const showUnread = item.live && needsHumanCount > 0;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileOpen(false)}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "group relative flex items-center rounded-xl py-2 text-[13px] font-medium transition-colors",
                          effectiveCollapsed ? "justify-center px-0" : "gap-2.5 px-2.5",
                          active ? "text-white" : "text-zinc-400 hover:bg-white/[0.03] hover:text-zinc-200"
                        )}
                      >
                        {active && (
                          <motion.span
                            layoutId="active-sidebar-pill"
                            transition={{ type: "spring", stiffness: 480, damping: 38 }}
                            className="absolute inset-0 rounded-xl border border-white/[0.08] bg-white/[0.06] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]"
                          />
                        )}
                        {active && !effectiveCollapsed && (
                          <span className="absolute left-0 top-1/2 h-4 w-[2px] -translate-y-1/2 rounded-full bg-indigo-400" />
                        )}

                        <span className="relative z-10 flex items-center justify-center">
                          <Icon
                            className={cn(
                              "h-4 w-4 shrink-0 transition-colors",
                              active ? "text-indigo-300" : "text-zinc-500 group-hover:text-zinc-300"
                            )}
                            strokeWidth={1.5}
                          />
                          {item.live && (
                            <span className="absolute -right-1 -top-1 flex h-2 w-2">
                              <span className="live-ring absolute inline-flex h-full w-full rounded-full bg-emerald-400" />
                              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                            </span>
                          )}
                        </span>

                        {!effectiveCollapsed && (
                          <>
                            <span className="relative z-10 flex-1 truncate">{item.name}</span>
                            {showUnread && (
                              <span className="relative z-10 rounded-full border border-amber-500/25 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] leading-none text-amber-300 tnum">
                                {needsHumanCount}
                              </span>
                            )}
                          </>
                        )}

                        {/* Instant tooltip when collapsed */}
                        {effectiveCollapsed && (
                          <span className="pointer-events-none absolute left-full z-50 ml-2.5 flex items-center gap-2 whitespace-nowrap rounded-lg border border-white/[0.1] bg-[#12141c] px-2.5 py-1.5 text-xs font-medium text-white opacity-0 shadow-xl transition-all duration-150 group-hover:opacity-100">
                            {item.name}
                            {showUnread && (
                              <span className="rounded-full bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
                                {needsHumanCount}
                              </span>
                            )}
                          </span>
                        )}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>

          {/* Sidebar footer */}
          <div className="shrink-0 border-t border-white/[0.06] p-2.5">
            {effectiveCollapsed ? (
              <div className="flex flex-col items-center gap-2 py-1">
                <span className="flex h-8 w-8 items-center justify-center rounded-full border border-indigo-400/25 bg-indigo-500/15 text-xs font-semibold text-indigo-200">
                  {initial}
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.02] px-2.5 py-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-indigo-400/25 bg-indigo-500/15 text-xs font-semibold text-indigo-200">
                  {initial}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-medium text-zinc-200">{displayName}</div>
                  <div className="truncate font-mono text-[10px] text-zinc-600">
                    {user?.role ? `${user.role} · ` : ""}
                    {displayEmail || "signed in"}
                  </div>
                </div>
              </div>
            )}
          </div>
        </motion.aside>

        {/* ================================ MAIN ================================ */}
        <div className="relative flex min-w-0 flex-1 flex-col">
          {/* Topbar */}
          <header className="relative z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-white/[0.06] bg-[#07080b]/80 px-3 backdrop-blur-xl sm:px-5">
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation"
                className="rounded-lg border border-white/[0.07] bg-white/[0.03] p-2 text-zinc-400 transition-colors hover:text-white lg:hidden"
              >
                <Menu className="h-4 w-4" strokeWidth={1.5} />
              </button>

              {/* Event switcher */}
              <div className="relative" ref={eventMenuRef}>
                <button
                  type="button"
                  onClick={() => {
                    setEventMenuOpen((v) => !v);
                    setProfileMenuOpen(false);
                  }}
                  aria-haspopup="menu"
                  aria-expanded={eventMenuOpen}
                  className={cn(
                    "flex min-w-0 items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left transition-colors",
                    eventMenuOpen
                      ? "border-white/[0.14] bg-white/[0.06]"
                      : "border-white/[0.07] bg-white/[0.025] hover:border-white/[0.12] hover:bg-white/[0.04]"
                  )}
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-indigo-400/20 bg-indigo-500/10">
                    <CalendarDays className="h-3.5 w-3.5 text-indigo-300" strokeWidth={1.5} />
                  </span>
                  <span className="hidden min-w-0 sm:block">
                    <span className="block font-mono text-[9px] uppercase tracking-[0.14em] text-zinc-600">
                      Workspace
                    </span>
                    <span className="block max-w-[160px] truncate text-xs font-medium text-zinc-100">
                      {activeEventName}
                    </span>
                  </span>
                  <ChevronDown
                    className={cn(
                      "h-3.5 w-3.5 shrink-0 text-zinc-500 transition-transform duration-200",
                      eventMenuOpen && "rotate-180"
                    )}
                    strokeWidth={1.5}
                  />
                </button>

                <AnimatePresence>
                  {eventMenuOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: -6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -4, scale: 0.98 }}
                      transition={{ duration: 0.14 }}
                      role="menu"
                      className="surface-elevated absolute left-0 top-full z-50 mt-2 w-[290px] overflow-hidden rounded-2xl p-1.5"
                    >
                      <div className="px-2.5 pb-1.5 pt-2 font-mono text-[9px] uppercase tracking-[0.16em] text-zinc-600">
                        Switch event
                      </div>

                      {events.length === 0 ? (
                        <div className="px-2.5 py-3 text-xs text-zinc-500">
                          {ready ? "No events yet. Create your first workspace." : "Loading events…"}
                        </div>
                      ) : (
                        <div className="max-h-56 space-y-0.5 overflow-y-auto">
                          {events.map((ev) => {
                            const isCurrent = ev._id === eventId;
                            return (
                              <button
                                key={ev._id}
                                type="button"
                                role="menuitem"
                                onClick={() => setActiveEventId(ev._id)}
                                className={cn(
                                  "flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs transition-colors",
                                  isCurrent
                                    ? "bg-white/[0.06] text-white"
                                    : "text-zinc-300 hover:bg-white/[0.04]"
                                )}
                              >
                                <span
                                  className={cn(
                                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border text-[10px] font-semibold",
                                    isCurrent
                                      ? "border-indigo-400/30 bg-indigo-500/15 text-indigo-200"
                                      : "border-white/[0.07] bg-white/[0.02] text-zinc-500"
                                  )}
                                >
                                  {(ev.name || ev.title || "E").charAt(0).toUpperCase()}
                                </span>
                                <span className="min-w-0 flex-1 truncate font-medium">
                                  {ev.name || ev.title || "Untitled event"}
                                </span>
                                {isCurrent && <Check className="h-3.5 w-3.5 text-indigo-300" strokeWidth={2} />}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      <div className="my-1.5 h-px bg-white/[0.06]" />

                      {inviteCode && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={copyInviteCode}
                          className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs text-zinc-300 transition-colors hover:bg-white/[0.04] hover:text-white"
                        >
                          <span className="flex h-6 w-6 items-center justify-center rounded-lg border border-white/[0.07] bg-white/[0.02] text-zinc-500">
                            <AnimatePresence mode="wait" initial={false}>
                              {copiedCode ? (
                                <motion.span
                                  key="check"
                                  initial={{ scale: 0.5, opacity: 0 }}
                                  animate={{ scale: 1, opacity: 1 }}
                                  exit={{ scale: 0.5, opacity: 0 }}
                                  transition={{ duration: 0.14 }}
                                  className="text-emerald-400"
                                >
                                  <Check className="h-3.5 w-3.5" strokeWidth={2} />
                                </motion.span>
                              ) : (
                                <motion.span
                                  key="copy"
                                  initial={{ scale: 0.5, opacity: 0 }}
                                  animate={{ scale: 1, opacity: 1 }}
                                  exit={{ scale: 0.5, opacity: 0 }}
                                  transition={{ duration: 0.14 }}
                                >
                                  <Copy className="h-3 w-3" strokeWidth={1.5} />
                                </motion.span>
                              )}
                            </AnimatePresence>
                          </span>
                          <span className="flex-1">
                            {copiedCode ? "Invite code copied" : "Copy invite code"}
                          </span>
                          <span className="font-mono text-[10px] text-zinc-500">
                            {copiedCode ? "✓" : String(inviteCode).slice(0, 10)}
                          </span>
                        </button>
                      )}

                      <Link
                        href="/dashboard/events/create"
                        role="menuitem"
                        onClick={() => setEventMenuOpen(false)}
                        className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs text-indigo-300 transition-colors hover:bg-indigo-500/[0.08] hover:text-indigo-200"
                      >
                        <span className="flex h-6 w-6 items-center justify-center rounded-lg border border-indigo-400/20 bg-indigo-500/10">
                          <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
                        </span>
                        Create new event
                      </Link>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Breadcrumb-ish current page on desktop */}
              <span className="hidden items-center gap-2 pl-1 text-xs text-zinc-600 xl:flex">
                <span className="text-zinc-700">/</span>
                <span className="text-zinc-400">
                  {NAV_GROUPS.flatMap((g) => g.items).find((i) => isActive(i))?.name ||
                    (pathname.includes("/events") ? "Events" : "Dashboard")}
                </span>
              </span>
            </div>

            <div className="flex items-center gap-2">
              {/* Command palette trigger */}
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="group hidden items-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.025] py-1.5 pl-2.5 pr-1.5 text-xs text-zinc-500 transition-colors hover:border-white/[0.14] hover:bg-white/[0.045] hover:text-zinc-300 md:flex"
              >
                <Search className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span className="w-36 text-left lg:w-44">Search or jump to…</span>
                <kbd className="flex items-center gap-0.5 rounded-md border border-white/[0.08] bg-white/[0.03] px-1.5 py-0.5 font-mono text-[10px] text-zinc-500">
                  <Command className="h-2.5 w-2.5" strokeWidth={1.5} />K
                </kbd>
              </button>
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                aria-label="Open command palette"
                className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-2 text-zinc-400 transition-colors hover:text-white md:hidden"
              >
                <Search className="h-4 w-4" strokeWidth={1.5} />
              </button>

              {/* Profile menu */}
              <div className="relative" ref={profileMenuRef}>
                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen((v) => !v);
                    setEventMenuOpen(false);
                  }}
                  aria-haspopup="menu"
                  aria-expanded={profileMenuOpen}
                  aria-label="Account menu"
                  className={cn(
                    "flex h-8 w-8 items-center justify-center rounded-full border text-xs font-semibold transition-colors",
                    profileMenuOpen
                      ? "border-indigo-400/40 bg-indigo-500/20 text-white"
                      : "border-white/[0.1] bg-white/[0.04] text-zinc-300 hover:border-white/20"
                  )}
                >
                  {initial}
                </button>

                <AnimatePresence>
                  {profileMenuOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: -6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -4, scale: 0.98 }}
                      transition={{ duration: 0.14 }}
                      role="menu"
                      className="surface-elevated absolute right-0 top-full z-50 mt-2 w-60 overflow-hidden rounded-2xl p-1.5"
                    >
                      <div className="px-2.5 py-2">
                        <div className="truncate text-xs font-medium text-white">{displayName}</div>
                        {displayEmail && (
                          <div className="mt-0.5 truncate font-mono text-[10px] text-zinc-500">
                            {displayEmail}
                          </div>
                        )}
                      </div>
                      <div className="my-1 h-px bg-white/[0.06]" />
                      <Link
                        href="/dashboard/settings"
                        role="menuitem"
                        onClick={() => setProfileMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs text-zinc-300 transition-colors hover:bg-white/[0.04] hover:text-white"
                      >
                        <Settings className="h-3.5 w-3.5" strokeWidth={1.5} />
                        Settings
                      </Link>
                      <Link
                        href="/dashboard/events"
                        role="menuitem"
                        onClick={() => setProfileMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs text-zinc-300 transition-colors hover:bg-white/[0.04] hover:text-white"
                      >
                        <CalendarDays className="h-3.5 w-3.5" strokeWidth={1.5} />
                        All events
                      </Link>
                      <div className="my-1 h-px bg-white/[0.06]" />
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleLogout}
                        className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs text-rose-300 transition-colors hover:bg-rose-500/[0.08]"
                      >
                        <LogOut className="h-3.5 w-3.5" strokeWidth={1.5} />
                        Sign out
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </header>

          {/* Scrollable page surface */}
          <main className="relative min-h-0 flex-1 overflow-y-auto">
            {/* Subtle top glow */}
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-[radial-gradient(ellipse_60%_100%_at_50%_0%,rgba(99,102,241,0.06),transparent_70%)]"
            />
            <AppErrorBoundary>
              <div className="relative z-10">{children}</div>
            </AppErrorBoundary>
          </main>
        </div>

        {/* Command palette */}
        <CommandPalette
          open={paletteOpen}
          onOpenChange={setPaletteOpen}
          events={events}
          activeEventId={eventId}
          onSelectEvent={setActiveEventId}
          onToggleSidebar={toggleCollapsed}
        />
      </div>
    </ActiveEventContext.Provider>
  );
}
