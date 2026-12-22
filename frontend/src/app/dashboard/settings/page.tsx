"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Settings as SettingsIcon,
  Bell,
  Shield,
  Key,
  Save,
  Loader2,
  AlertCircle,
  Check,
  SlidersHorizontal,
  Sparkles,
  Mail,
  Lock,
  User as UserIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { api, getStoredUser } from "@/lib/api";
import MistralKeyStep from "@/components/MistralKeyStep";
import GeminiKeyStep from "@/components/GeminiKeyStep";
import { DashboardPage, PageHeader, SectionLabel, inputClass, labelClass } from "@/components/dashboard/PageChrome";
import { SpotlightCard, MagneticButton } from "@/components/ui/MotionPrimitives";
import { StatusBadge } from "@/components/ui/StatusBadge";

type Tab = "General" | "Notifications" | "Security" | "API Keys";

const TABS: { id: Tab; icon: React.ComponentType<{ className?: string; strokeWidth?: number }>; hint: string }[] = [
  { id: "General", icon: SettingsIcon, hint: "Workspace & AI tuning" },
  { id: "Notifications", icon: Bell, hint: "Alert destinations" },
  { id: "Security", icon: Shield, hint: "Password & sessions" },
  { id: "API Keys", icon: Key, hint: "Mistral + optional Gemini" },
];

export default function SettingsPage() {
  const [user, setUser] = useState<{ name?: string; username?: string; email?: string; role?: string } | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>("General");

  // AI engine settings
  const [threshold, setThreshold] = useState(0.85);
  const [savedThreshold, setSavedThreshold] = useState(0.85);
  const [autoRespond, setAutoRespond] = useState(true);
  const [savedAutoRespond, setSavedAutoRespond] = useState(true);
  const [loadingSettings, setLoadingSettings] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSuccess, setSettingsSuccess] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  // Notification email (persisted via the real settings API)
  const [notificationEmail, setNotificationEmail] = useState("");
  const [savingEmail, setSavingEmail] = useState(false);
  const [emailSaved, setEmailSaved] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);

  // Password change (Security tab)
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [savingPw, setSavingPw] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState(false);

  const loadSettings = useCallback(async () => {
    setLoadingSettings(true);
    try {
      const s = await api.getSettings();
      if (s?.notificationEmail) setNotificationEmail(s.notificationEmail);
      if (s?.similarityThreshold !== undefined) {
        const t = Number(s.similarityThreshold);
        setThreshold(t);
        setSavedThreshold(t);
      }
      if (typeof s?.autoRespond === "boolean") {
        setAutoRespond(s.autoRespond);
        setSavedAutoRespond(s.autoRespond);
      }
    } catch {
      // Defaults remain; individual save actions surface errors.
    } finally {
      setLoadingSettings(false);
    }
  }, []);

  useEffect(() => {
    // Prefer the user object the login/register flow stored.
    setUser(getStoredUser());
    loadSettings();
  }, [loadSettings]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsSuccess(false);
    setSettingsError(null);
    setSavingSettings(true);
    try {
      await api.updateSettings({ similarityThreshold: threshold, autoRespond });
      setSavedThreshold(threshold);
      setSavedAutoRespond(autoRespond);
      setSettingsSuccess(true);
    } catch (err: any) {
      setSettingsError(err?.message || "Failed to save AI settings");
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveNotificationEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailSaved(false);
    setEmailError(null);
    setSavingEmail(true);
    try {
      await api.updateSettings({ notificationEmail });
      setEmailSaved(true);
    } catch (err: any) {
      setEmailError(err?.message || "Failed to save notification email");
    } finally {
      setSavingEmail(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    setPwSuccess(false);
    setSavingPw(true);
    try {
      await api.changePassword({ currentPassword, newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setPwSuccess(true);
    } catch (err: any) {
      setPwError(err?.message || "Failed to update password");
    } finally {
      setSavingPw(false);
    }
  };

  const settingsDirty = threshold !== savedThreshold || autoRespond !== savedAutoRespond;
  const displayName = user?.username || user?.name || "";
  const displayEmail = user?.email || "";
  const initial = (displayName || displayEmail || "U").charAt(0).toUpperCase();

  return (
    <DashboardPage className="max-w-6xl">
      <PageHeader
        eyebrow="System · preferences"
        title="Settings"
        description="Tune how the agent decides, where alerts go, and how your account stays secure."
        actions={
          savedThreshold > 0 ? (
            <StatusBadge tone="brand" mono>
              <SlidersHorizontal className="h-3 w-3" strokeWidth={1.5} />
              threshold {savedThreshold.toFixed(2)}
            </StatusBadge>
          ) : undefined
        }
      />

      <div className="grid grid-cols-1 gap-5 md:grid-cols-[230px_minmax(0,1fr)] lg:gap-6">
        {/* Settings navigation */}
        <nav className="space-y-1 md:sticky md:top-4 md:self-start" aria-label="Settings sections">
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors",
                  isActive ? "text-white" : "text-zinc-400 hover:bg-white/[0.03] hover:text-zinc-200"
                )}
              >
                {isActive && (
                  <motion.span
                    layoutId="settings-tab-pill"
                    transition={{ type: "spring", stiffness: 480, damping: 38 }}
                    className="absolute inset-0 rounded-xl border border-white/[0.08] bg-white/[0.06] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]"
                  />
                )}
                <span
                  className={cn(
                    "relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border",
                    isActive
                      ? "border-indigo-400/25 bg-indigo-500/15 text-indigo-300"
                      : "border-white/[0.07] bg-white/[0.02] text-zinc-500"
                  )}
                >
                  <Icon className="h-4 w-4" strokeWidth={1.5} />
                </span>
                <span className="relative z-10 min-w-0">
                  <span className="block text-[13px] font-medium">{tab.id}</span>
                  <span className="block truncate text-[10px] text-zinc-500">{tab.hint}</span>
                </span>
              </button>
            );
          })}

          <div className="mt-4 hidden rounded-xl border border-white/[0.06] bg-white/[0.015] p-3 md:block">
            <div className="font-mono text-[9px] uppercase tracking-[0.14em] text-zinc-600">
              Signed in as
            </div>
            <div className="mt-2 flex items-center gap-2.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-indigo-400/25 bg-indigo-500/15 text-[11px] font-semibold text-indigo-200">
                {initial}
              </span>
              <div className="min-w-0">
                <div className="truncate text-xs font-medium text-zinc-200">
                  {displayName || "Account"}
                </div>
                <div className="truncate font-mono text-[10px] text-zinc-600">
                  {displayEmail || "—"}
                </div>
              </div>
            </div>
          </div>
        </nav>

        {/* Settings content */}
        <div className="min-w-0 space-y-4">
          {/* ============================== GENERAL ============================== */}
          {activeTab === "General" && (
            <>
              <form onSubmit={handleSaveSettings}>
                <SpotlightCard className="p-5 sm:p-6" interactive={false}>
                  <div className="mb-5 flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-indigo-400/25 bg-indigo-500/15">
                        <Sparkles className="h-4 w-4 text-indigo-300" strokeWidth={1.5} />
                      </span>
                      <div>
                        <h2 className="text-[15px] font-semibold tracking-[-0.02em] text-white">
                          AI response engine
                        </h2>
                        <p className="mt-0.5 text-[12px] leading-relaxed text-zinc-400">
                          Control when the agent answers on its own and when a question is routed to
                          a human.
                        </p>
                      </div>
                    </div>
                    {loadingSettings && (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin text-zinc-500" strokeWidth={1.5} />
                    )}
                  </div>

                  {/* Similarity threshold slider */}
                  <div className="rounded-2xl border border-white/[0.07] bg-black/25 p-4 sm:p-5">
                    <div className="flex items-end justify-between gap-3">
                      <div>
                        <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                          Similarity threshold
                        </div>
                        <div className="mt-1 flex items-baseline gap-2">
                          <span className="font-mono text-4xl font-semibold tracking-tight text-white tnum">
                            {threshold.toFixed(2)}
                          </span>
                          <span className="font-mono text-[11px] text-zinc-500">0.10 — 1.00</span>
                        </div>
                      </div>
                      <StatusBadge
                        tone={threshold >= 0.9 ? "warning" : threshold <= 0.5 ? "info" : "success"}
                        dot
                      >
                        {threshold >= 0.9
                          ? "Strict · most questions escalated"
                          : threshold <= 0.5
                            ? "Permissive · answers eagerly"
                            : "Balanced · recommended"}
                      </StatusBadge>
                    </div>

                    <input
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.01}
                      value={threshold}
                      onChange={(e) => {
                        setThreshold(parseFloat(e.target.value));
                        setSettingsSuccess(false);
                      }}
                      aria-label="Similarity threshold"
                      className="range-obsidian mt-5 w-full"
                    />

                    <div className="mt-3 flex items-center justify-between font-mono text-[10px] text-zinc-600">
                      <span>0.10 · permissive</span>
                      <span>0.85 default</span>
                      <span>1.00 · strict</span>
                    </div>

                    {/* Threshold visualiser */}
                    <div className="relative mt-5 h-2 rounded-full bg-gradient-to-r from-emerald-500/30 via-indigo-500/25 to-amber-500/30">
                      <span
                        className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#0b0c10] bg-white shadow-[0_0_0_3px_rgba(99,102,241,0.35)] transition-[left] duration-100"
                        style={{ left: `${threshold * 100}%` }}
                      />
                    </div>
                    <p className="mt-3 text-[12px] leading-relaxed text-zinc-400">
                      Questions whose best FAQ match scores{" "}
                      <span className="font-mono text-zinc-200">≥ {threshold.toFixed(2)}</span> are
                      answered automatically. Anything below goes to{" "}
                      <span className="text-zinc-200">Live Inbox</span> and clusters into AI
                      Suggestions.
                    </p>
                  </div>

                  {/* Auto-respond toggle */}
                  <div className="mt-4 flex items-center justify-between gap-4 rounded-2xl border border-white/[0.07] bg-black/25 p-4">
                    <div>
                      <div className="text-[13px] font-medium text-zinc-100">Auto-respond to messages</div>
                      <p className="mt-0.5 text-[12px] leading-relaxed text-zinc-500">
                        When off, every incoming message waits for a human even if a strong FAQ match
                        exists.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={autoRespond}
                      aria-label="Toggle auto-respond"
                      onClick={() => {
                        setAutoRespond((v) => !v);
                        setSettingsSuccess(false);
                      }}
                      className={cn(
                        "relative h-6 w-11 shrink-0 rounded-full border transition-colors",
                        autoRespond
                          ? "border-indigo-400/40 bg-indigo-500/70"
                          : "border-white/[0.1] bg-white/[0.06]"
                      )}
                    >
                      <motion.span
                        animate={{ x: autoRespond ? 20 : 2 }}
                        transition={{ type: "spring", stiffness: 520, damping: 34 }}
                        className="absolute top-1/2 h-4 w-4 -translate-y-1/2 rounded-full bg-white shadow"
                      />
                    </button>
                  </div>

                  {settingsError && (
                    <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-500/25 bg-rose-500/[0.07] px-3 py-2.5 text-xs text-rose-200">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
                      {settingsError}
                    </div>
                  )}
                  {settingsSuccess && (
                    <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.07] px-3 py-2.5 text-xs text-emerald-300">
                      <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                      AI settings saved.
                    </div>
                  )}

                  <div className="mt-5 flex items-center justify-between gap-3 border-t border-white/[0.06] pt-4">
                    <span className="font-mono text-[10px] text-zinc-600">PUT /api/settings</span>
                    <MagneticButton
                      type="submit"
                      size="sm"
                      disabled={savingSettings || !settingsDirty}
                      pull={3}
                    >
                      {savingSettings ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.5} />
                          Saving…
                        </>
                      ) : (
                        <>
                          <Save className="h-3.5 w-3.5" strokeWidth={1.5} />
                          Save AI settings
                        </>
                      )}
                    </MagneticButton>
                  </div>
                </SpotlightCard>
              </form>

              {/* Profile */}
              <SpotlightCard className="p-5 sm:p-6" interactive={false}>
                <SectionLabel>Profile information</SectionLabel>
                <p className="mb-5 text-[12px] leading-relaxed text-zinc-500">
                  Your account details, managed through your authentication account.
                </p>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className={labelClass}>Full name</label>
                    <div className="relative">
                      <UserIcon
                        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600"
                        strokeWidth={1.5}
                      />
                      <input
                        type="text"
                        readOnly
                        value={displayName}
                        data-cursor="text"
                        className={cn(inputClass, "cursor-not-allowed py-2.5 pl-10 text-zinc-400")}
                      />
                    </div>
                  </div>
                  <div>
                    <label className={labelClass}>Email address</label>
                    <div className="relative">
                      <Mail
                        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600"
                        strokeWidth={1.5}
                      />
                      <input
                        type="email"
                        readOnly
                        value={displayEmail}
                        data-cursor="text"
                        className={cn(inputClass, "cursor-not-allowed py-2.5 pl-10 text-zinc-400")}
                      />
                    </div>
                  </div>
                </div>
                <p className="mt-3 font-mono text-[10px] text-zinc-600">
                  Email and name are managed by your authentication account.
                  {user?.role ? ` · role: ${user.role}` : ""}
                </p>
              </SpotlightCard>

              {/* Danger zone */}
              <SpotlightCard className="border-rose-500/[0.14] p-5 sm:p-6" interactive={false}>
                <SectionLabel>Danger zone</SectionLabel>
                <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
                  <p className="text-[12px] leading-relaxed text-zinc-500">
                    Irreversible and destructive actions for your account.
                  </p>
                  <button
                    type="button"
                    disabled
                    title="Not available yet"
                    className="shrink-0 cursor-not-allowed rounded-full border border-rose-500/20 bg-rose-500/[0.07] px-4 py-2 text-xs font-medium text-rose-300/70"
                  >
                    Delete Organization (not available yet)
                  </button>
                </div>
              </SpotlightCard>
            </>
          )}

          {/* ============================ NOTIFICATIONS ============================ */}
          {activeTab === "Notifications" && (
            <form onSubmit={handleSaveNotificationEmail}>
              <SpotlightCard className="p-5 sm:p-6" interactive={false}>
                <div className="mb-5 flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.03]">
                    <Bell className="h-4 w-4 text-indigo-300" strokeWidth={1.5} />
                  </span>
                  <div>
                    <h2 className="text-[15px] font-semibold tracking-[-0.02em] text-white">
                      Notification preferences
                    </h2>
                    <p className="mt-0.5 text-[12px] leading-relaxed text-zinc-400">
                      Where team invites and moderation alerts are delivered.
                    </p>
                  </div>
                </div>

                <div>
                  <label htmlFor="notify-email" className={labelClass}>
                    Notification email
                  </label>
                  <div className="relative">
                    <Mail
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600"
                      strokeWidth={1.5}
                    />
                    <input
                      id="notify-email"
                      type="email"
                      value={notificationEmail}
                      onChange={(e) => {
                        setNotificationEmail(e.target.value);
                        setEmailSaved(false);
                      }}
                      placeholder="alerts@yourorg.com"
                      className={cn(inputClass, "py-2.5 pl-10")}
                    />
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-zinc-500">
                    Used for team-invite and moderation notifications.
                  </p>
                </div>

                {emailError && (
                  <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-500/25 bg-rose-500/[0.07] px-3 py-2.5 text-xs text-rose-200">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
                    {emailError}
                  </div>
                )}
                {emailSaved && (
                  <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.07] px-3 py-2.5 text-xs text-emerald-300">
                    <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                    Notification email saved.
                  </div>
                )}

                <div className="mt-5 flex items-center justify-between gap-3 border-t border-white/[0.06] pt-4">
                  <span className="font-mono text-[10px] text-zinc-600">PUT /api/settings</span>
                  <MagneticButton type="submit" size="sm" disabled={savingEmail} pull={3}>
                    {savingEmail ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.5} />
                        Saving…
                      </>
                    ) : (
                      <>
                        <Save className="h-3.5 w-3.5" strokeWidth={1.5} />
                        Save preferences
                      </>
                    )}
                  </MagneticButton>
                </div>
              </SpotlightCard>
            </form>
          )}

          {/* ================================ SECURITY ================================ */}
          {activeTab === "Security" && (
            <form onSubmit={handleChangePassword}>
              <SpotlightCard className="p-5 sm:p-6" interactive={false}>
                <div className="mb-5 flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.03]">
                    <Shield className="h-4 w-4 text-emerald-400" strokeWidth={1.5} />
                  </span>
                  <div>
                    <h2 className="text-[15px] font-semibold tracking-[-0.02em] text-white">
                      Security settings
                    </h2>
                    <p className="mt-0.5 text-[12px] leading-relaxed text-zinc-400">
                      Access tokens live only in memory; refresh tokens are rotated in an httpOnly
                      cookie backed by Redis.
                    </p>
                  </div>
                </div>

                <div className="space-y-4">
                  <div>
                    <label htmlFor="current-pw" className={labelClass}>
                      Current password
                    </label>
                    <div className="relative">
                      <Lock
                        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600"
                        strokeWidth={1.5}
                      />
                      <input
                        id="current-pw"
                        type="password"
                        value={currentPassword}
                        onChange={(e) => {
                          setCurrentPassword(e.target.value);
                          setPwSuccess(false);
                        }}
                        placeholder="Your current password"
                        autoComplete="current-password"
                        className={cn(inputClass, "py-2.5 pl-10")}
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="new-pw" className={labelClass}>
                      New password
                    </label>
                    <div className="relative">
                      <Lock
                        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600"
                        strokeWidth={1.5}
                      />
                      <input
                        id="new-pw"
                        type="password"
                        value={newPassword}
                        onChange={(e) => {
                          setNewPassword(e.target.value);
                          setPwSuccess(false);
                        }}
                        placeholder="At least 8 characters"
                        autoComplete="new-password"
                        className={cn(inputClass, "py-2.5 pl-10")}
                      />
                    </div>
                    <p className="mt-2 text-[11px] leading-relaxed text-zinc-500">
                      Updates your password and signs you out of all other devices.
                    </p>
                  </div>
                </div>

                {pwError && (
                  <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-500/25 bg-rose-500/[0.07] px-3 py-2.5 text-xs text-rose-200">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
                    {pwError}
                  </div>
                )}
                {pwSuccess && (
                  <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.07] px-3 py-2.5 text-xs text-emerald-300">
                    <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                    Password updated. Sign in again with the new password.
                  </div>
                )}

                <div className="mt-5 flex items-center justify-between gap-3 border-t border-white/[0.06] pt-4">
                  <div className="hidden items-center gap-2 font-mono text-[10px] text-zinc-600 sm:flex">
                    <Shield className="h-3 w-3" strokeWidth={1.5} />
                    POST /api/auth/change-password
                  </div>
                  <MagneticButton
                    type="submit"
                    size="sm"
                    disabled={savingPw || !currentPassword || newPassword.length < 8}
                    pull={3}
                  >
                    {savingPw ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.5} />
                        Updating…
                      </>
                    ) : (
                      <>
                        <Shield className="h-3.5 w-3.5" strokeWidth={1.5} />
                        Update password
                      </>
                    )}
                  </MagneticButton>
                </div>
              </SpotlightCard>
            </form>
          )}

          {/* ================================ API KEYS ================================ */}
          {activeTab === "API Keys" && (
            <SpotlightCard className="p-5 sm:p-6" interactive={false}>
              <div className="mb-5 flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.03]">
                  <Key className="h-4 w-4 text-violet-300" strokeWidth={1.5} />
                </span>
                <div>
                  <h2 className="text-[15px] font-semibold tracking-[-0.02em] text-white">
                    AI &amp; API keys
                  </h2>
                  <p className="mt-0.5 text-[12px] leading-relaxed text-zinc-400">
                    Agent-FAQ needs a Mistral API key to understand and match questions. Bring your
                    own key so usage is billed to your account, not the server operator&apos;s.
                    There is no shared server key. Gemini is optional, free, and writes starter FAQs
                    from your event description.
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-white/[0.07] bg-black/20 p-4 sm:p-5">
                <MistralKeyStep skippable={false} />
              </div>

              <div className="mt-4 rounded-2xl border border-amber-400/15 bg-amber-500/[0.03] p-4 sm:p-5">
                <GeminiKeyStep skippable={false} />
              </div>

              <div className="mt-5 border-t border-white/[0.06] pt-4">
                <SectionLabel>Programmatic access</SectionLabel>
                <p className="text-[12px] leading-relaxed text-zinc-400">
                  API access is authenticated with your account session. Use the Swagger docs
                  (available in non-production environments) or the documented REST endpoints with
                  your session token.
                </p>
              </div>
            </SpotlightCard>
          )}
        </div>
      </div>
    </DashboardPage>
  );
}
