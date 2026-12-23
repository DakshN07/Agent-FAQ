"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Users,
  UserPlus,
  Mail,
  Shield,
  MoreVertical,
  Trash2,
  Edit,
  X,
  Loader2,
  AlertCircle,
  Check,
  Copy,
  Link2,
} from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useActiveEvent } from "@/components/dashboard/DashboardShell";
import {
  DashboardPage,
  PageHeader,
  LoadingState,
  NoEventState,
  ErrorState,
  inputClass,
  labelClass,
} from "@/components/dashboard/PageChrome";
import { SpotlightCard, MagneticButton } from "@/components/ui/MotionPrimitives";
import { StatusBadge } from "@/components/ui/StatusBadge";

/** Backend EventMember role enum is ['admin', 'agent']. */
type RoleOption = "agent" | "admin";

type InviteNotice = {
  email: string;
  emailSent: boolean;
  inviteLink?: string;
  emailError?: string;
};

const ROLE_INFO: Record<string, { label: string; tone: "brand" | "success" | "info" | "neutral"; desc: string }> = {
  admin: { label: "Admin", tone: "brand", desc: "Full access including team, billing and integrations" },
  agent: { label: "Agent", tone: "success", desc: "Can reply in Live Inbox and review suggestions" },
};

function roleLabel(role?: string) {
  const key = (role || "agent").toLowerCase();
  return ROLE_INFO[key]?.label || role || "Agent";
}

function roleTone(role?: string): "brand" | "success" | "info" | "neutral" {
  return ROLE_INFO[(role || "").toLowerCase()]?.tone || "info";
}

function memberStatusTone(status?: string): "success" | "warning" | "danger" | "neutral" {
  if (status === "Active") return "success";
  if (status === "Pending") return "warning";
  if (status === "Removed") return "danger";
  return "neutral";
}

function memberInitial(member: any): string {
  return (
    member?.userId?.username?.charAt(0) ||
    member?.name?.charAt(0) ||
    member?.email?.charAt(0) ||
    "U"
  ).toUpperCase();
}

export default function TeamPage() {
  const { eventId, ready } = useActiveEvent();
  const [teamMembers, setTeamMembers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<RoleOption>("agent");
  const [isInviting, setIsInviting] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteNotice, setInviteNotice] = useState<InviteNotice | null>(null);
  const [copiedInvite, setCopiedInvite] = useState<"email" | "link" | null>(null);

  const loadMembers = useCallback(async () => {
    if (!eventId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const members = await api.getTeamMembers(eventId);
      if (Array.isArray(members)) setTeamMembers(members);
    } catch (e: any) {
      setLoadError(e?.message || "Could not load team members");
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    if (!ready) return;
    loadMembers();
  }, [ready, loadMembers]);

  // Close action menu + modal on Escape
  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenMenuId(null);
        setIsInviteModalOpen(false);
      }
    };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, []);

  const removeMember = async (id: string) => {
    setActionError(null);
    try {
      await api.removeTeamMember(eventId, id);
      setTeamMembers((prev) => prev.filter((m) => m._id !== id));
    } catch (e: any) {
      setActionError(e?.message || "Failed to remove member");
    }
    setOpenMenuId(null);
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail) return;
    setInviteError(null);
    setIsInviting(true);
    try {
      const res: any = await api.inviteTeamMember(eventId, {
        email: inviteEmail,
        role: inviteRole,
        platformAccess: ["discord", "slack", "telegram"],
      });
      const newMember = res?.member || res;
      if (newMember?._id) {
        setTeamMembers((prev) => {
          const exists = prev.some((m) => m._id === newMember._id);
          return exists
            ? prev.map((m) => (m._id === newMember._id ? newMember : m))
            : [...prev, newMember];
        });
      }
      setInviteNotice({
        email: newMember?.email || inviteEmail.trim(),
        // Older API responses did not include emailSent; only show the warning
        // when the server explicitly reports a delivery failure.
        emailSent: res?.emailSent !== false,
        inviteLink: res?.inviteLink,
        emailError: res?.emailError,
      });
      setCopiedInvite(null);
      setIsInviteModalOpen(false);
      setInviteEmail("");
    } catch (err: any) {
      // Never fake a successful invite - surface the real error.
      setInviteError(err?.message || "Invite failed. Please try again.");
    } finally {
      setIsInviting(false);
    }
  };

  const copyInviteValue = async (value: string | undefined, kind: "email" | "link") => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedInvite(kind);
      window.setTimeout(() => {
        setCopiedInvite((prev) => (prev === kind ? null : prev));
      }, 1600);
    } catch {
      // Clipboard API can be blocked (permissions/insecure context). Falling
      // back to a prompt keeps the invite link recoverable instead of dead.
      if (typeof window !== "undefined") {
        window.prompt(
          kind === "link" ? "Copy this invite link:" : "Copy this email address:",
          value
        );
      }
    }
  };

  if (!ready) {
    return (
      <DashboardPage>
        <LoadingState label="Opening team…" />
      </DashboardPage>
    );
  }

  if (!eventId) {
    return (
      <DashboardPage>
        <PageHeader eyebrow="System" title="Team" />
        <NoEventState />
      </DashboardPage>
    );
  }

  const activeCount = teamMembers.filter((m) => m.status === "Active").length;
  const pendingCount = teamMembers.filter((m) => m.status === "Pending").length;

  return (
    <DashboardPage className="max-w-5xl">
      <PageHeader
        eyebrow="System · workspace access"
        title="Team"
        description="Invite teammates to this event workspace and assign role-based access. Invites are delivered by email with a signed link."
        actions={
          <>
            <StatusBadge tone="success" dot>
              {activeCount} active
            </StatusBadge>
            {pendingCount > 0 && (
              <StatusBadge tone="warning" dot pulse>
                {pendingCount} pending
              </StatusBadge>
            )}
            <MagneticButton size="sm" onClick={() => setIsInviteModalOpen(true)} pull={3}>
              <UserPlus className="h-3.5 w-3.5" strokeWidth={1.5} />
              Invite member
            </MagneticButton>
          </>
        }
      />

      {inviteNotice && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          className={cn(
            "mb-4 flex flex-wrap items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs",
            inviteNotice.emailSent
              ? "border-emerald-500/25 bg-emerald-500/[0.07] text-emerald-200"
              : "border-amber-500/25 bg-amber-500/[0.07] text-amber-100"
          )}
        >
          {inviteNotice.emailSent ? (
            <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
          ) : (
            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-300" strokeWidth={1.5} />
          )}
          <span className="min-w-0 flex-1 leading-relaxed">
            {inviteNotice.emailSent ? (
              <>
                Invitation sent to{" "}
                <span className="font-mono">{inviteNotice.email}</span>.
              </>
            ) : (
              <>
                Invitation created for{" "}
                <span className="font-mono">{inviteNotice.email}</span>, but the email could not
                be sent.
                <span className="mt-0.5 block text-[11px] text-amber-200/70">
                  {inviteNotice.emailError ||
                    "Copy the invite link and send it directly instead."}
                </span>
              </>
            )}
          </span>
          <div className="flex items-center gap-1.5">
            {!inviteNotice.emailSent && inviteNotice.inviteLink && (
              <button
                type="button"
                onClick={() => copyInviteValue(inviteNotice.inviteLink, "link")}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-[10px] text-zinc-200 hover:text-white"
              >
                {copiedInvite === "link" ? (
                  <Check className="h-3 w-3" strokeWidth={2} />
                ) : (
                  <Link2 className="h-3 w-3" strokeWidth={1.5} />
                )}
                {copiedInvite === "link" ? "Copied link" : "Copy invite link"}
              </button>
            )}
            <button
              type="button"
              onClick={() => copyInviteValue(inviteNotice.email, "email")}
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 font-mono text-[10px] text-zinc-300 hover:text-white"
            >
              {copiedInvite === "email" ? (
                <Check className="h-3 w-3" strokeWidth={2} />
              ) : (
                <Copy className="h-3 w-3" strokeWidth={1.5} />
              )}
              {copiedInvite === "email" ? "Copied" : "Copy email"}
            </button>
          </div>
          <button
            type="button"
            onClick={() => setInviteNotice(null)}
            aria-label="Dismiss"
            className="rounded-md p-1 text-current opacity-60 hover:opacity-100"
          >
            <X className="h-3 w-3" strokeWidth={1.5} />
          </button>
        </motion.div>
      )}

      {actionError && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-rose-500/25 bg-rose-500/[0.07] px-3.5 py-2.5 text-xs text-rose-200">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
          {actionError}
        </div>
      )}

      <SpotlightCard className="overflow-visible" interactive={false}>
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03]">
              <Users className="h-4 w-4 text-indigo-300" strokeWidth={1.5} />
            </span>
            <div>
              <div className="text-sm font-semibold tracking-[-0.02em] text-white">Active members</div>
              <div className="mt-0.5 text-[11px] text-zinc-500">
                People with access to this event workspace
              </div>
            </div>
          </div>
          <span className="rounded-full border border-white/[0.07] bg-white/[0.02] px-2.5 py-1 font-mono text-[10px] text-zinc-500">
            {teamMembers.length} {teamMembers.length === 1 ? "member" : "members"}
          </span>
        </div>

        {loadError ? (
          <ErrorState message={loadError} onRetry={loadMembers} />
        ) : loading ? (
          <LoadingState label="Loading team members…" />
        ) : teamMembers.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/[0.08] bg-white/[0.03]">
              <Users className="h-5 w-5 text-zinc-500" strokeWidth={1.5} />
            </span>
            <h3 className="mt-4 text-base font-semibold tracking-[-0.02em] text-white">
              No members found
            </h3>
            <p className="mt-1.5 max-w-sm text-[13px] leading-relaxed text-zinc-400">
              No team member has been assigned to this workspace yet. Invite someone to collaborate
              on the inbox and knowledge base.
            </p>
            <MagneticButton
              size="sm"
              className="mt-5"
              onClick={() => setIsInviteModalOpen(true)}
              pull={3}
            >
              <UserPlus className="h-3.5 w-3.5" strokeWidth={1.5} />
              Invite a teammate
            </MagneticButton>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead>
                <tr className="border-b border-white/[0.05] bg-white/[0.015] font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500">
                  <th className="px-5 py-3 font-medium">Member</th>
                  <th className="px-4 py-3 font-medium">Role</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04]">
                {teamMembers.map((member) => {
                  const status = member.status || "Active";
                  const role = member.role || "Agent";
                  const name = member.userId?.username || member.name || "Pending User";
                  return (
                    <tr key={member._id} className="transition-colors hover:bg-white/[0.02]">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <span
                            className={cn(
                              "flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-xs font-semibold",
                              status === "Removed"
                                ? "border-white/[0.07] bg-white/[0.03] text-zinc-500"
                                : "border-indigo-400/25 bg-indigo-500/15 text-indigo-200"
                            )}
                          >
                            {memberInitial(member)}
                          </span>
                          <div className="min-w-0">
                            <div className="truncate text-[13px] font-medium text-zinc-100">{name}</div>
                            <div className="mt-0.5 flex items-center gap-1.5 truncate font-mono text-[10px] text-zinc-500">
                              <Mail className="h-3 w-3 shrink-0" strokeWidth={1.5} />
                              {member.email || "—"}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <StatusBadge tone={roleTone(role)} mono>
                            <Shield className="h-3 w-3" strokeWidth={1.5} />
                            {roleLabel(role)}
                          </StatusBadge>
                        </div>
                        {ROLE_INFO[role.toLowerCase()]?.desc && (
                          <div className="mt-1 hidden max-w-[220px] text-[10px] leading-snug text-zinc-600 lg:block">
                            {ROLE_INFO[role.toLowerCase()].desc}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge tone={memberStatusTone(status)} dot>
                          {status}
                        </StatusBadge>
                      </td>
                      <td className="relative px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => setOpenMenuId(openMenuId === member._id ? null : member._id)}
                          aria-label={`Actions for ${name}`}
                          className="rounded-lg border border-transparent p-1.5 text-zinc-500 transition-colors hover:border-white/[0.08] hover:bg-white/[0.04] hover:text-white"
                        >
                          <MoreVertical className="h-4 w-4" strokeWidth={1.5} />
                        </button>

                        <AnimatePresence>
                          {openMenuId === member._id && (
                            <>
                              <div
                                className="fixed inset-0 z-20"
                                onClick={() => setOpenMenuId(null)}
                              />
                              <motion.div
                                initial={{ opacity: 0, y: -4, scale: 0.97 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: -4, scale: 0.97 }}
                                transition={{ duration: 0.13 }}
                                className="surface-elevated absolute right-5 top-12 z-30 w-48 overflow-hidden rounded-xl p-1.5 text-left"
                              >
                                <button
                                  type="button"
                                  disabled
                                  title="Role changes are not supported yet"
                                  className="flex w-full cursor-not-allowed items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-zinc-600"
                                >
                                  <Edit className="h-3.5 w-3.5" strokeWidth={1.5} />
                                  Change role (soon)
                                </button>
                                {status !== "Removed" && (
                                  <button
                                    type="button"
                                    onClick={() => removeMember(member._id)}
                                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-rose-300 transition-colors hover:bg-rose-500/[0.08]"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                                    Remove access
                                  </button>
                                )}
                              </motion.div>
                            </>
                          )}
                        </AnimatePresence>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SpotlightCard>

      {/* Role reference strip */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {(["admin", "agent"] as const).map((role) => (
          <div
            key={role}
            className="rounded-xl border border-white/[0.06] bg-white/[0.015] px-4 py-3"
          >
            <StatusBadge tone={roleTone(role)} mono>
              <Shield className="h-3 w-3" strokeWidth={1.5} />
              {ROLE_INFO[role].label}
            </StatusBadge>
            <p className="mt-2 text-[11px] leading-relaxed text-zinc-500">{ROLE_INFO[role].desc}</p>
          </div>
        ))}
      </div>

      {/* Invite modal */}
      <AnimatePresence>
        {isInviteModalOpen && (
          <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/70 backdrop-blur-[6px]"
              onClick={() => setIsInviteModalOpen(false)}
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Invite new member"
              initial={{ opacity: 0, y: 14, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.98 }}
              transition={{ type: "spring", stiffness: 440, damping: 34 }}
              className="surface-elevated relative z-10 w-full max-w-md overflow-hidden rounded-2xl"
            >
              <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-4">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-indigo-400/25 bg-indigo-500/15">
                    <UserPlus className="h-4 w-4 text-indigo-300" strokeWidth={1.5} />
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold tracking-[-0.02em] text-white">
                      Invite new member
                    </h3>
                    <p className="font-mono text-[10px] text-zinc-500">signed email invitation</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsInviteModalOpen(false)}
                  aria-label="Close invite dialog"
                  className="rounded-lg p-1.5 text-zinc-500 transition-colors hover:bg-white/[0.05] hover:text-white"
                >
                  <X className="h-4 w-4" strokeWidth={1.5} />
                </button>
              </div>

              <form onSubmit={handleInvite} className="space-y-4 p-5">
                {inviteError && (
                  <div className="flex items-center gap-2 rounded-xl border border-rose-500/25 bg-rose-500/[0.07] px-3 py-2.5 text-xs text-rose-200">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
                    {inviteError}
                  </div>
                )}

                <div>
                  <label htmlFor="invite-email" className={labelClass}>
                    Email address
                  </label>
                  <input
                    id="invite-email"
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="colleague@company.com"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="invite-role" className={labelClass}>
                    Assign role
                  </label>
                  <select
                    id="invite-role"
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as RoleOption)}
                    className={cn(inputClass, "appearance-none bg-[#0b0c10]")}
                  >
                    <option value="agent">Agent — reply in Live Inbox &amp; review suggestions</option>
                    <option value="admin">Admin — full access including team</option>
                  </select>
                  <p className="mt-2 text-[11px] leading-relaxed text-zinc-500">
                    {ROLE_INFO[inviteRole].desc}
                  </p>
                </div>

                <div className="flex items-start gap-2 rounded-xl border border-indigo-500/20 bg-indigo-500/[0.05] p-3 text-[11px] leading-relaxed text-indigo-200/80">
                  <Mail className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-300" strokeWidth={1.5} />
                  <span>
                    An invitation email is sent from Agent-FAQ in your name, with replies routed to
                    your account email. They&apos;ll create a password, or sign in if they already
                    have an account.
                  </span>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setIsInviteModalOpen(false)}
                    className="rounded-full border border-white/[0.08] bg-white/[0.03] px-4 py-2 text-xs font-medium text-zinc-300 transition-colors hover:border-white/20 hover:text-white"
                  >
                    Cancel
                  </button>
                  <MagneticButton
                    type="submit"
                    size="sm"
                    disabled={isInviting || !inviteEmail}
                    pull={3}
                  >
                    {isInviting ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.5} />
                        Sending…
                      </>
                    ) : (
                      <>
                        <Mail className="h-3.5 w-3.5" strokeWidth={1.5} />
                        Send invite
                      </>
                    )}
                  </MagneticButton>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </DashboardPage>
  );
}
