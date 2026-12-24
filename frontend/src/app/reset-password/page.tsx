"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams, redirect } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  AlertCircle,
  CheckCircle,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Shield,
} from "lucide-react";
import { api } from "@/lib/api";
import { passwordResetEnabled } from "@/lib/features";
import AuthShell from "@/components/auth/AuthShell";
import { MagneticButton } from "@/components/ui/MotionPrimitives";

function ResetPasswordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token");

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setError(null);

    if (password.length < 8) {
      setError("Your new password must be at least 8 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setError("The passwords you entered don't match.");
      return;
    }

    setIsSubmitting(true);
    try {
      await api.resetPassword({ token, password });
      setDone(true);
    } catch (err: any) {
      setError(
        err?.message ||
          "We could not reset your password. The link may be expired or already used."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!token) {
    return (
      <AuthShell
        title="Reset link missing"
        subtitle="This page needs the secure token from your reset email."
      >
        <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-6 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-rose-500/25 bg-rose-500/10">
            <Shield className="h-5 w-5 text-rose-400" strokeWidth={1.5} />
          </span>
          <p className="mt-4 text-sm leading-relaxed text-zinc-400">
            Open the reset link from your email again, or request a fresh one.
          </p>
          <MagneticButton
            type="button"
            size="sm"
            className="mt-5"
            onClick={() => router.push("/forgot-password")}
            pull={3}
          >
            Request a new link
          </MagneticButton>
        </div>
        <div className="mt-6 text-center text-xs text-zinc-500">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 font-medium text-indigo-300 transition-colors hover:text-indigo-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
            Back to sign in
          </Link>
        </div>
      </AuthShell>
    );
  }

  if (done) {
    return (
      <AuthShell
        title="Password updated"
        subtitle="Your password has been changed and every existing session has been signed out."
      >
        <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.05] p-5 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-400/25 bg-emerald-500/15">
            <CheckCircle className="h-5 w-5 text-emerald-300" strokeWidth={1.5} />
          </span>
          <p className="mt-4 text-xs leading-relaxed text-zinc-400">
            Sign in with your new password to reopen your workspace.
          </p>
        </div>
        <MagneticButton
          type="button"
          size="lg"
          className="mt-5 w-full"
          onClick={() => router.push("/login?reset=1")}
          pull={4}
        >
          Sign in with new password
          <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
        </MagneticButton>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Choose a new password"
      subtitle="Pick something you haven't used before. For security, all existing sessions will be signed out."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/[0.07] px-3.5 py-3 text-xs leading-relaxed text-rose-200"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" strokeWidth={1.5} />
            <span>{error}</span>
          </div>
        )}

        <div>
          <label htmlFor="reset-password" className="mb-1.5 block text-xs font-medium text-zinc-300">
            New password
          </label>
          <div className="relative">
            <Lock
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600"
              strokeWidth={1.5}
            />
            <input
              id="reset-password"
              type={showPassword ? "text" : "password"}
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
              className="w-full rounded-xl border border-white/[0.08] bg-white/[0.025] py-2.5 pl-10 pr-10 text-sm text-white placeholder:text-zinc-600 transition-colors focus:border-indigo-400/50 focus:bg-white/[0.04] focus:outline-none"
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
        </div>

        <div>
          <label
            htmlFor="reset-confirm-password"
            className="mb-1.5 block text-xs font-medium text-zinc-300"
          >
            Confirm new password
          </label>
          <div className="relative">
            <Shield
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600"
              strokeWidth={1.5}
            />
            <input
              id="reset-confirm-password"
              type={showPassword ? "text" : "password"}
              required
              minLength={8}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repeat your new password"
              className="w-full rounded-xl border border-white/[0.08] bg-white/[0.025] py-2.5 pl-10 pr-3 text-sm text-white placeholder:text-zinc-600 transition-colors focus:border-indigo-400/50 focus:bg-white/[0.04] focus:outline-none"
            />
          </div>
        </div>

        <MagneticButton
          type="submit"
          disabled={isSubmitting || !password || !confirmPassword}
          size="lg"
          className="mt-2 w-full"
          pull={4}
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
              Updating password.
            </>
          ) : (
            <>
              Update password
              <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
            </>
          )}
        </MagneticButton>
      </form>

      <div className="mt-6 flex items-center justify-between gap-3 text-xs text-zinc-500">
        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 font-medium text-indigo-300 transition-colors hover:text-indigo-200"
        >
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
          Back to sign in
        </Link>
        <Link
          href="/forgot-password"
          className="transition-colors hover:text-zinc-300"
        >
          Request a new link
        </Link>
      </div>
    </AuthShell>
  );
}

export default function ResetPasswordPage() {
  if (!passwordResetEnabled) redirect("/login");
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#050507]">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-400" strokeWidth={1.5} />
        </div>
      }
    >
      <ResetPasswordContent />
    </Suspense>
  );
}
