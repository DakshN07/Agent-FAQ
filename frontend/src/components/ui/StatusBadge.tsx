import React from "react";
import { cn } from "@/lib/utils";

export type StatusTone = "success" | "warning" | "danger" | "info" | "brand" | "neutral";

const TONE_CLASSES: Record<StatusTone, string> = {
  success: "bg-emerald-500/[0.09] text-emerald-400 border-emerald-500/20",
  warning: "bg-amber-500/[0.09] text-amber-400 border-amber-500/20",
  danger: "bg-rose-500/[0.09] text-rose-400 border-rose-500/20",
  info: "bg-sky-500/[0.09] text-sky-400 border-sky-500/20",
  brand: "bg-indigo-500/[0.11] text-indigo-300 border-indigo-500/25",
  neutral: "bg-white/[0.04] text-zinc-400 border-white/[0.08]",
};

const DOT_CLASSES: Record<StatusTone, string> = {
  success: "bg-emerald-400",
  warning: "bg-amber-400",
  danger: "bg-rose-400",
  info: "bg-sky-400",
  brand: "bg-indigo-400",
  neutral: "bg-zinc-500",
};

export function StatusBadge({
  tone = "neutral",
  children,
  dot = false,
  pulse = false,
  mono = false,
  className,
}: {
  tone?: StatusTone;
  children: React.ReactNode;
  dot?: boolean;
  pulse?: boolean;
  mono?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-medium leading-4 whitespace-nowrap",
        mono && "font-mono uppercase tracking-[0.1em]",
        TONE_CLASSES[tone],
        className
      )}
    >
      {dot && (
        <span className={cn("relative inline-flex h-1.5 w-1.5 rounded-full", DOT_CLASSES[tone], pulse && "live-ring")} />
      )}
      {children}
    </span>
  );
}

/* Channel identity helpers shared across inbox, integrations and analytics */

export const CHANNEL_META: Record<
  string,
  { label: string; color: string; bg: string; border: string; hex: string }
> = {
  discord: {
    label: "Discord",
    color: "text-[#8b95ff]",
    bg: "bg-[#5865F2]/10",
    border: "border-[#5865F2]/25",
    hex: "#5865F2",
  },
  slack: {
    label: "Slack",
    color: "text-[#ff6b93]",
    bg: "bg-[#E01E5A]/10",
    border: "border-[#E01E5A]/25",
    hex: "#E01E5A",
  },
  telegram: {
    label: "Telegram",
    color: "text-[#5cc6f5]",
    bg: "bg-[#26A5E4]/10",
    border: "border-[#26A5E4]/25",
    hex: "#26A5E4",
  },
  web: {
    label: "Web",
    color: "text-emerald-400",
    bg: "bg-emerald-500/10",
    border: "border-emerald-500/25",
    hex: "#10B981",
  },
};

export function normalizeChannel(input?: string | null): keyof typeof CHANNEL_META {
  const v = (input || "").toLowerCase();
  if (v.includes("discord")) return "discord";
  if (v.includes("slack")) return "slack";
  if (v.includes("telegram")) return "telegram";
  return "web";
}

export default StatusBadge;
