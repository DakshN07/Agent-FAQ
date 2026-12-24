"use client";

import Link from "next/link";
import { redirect } from "next/navigation";
import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  AlertCircle,
  Check,
  Loader2,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { api } from "@/lib/api";
import { passwordResetEnabled } from "@/lib/features";
import AuthShell from "@/components/auth/AuthShell";
import { MagneticButton } from "@/components/ui/MotionPrimitives";

function ForgotPasswordContent() {
  const [email, setEmail] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = email.trim();
    if (!target) return;

    setError(null);
    setIsLoading(true);
    try {
      await api.forgotPassword(target);
      setSentTo(target);
    } catch (err: any) {
      setError(
        err?.message || "We could not send the reset email right now. Please try again in a moment."
      );
    } finally {
      setIsLoading(false);
    }
  };

  if (sentTo) {
    return (
      <AuthShell
        title="Check your inbox"
        subtitle={
          <>
            If an account exists for{" "}
            <span className="font-medium text-indigo-300">{sentTo}</span>, a password reset link
            is on its way.
          </>
        }
      >
        <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.05] p-5 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-400/25 bg-emerald-500/15">
            <Check className="h-5 w-5 text-emerald-300" strokeWidth={2} />
          </span>
          <h2 className="mt-4 text-sm font-semibold tracking-[-0.02em] text-white">
            Reset link sent
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-zinc-400">
            The link expires in <span className="text-zinc-200">30 minutes</span> and can only be
            used once. Check spam or promotions if you don&apos;t see it within a minute.
          </p>
        </div>

        <MagneticButton
          type="button"
          size="lg"
          className="mt-5 w-full"
          onClick={() => {
            setSentTo(null);
            setError(null);
          }}
          pull={4}
        >
          <Mail className="h-4 w-4" strokeWidth={1.5} />
          Use a different email
        </MagneticButton>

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

  return (
    <AuthShell
      title="Forgot your password?"
      subtitle="Enter the email address on your account and we'll send a secure link to choose a new password."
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
          <label htmlFor="forgot-email" className="mb-1.5 block text-xs font-medium text-zinc-300">
            Work email
          </label>
          <div className="relative">
            <Mail
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600"
              strokeWidth={1.5}
            />
            <input
              id="forgot-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
              className="w-full rounded-xl border border-white/[0.08] bg-white/[0.025] py-2.5 pl-10 pr-3 text-sm text-white placeholder:text-zinc-600 transition-colors focus:border-indigo-400/50 focus:bg-white/[0.04] focus:outline-none"
            />
          </div>
        </div>

        <MagneticButton
          type="submit"
          disabled={isLoading || !email.trim()}
          size="lg"
          className="mt-2 w-full"
          pull={4}
        >
          {isLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
              Sending reset link.
            </>
          ) : (
            <>
              Send reset link
              <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
            </>
          )}
        </MagneticButton>
      </form>

      <div className="mt-5 flex items-start gap-2 rounded-xl border border-white/[0.06] bg-white/[0.015] px-3.5 py-3 text-[11px] leading-relaxed text-zinc-500">
        <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" strokeWidth={1.5} />
        For your security, we&apos;ll never tell anyone whether an email is registered. Resetting
        your password signs out every existing session.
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

export default function ForgotPasswordPage() {
  if (!passwordResetEnabled) redirect("/login");
  return <ForgotPasswordContent />;
}
