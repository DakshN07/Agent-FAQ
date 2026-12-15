"use client";

import Link from "next/link";
import { Mail, ArrowRight, ShieldCheck, Sparkles } from "lucide-react";
import AuthShell from "@/components/auth/AuthShell";
import { MagneticButton } from "@/components/ui/MotionPrimitives";

export default function RegisterMemberPage() {
  return (
    <AuthShell
      title="You were invited to a team"
      subtitle="Team members join an organization through a secure invite link sent to their email. If you received an invitation email, open the link it contains to create your account and join."
    >
      <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-indigo-400/25 bg-indigo-500/15">
            <Mail className="h-4 w-4 text-indigo-300" strokeWidth={1.5} />
          </span>
          <div>
            <div className="text-sm font-medium text-white">Check your inbox</div>
            <p className="mt-0.5 text-[12px] leading-relaxed text-zinc-500">
              Your admin sent a signed invitation link that expires for safety.
            </p>
          </div>
        </div>
      </div>

      <div className="mt-5 flex flex-col gap-3">
        <MagneticButton
          href="/invite"
          size="lg"
          className="w-full"
          pull={4}
        >
          Continue with my invite link
          <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
        </MagneticButton>
        <Link
          href="/login"
          className="flex w-full items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-sm font-medium text-zinc-300 transition-colors hover:border-white/20 hover:text-white"
        >
          I already have an account — Sign in
        </Link>
      </div>

      <div className="mt-6 space-y-2 text-center text-xs text-zinc-500">
        <p>
          Want to create an organization instead?{" "}
          <Link
            href="/register/org"
            className="font-medium text-indigo-300 transition-colors hover:text-indigo-200"
          >
            Register an organization
          </Link>
        </p>
        <p className="flex items-center justify-center gap-1.5 text-[11px] text-zinc-600">
          <Sparkles className="h-3 w-3 text-indigo-300" strokeWidth={1.5} />
          Invite codes are issued by your organization&apos;s admin.
        </p>
      </div>

      <div className="mt-6 flex items-center justify-center gap-1.5 border-t border-white/[0.06] pt-5 font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-600">
        <ShieldCheck className="h-3 w-3 text-emerald-400" strokeWidth={1.5} />
        Signed invite · server-verified
      </div>
    </AuthShell>
  );
}
