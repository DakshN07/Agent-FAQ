"use client";

import React from "react";
import { AlertCircle, Loader2, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";

export function DashboardPage({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8", className)}>
      {children}
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div className="min-w-0">
        {eyebrow && (
          <div className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-indigo-300">
            {eyebrow}
          </div>
        )}
        <h1 className="text-[1.65rem] font-semibold leading-tight tracking-[-0.035em] text-white sm:text-[1.9rem]">
          {title}
        </h1>
        {description && (
          <p className="mt-1.5 max-w-2xl text-[13px] leading-relaxed text-zinc-400">{description}</p>
        )}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function LoadingState({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2.5 py-24 text-sm text-zinc-500">
      <Loader2 className="h-4 w-4 animate-spin text-indigo-400" strokeWidth={1.5} />
      {label}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="surface flex flex-col items-center justify-center rounded-2xl px-6 py-14 text-center">
      <span className="flex h-10 w-10 items-center justify-center rounded-full border border-rose-500/25 bg-rose-500/10">
        <AlertCircle className="h-4 w-4 text-rose-400" strokeWidth={1.5} />
      </span>
      <p className="mt-3 max-w-md text-sm text-zinc-300">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-white/[0.09] bg-white/[0.04] px-3.5 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-white/20 hover:bg-white/[0.07]"
        >
          <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} />
          Retry
        </button>
      )}
    </div>
  );
}

export function NoEventState({ onAction }: { onAction?: () => void }) {
  return (
    <div className="surface flex flex-col items-center justify-center rounded-2xl px-6 py-16 text-center">
      <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-600">Workspace</div>
      <h3 className="mt-2 text-base font-semibold tracking-[-0.02em] text-white">No event selected yet</h3>
      <p className="mt-1.5 max-w-sm text-[13px] leading-relaxed text-zinc-400">
        Create an event workspace or pick one from the switcher in the top bar to see data here.
      </p>
      <a
        href="/dashboard/events/create"
        onClick={onAction}
        className="mt-5 inline-flex items-center gap-2 rounded-full bg-gradient-to-b from-indigo-500 to-indigo-600 px-4 py-2 text-xs font-medium text-white shadow-[inset_0_1px_0_0_rgba(255,255,255,0.18),0_8px_24px_-8px_rgba(99,102,241,0.7)] transition-all hover:from-indigo-400 hover:to-indigo-500"
      >
        Create an event
      </a>
    </div>
  );
}

export function SectionLabel({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between">
      <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500">{children}</div>
      {right}
    </div>
  );
}

export const inputClass =
  "w-full rounded-xl border border-white/[0.08] bg-white/[0.025] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 transition-colors focus:border-indigo-400/50 focus:bg-white/[0.04] focus:outline-none";

export const labelClass = "mb-1.5 block text-xs font-medium text-zinc-300";
