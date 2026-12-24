"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import {
  CheckCircle,
  Shield,
  ArrowRight,
  Loader2,
  AlertCircle,
  Lock,
  User,
  Mail,
  Eye,
  EyeOff,
} from "lucide-react";
import { api } from "@/lib/api";
import AuthShell from "@/components/auth/AuthShell";
import PasswordSaveNote from "@/components/auth/PasswordSaveNote";
import { MagneticButton } from "@/components/ui/MotionPrimitives";
import { inputClass, labelClass } from "@/components/dashboard/PageChrome";
import { cn } from "@/lib/utils";

type InviteData = {
  email: string;
  organization: string;
  role?: string;
  inviterName?: string;
  inviterEmail?: string;
  hasAccount?: boolean;
  expiresAt?: number;
};

type AccountCheck = "idle" | "checking" | "needs_sign_in" | "mismatch" | "invalid";

function decodeInviteToken(token: string): any {
  const part = token.split(".")[1];
  if (!part) throw new Error("malformed");
  const base64 = part.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}

function roleLabel(role?: string) {
  return String(role || "").toLowerCase() === "admin" ? "Admin" : "Agent";
}

function InviteContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams.get("token");

  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inviteData, setInviteData] = useState<InviteData | null>(null);
  const [accountCheck, setAccountCheck] = useState<AccountCheck>("idle");

  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Decode the signed token only to render the invitation. Authorization is
  // always verified server-side when the invitation is accepted.
  useEffect(() => {
    setError(null);
    setInviteData(null);
    setAccountCheck("idle");

    if (!token) {
      setError("No invitation token found in the URL.");
      setIsLoading(false);
      return;
    }

    try {
      const payload = decodeInviteToken(token);
      if (!payload?.email || !payload?.organization || !payload?.eventId) {
        setError("This invitation link appears to be invalid.");
        setIsLoading(false);
        return;
      }
      if (payload.exp && payload.exp * 1000 <= Date.now()) {
        setError("This invitation link has expired. Ask the workspace admin to resend it.");
        setIsLoading(false);
        return;
      }

      const parsed: InviteData = {
        email: payload.email,
        organization: payload.organization,
        role: payload.role,
        inviterName: payload.inviterName,
        inviterEmail: payload.inviterEmail,
        hasAccount: Boolean(payload.hasAccount),
        expiresAt: payload.exp ? payload.exp * 1000 : undefined,
      };
      setInviteData(parsed);
      setAccountCheck(parsed.hasAccount ? "checking" : "idle");
    } catch {
      setError("This invitation link appears to be invalid or has expired.");
    }

    setIsLoading(false);
  }, [token]);

  // Existing accounts sign in and accept without creating a new password.
  useEffect(() => {
    if (!token || !inviteData?.hasAccount) return;
    let cancelled = false;

    const acceptForExistingAccount = async () => {
      setAccountCheck("checking");
      setError(null);

      const hasSession = await api.restoreSession();
      if (cancelled) return;

      if (!hasSession) {
        setAccountCheck("needs_sign_in");
        return;
      }

      try {
        await api.acceptInviteExisting(token);
        if (cancelled) return;
        router.push("/dashboard");
      } catch (err: any) {
        if (cancelled) return;
        const message = err?.message || "We could not accept this invitation right now.";
        if (/invitation was sent to/i.test(message)) {
          setError(message);
          setAccountCheck("mismatch");
        } else if (/expired invitation|no pending invitation|malformed/i.test(message)) {
          setError(message);
          setAccountCheck("invalid");
        } else {
          setError(null);
          setAccountCheck("needs_sign_in");
        }
      }
    };

    acceptForExistingAccount();
    return () => {
      cancelled = true;
    };
  }, [token, inviteData?.hasAccount, router]);

  const goToSignIn = () => {
    if (!token) return;
    const next = `/invite?token=${encodeURIComponent(token)}`;
    router.push(`/login?next=${encodeURIComponent(next)}`);
  };

  const handleSignOutAndSwitch = async () => {
    setIsSigningOut(true);
    try {
      await api.logout();
    } catch {
      /* local token is cleared even if the network call fails */
    } finally {
      setIsSigningOut(false);
      goToSignIn();
    }
  };

  const handleAcceptInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setError(null);
    setIsSubmitting(true);

    try {
      await api.acceptInvite({ token, name, password });
      // api.acceptInvite selects the joined event as the active workspace.
      router.push("/dashboard");
    } catch (err: any) {
      const message = err?.message || "We could not accept this invitation. It may be expired or already used.";
      if (/already exists for this email/i.test(message) && inviteData) {
        // A new account was created elsewhere after this invite was sent.
        setError(null);
        setInviteData({ ...inviteData, hasAccount: true });
        setAccountCheck("checking");
      } else {
        setError(message);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading || (inviteData?.hasAccount && accountCheck === "checking")) {
    return (
      <AuthShell
        title="Checking your invitation"
        subtitle={
          inviteData?.hasAccount
            ? "Matching this invitation with your signed-in account."
            : "Validating the signed invite link."
        }
      >
        <div className="flex items-center justify-center py-10">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-400" strokeWidth={1.5} />
        </div>
      </AuthShell>
    );
  }

  if (!inviteData || accountCheck === "invalid") {
    return (
      <AuthShell title="Invalid invitation" subtitle="This link can't be used to join a workspace.">
        <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-6 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-rose-500/25 bg-rose-500/10">
            <Shield className="h-5 w-5 text-rose-400" strokeWidth={1.5} />
          </span>
          <p className="mt-4 text-sm leading-relaxed text-zinc-400">
            {error || "This invitation link appears to be invalid or has expired."}
          </p>
          <MagneticButton
            type="button"
            variant="secondary"
            size="sm"
            className="mt-5"
            onClick={() => router.push("/")}
            pull={3}
          >
            Go to homepage
          </MagneticButton>
        </div>
      </AuthShell>
    );
  }

  const inviter = inviteData.inviterName?.trim();
  const role = roleLabel(inviteData.role);

  return (
    <AuthShell
      title="You're invited"
      subtitle={
        <>
          {inviter ? (
            <>
              <span className="font-medium text-zinc-200">{inviter}</span> invited you to join{" "}
            </>
          ) : (
            <>You&apos;ve been invited to join </>
          )}
          <span className="font-medium text-indigo-300">{inviteData.organization}</span>
          {inviteData.hasAccount
            ? "."
            : ". Set up your account to start collaborating in the workspace."}
        </>
      }
    >
      <div className="mb-5 rounded-2xl border border-white/[0.07] bg-white/[0.02] px-4 py-3.5">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-indigo-400/25 bg-indigo-500/15">
            <CheckCircle className="h-4 w-4 text-indigo-300" strokeWidth={1.5} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500">
              {inviter ? `${inviter} invited you` : "Joining workspace"}
            </div>
            <div className="truncate text-sm font-medium text-white">
              {inviteData.organization}
            </div>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/[0.05] pt-3">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/20 bg-indigo-500/10 px-2.5 py-1 text-[10px] font-medium text-indigo-200">
            <Shield className="h-3 w-3" strokeWidth={1.5} />
            {role} access
          </span>
          <span className="inline-flex min-w-0 items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.02] px-2.5 py-1 font-mono text-[10px] text-zinc-400">
            <Mail className="h-3 w-3 shrink-0" strokeWidth={1.5} />
            <span className="truncate">{inviteData.email}</span>
          </span>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/[0.07] px-3.5 py-3 text-xs leading-relaxed text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" strokeWidth={1.5} />
          <span>{error}</span>
        </div>
      )}

      {inviteData.hasAccount ? (
        accountCheck === "mismatch" ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-amber-500/20 bg-amber-500/[0.05] p-4">
              <h3 className="text-sm font-semibold tracking-[-0.02em] text-amber-100">
                This invite belongs to a different account
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                Sign out, then sign in with{" "}
                <span className="font-medium text-zinc-200">{inviteData.email}</span> to accept it.
              </p>
            </div>
            <MagneticButton
              type="button"
              size="lg"
              className="w-full"
              disabled={isSigningOut}
              onClick={handleSignOutAndSwitch}
              pull={4}
            >
              {isSigningOut ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
                  Signing out.
                </>
              ) : (
                <>
                  Sign out &amp; use invited email
                  <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
                </>
              )}
            </MagneticButton>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-2xl border border-indigo-500/20 bg-indigo-500/[0.05] p-4">
              <h3 className="text-sm font-semibold tracking-[-0.02em] text-indigo-100">
                You already have an account
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                Sign in with{" "}
                <span className="font-medium text-zinc-200">{inviteData.email}</span> to accept
                this invitation and open the workspace. No new account is needed.
              </p>
            </div>
            <MagneticButton
              type="button"
              size="lg"
              className="w-full"
              onClick={goToSignIn}
              pull={4}
            >
              Sign in to accept
              <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
            </MagneticButton>
          </div>
        )
      ) : (
        <form onSubmit={handleAcceptInvite} className="space-y-4">
          <div>
            <label htmlFor="invite-email" className={labelClass}>
              Email address
            </label>
            <div className="relative">
              <Mail
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600"
                strokeWidth={1.5}
              />
              <input
                id="invite-email"
                type="email"
                value={inviteData.email}
                disabled
                className={cn(inputClass, "cursor-not-allowed py-2.5 pl-10 pr-10 text-zinc-400")}
              />
              <Shield
                className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-500"
                strokeWidth={1.5}
              />
            </div>
          </div>

          <div>
            <label htmlFor="invite-name" className={labelClass}>
              Your full name
            </label>
            <div className="relative">
              <User
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600"
                strokeWidth={1.5}
              />
              <input
                id="invite-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="John Doe"
                autoComplete="name"
                className={cn(inputClass, "py-2.5 pl-10")}
              />
            </div>
          </div>

          <div>
            <label htmlFor="invite-password" className={labelClass}>
              Create password
            </label>
            <div className="relative">
              <Lock
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600"
                strokeWidth={1.5}
              />
              <input
                id="invite-password"
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                autoComplete="new-password"
                className={cn(inputClass, "py-2.5 pl-10 pr-10")}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-zinc-500 transition-colors hover:text-zinc-200"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" strokeWidth={1.5} />
                ) : (
                  <Eye className="h-4 w-4" strokeWidth={1.5} />
                )}
              </button>
            </div>
            <p className="mt-2 text-[11px] text-zinc-500">Must be at least 8 characters long.</p>
          </div>

          <PasswordSaveNote />

          <MagneticButton
            type="submit"
            disabled={isSubmitting || !name.trim() || !password}
            size="lg"
            className="mt-2 w-full"
            pull={4}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
                Setting up your account.
              </>
            ) : (
              <>
                Accept invitation
                <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
              </>
            )}
          </MagneticButton>
        </form>
      )}

      <p className="mt-6 text-center text-[11px] leading-relaxed text-zinc-600">
        By accepting this invitation, you agree to our Terms of Service and Privacy Policy.
      </p>
    </AuthShell>
  );
}

export default function InvitePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#050507]">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-400" strokeWidth={1.5} />
        </div>
      }
    >
      <InviteContent />
    </Suspense>
  );
}
