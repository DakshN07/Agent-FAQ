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
import { MagneticButton } from "@/components/ui/MotionPrimitives";
import { inputClass, labelClass } from "@/components/dashboard/PageChrome";
import { cn } from "@/lib/utils";

function InviteContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams.get("token");

  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inviteData, setInviteData] = useState<{ email: string; organization: string } | null>(null);

  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (!token) {
      setError("No invitation token found in the URL.");
      setIsLoading(false);
      return;
    }

    // Decode the JWT payload (unsigned verification happens server-side on accept).
    // This only surfaces the invite details for display; validity is enforced by
    // the /api/auth/accept-invite endpoint using the server's JWT secret.
    try {
      const payloadBase64 = token.split(".")[1];
      if (!payloadBase64) {
        setError("This invitation link appears to be invalid.");
        setIsLoading(false);
        return;
      }
      const payload = JSON.parse(atob(payloadBase64.replace(/-/g, "+").replace(/_/g, "/")));
      if (!payload?.email || !payload?.organization) {
        setError("This invitation link appears to be invalid or has expired.");
        setIsLoading(false);
        return;
      }
      setInviteData({
        email: payload.email,
        organization: payload.organization,
      });
    } catch {
      setError("This invitation link appears to be invalid or has expired.");
    }

    setIsLoading(false);
  }, [token]);

  const handleAcceptInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setError(null);
    setIsSubmitting(true);

    try {
      await api.acceptInvite({ token, name, password });
      // Redirect to dashboard where the event will show in the user's scope.
      router.push("/dashboard");
    } catch (err: any) {
      setError(err?.message || "We could not accept this invitation. It may be expired or already used.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <AuthShell title="Checking your invitation" subtitle="Validating the signed invite link…">
        <div className="flex items-center justify-center py-10">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-400" strokeWidth={1.5} />
        </div>
      </AuthShell>
    );
  }

  if (error && !inviteData) {
    return (
      <AuthShell title="Invalid invitation" subtitle="This link can't be used to join a workspace.">
        <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-6 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-rose-500/25 bg-rose-500/10">
            <Shield className="h-5 w-5 text-rose-400" strokeWidth={1.5} />
          </span>
          <p className="mt-4 text-sm leading-relaxed text-zinc-400">{error}</p>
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

  return (
    <AuthShell
      title="You're invited"
      subtitle={
        <>
          You&apos;ve been invited to join{" "}
          <span className="font-medium text-indigo-300">{inviteData?.organization}</span>. Set up
          your account to start collaborating in the workspace.
        </>
      }
    >
      <div className="mb-5 flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.02] px-4 py-3.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-indigo-400/25 bg-indigo-500/15">
          <CheckCircle className="h-4 w-4 text-indigo-300" strokeWidth={1.5} />
        </span>
        <div className="min-w-0">
          <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500">
            Joining workspace
          </div>
          <div className="truncate text-sm font-medium text-white">
            {inviteData?.organization}
          </div>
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
              value={inviteData?.email || ""}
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
              placeholder="••••••••"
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

        <MagneticButton
          type="submit"
          disabled={isSubmitting || !name || !password}
          size="lg"
          className="mt-2 w-full"
          pull={4}
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
              Setting up your account…
            </>
          ) : (
            <>
              Accept invitation
              <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
            </>
          )}
        </MagneticButton>
      </form>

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
