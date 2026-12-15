"use client";

import React, { useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";
import { CHANNEL_META } from "@/components/ui/StatusBadge";

/* ==========================================================================
   PlatformBarChart — vertical bars with hover crosshair + glass tooltip
   ========================================================================== */

const PLATFORMS = [
  { key: "discord", label: "Discord" },
  { key: "slack", label: "Slack" },
  { key: "telegram", label: "Telegram" },
  { key: "web", label: "Web" },
] as const;

export function PlatformBarChart({
  perPlatform,
  height = 220,
}: {
  perPlatform: Record<string, number> | undefined;
  height?: number;
}) {
  const shouldReduceMotion = useReducedMotion();
  const [hovered, setHovered] = useState<number | null>(null);

  const values = PLATFORMS.map((p) => ({
    ...p,
    value: Number(perPlatform?.[p.key] ?? 0),
    meta: CHANNEL_META[p.key],
  }));
  const max = Math.max(1, ...values.map((v) => v.value));
  const total = values.reduce((sum, v) => sum + v.value, 0);

  return (
    <div>
      <div className="relative w-full" style={{ height }}>
        {/* horizontal grid lines */}
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-between">
          {[1, 0.75, 0.5, 0.25, 0].map((t) => (
            <div key={t} className="flex items-center gap-2">
              <span className="w-6 shrink-0 text-right font-mono text-[9px] text-zinc-700">
                {Math.round(max * t)}
              </span>
              <span className="h-px flex-1 bg-white/[0.05]" />
            </div>
          ))}
        </div>

        {/* bars */}
        <div className="absolute inset-y-0 left-8 right-2 flex items-end justify-around gap-3 sm:gap-6">
          {values.map((v, i) => {
            const pct = (v.value / max) * 100;
            const isHovered = hovered === i;
            return (
              <div
                key={v.key}
                className="group relative flex h-full flex-1 flex-col items-center justify-end"
                onMouseEnter={() => setHovered(i)}
                onMouseLeave={() => setHovered(null)}
              >
                {/* Vertical crosshair */}
                <div
                  className={cn(
                    "pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 transition-opacity duration-150",
                    isHovered ? "opacity-100" : "opacity-0"
                  )}
                  style={{
                    background: `linear-gradient(to bottom, transparent, ${v.meta.hex}88, transparent)`,
                  }}
                />

                {/* Tooltip */}
                {isHovered && (
                  <div className="pointer-events-none absolute bottom-[calc(var(--bar-h)+14px)] left-1/2 z-20 -translate-x-1/2">
                    <div className="surface-elevated whitespace-nowrap rounded-xl px-3 py-2">
                      <div className="flex items-center gap-1.5">
                        <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: v.meta.hex }} />
                        <span className="text-[11px] font-medium text-white">{v.label}</span>
                      </div>
                      <div className="mt-1 flex items-baseline gap-1.5 font-mono">
                        <span className="text-sm font-semibold text-white tnum">{v.value.toLocaleString()}</span>
                        <span className="text-[10px] text-zinc-500">
                          queries · {total > 0 ? Math.round((v.value / total) * 100) : 0}%
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                <motion.div
                  initial={shouldReduceMotion ? false : { height: 0 }}
                  animate={{ height: `${Math.max(v.value > 0 ? 4 : 0, pct)}%` }}
                  transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1], delay: i * 0.05 }}
                  style={{
                    background: `linear-gradient(180deg, ${v.meta.hex} 0%, ${v.meta.hex}33 100%)`,
                    boxShadow: isHovered ? `0 0 28px -4px ${v.meta.hex}99` : undefined,
                    ["--bar-h" as string]: `${Math.max(v.value > 0 ? 4 : 0, pct)}%`,
                  }}
                  className={cn(
                    "relative w-full max-w-[46px] rounded-t-md transition-[filter,box-shadow] duration-200",
                    isHovered ? "brightness-110" : "brightness-[0.82]"
                  )}
                >
                  <span
                    className="absolute inset-x-0 top-0 h-[2px] rounded-full"
                    style={{ backgroundColor: v.meta.hex }}
                  />
                </motion.div>
              </div>
            );
          })}
        </div>
      </div>

      {/* X axis labels */}
      <div className="mt-2 flex justify-around gap-3 pl-8 pr-2 sm:gap-6">
        {values.map((v) => (
          <div key={v.key} className="flex flex-1 items-center justify-center gap-1.5">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: v.meta.hex }} />
            <span className="truncate text-[11px] text-zinc-400">{v.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ==========================================================================
   ResolutionDonut — matched vs unmatched with hover tooltips
   ========================================================================== */

export function ResolutionDonut({
  matched,
  unmatched,
}: {
  matched: number;
  unmatched: number;
}) {
  const shouldReduceMotion = useReducedMotion();
  const [hovered, setHovered] = useState<"matched" | "unmatched" | null>(null);
  const total = matched + unmatched;
  const resolvedPct = total > 0 ? Math.round((matched / total) * 100) : 0;

  const size = 168;
  const stroke = 14;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;

  const matchedLen = total > 0 ? (matched / total) * circumference : 0;
  const unmatchedLen = total > 0 ? (unmatched / total) * circumference : 0;

  const segments = [
    {
      key: "matched" as const,
      label: "Auto-resolved",
      value: matched,
      len: matchedLen,
      offset: 0,
      color: "#10B981",
    },
    {
      key: "unmatched" as const,
      label: "Escalated to human",
      value: unmatched,
      len: unmatchedLen,
      offset: matchedLen,
      color: "#F59E0B",
    },
  ];

  const active = segments.find((s) => s.key === hovered);

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center sm:gap-7">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="rgba(255,255,255,0.06)"
            strokeWidth={stroke}
          />
          {segments.map((seg) => {
            if (seg.len <= 0) return null;
            const isActive = hovered === seg.key;
            const dimmed = hovered !== null && !isActive;
            return (
              <motion.circle
                key={seg.key}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth={isActive ? stroke + 3 : stroke}
                strokeLinecap="butt"
                strokeDasharray={`${seg.len} ${circumference - seg.len}`}
                strokeDashoffset={-seg.offset}
                initial={shouldReduceMotion ? false : { strokeDasharray: `0 ${circumference}` }}
                animate={{
                  strokeDasharray: `${seg.len} ${circumference - seg.len}`,
                  opacity: dimmed ? 0.35 : 1,
                }}
                transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
                onMouseEnter={() => setHovered(seg.key)}
                onMouseLeave={() => setHovered(null)}
                className="cursor-pointer transition-opacity"
              />
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="tnum text-[1.8rem] font-semibold leading-none tracking-[-0.03em] text-white">
            {total > 0 ? `${resolvedPct}%` : "—"}
          </span>
          <span className="mt-1 font-mono text-[9px] uppercase tracking-[0.14em] text-zinc-500">
            auto-resolved
          </span>
        </div>
      </div>

      <div className="w-full space-y-2">
        {segments.map((seg) => {
          const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0;
          return (
            <div
              key={seg.key}
              onMouseEnter={() => setHovered(seg.key)}
              onMouseLeave={() => setHovered(null)}
              className={cn(
                "flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 transition-colors",
                hovered === seg.key
                  ? "border-white/[0.14] bg-white/[0.05]"
                  : "border-white/[0.06] bg-white/[0.02]"
              )}
            >
              <span className="flex items-center gap-2 text-xs text-zinc-300">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: seg.color }} />
                {seg.label}
              </span>
              <span className="tnum font-mono text-xs text-zinc-200">
                {seg.value.toLocaleString()}
                <span className="ml-1.5 text-[10px] text-zinc-500">{pct}%</span>
              </span>
            </div>
          );
        })}
        <div className="rounded-xl border border-white/[0.06] bg-black/20 px-3 py-2 font-mono text-[10px] text-zinc-500">
          {active
            ? `${active.label}: ${active.value.toLocaleString()} of ${total.toLocaleString()} queries`
            : total > 0
              ? `${total.toLocaleString()} total classified queries`
              : "No queries recorded for this event yet"}
        </div>
      </div>
    </div>
  );
}

/* ==========================================================================
   MiniSparkline — compact area sparkline for KPI cards
   ========================================================================== */

export function MiniSparkline({
  values,
  color = "#818CF8",
  height = 36,
}: {
  values: number[];
  color?: string;
  height?: number;
}) {
  const shouldReduceMotion = useReducedMotion();
  const id = React.useId();
  const points = useMemo(() => {
    if (!values || values.length === 0) return null;
    const series = values.length === 1 ? [values[0], values[0]] : values;
    const max = Math.max(...series);
    const min = Math.min(...series);
    const range = max - min || 1;
    const w = 120;
    const h = height;
    const pad = 3;
    const pts = series.map((v, i) => {
      const x = (i / (series.length - 1)) * w;
      const y = pad + (1 - (v - min) / range) * (h - pad * 2);
      return [x, y] as const;
    });
    const line = pts.map(([x, y], i) => `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
    const area = `${line} L ${w} ${h} L 0 ${h} Z`;
    return { line, area, w, h };
  }, [values, height]);

  if (!points) {
    return (
      <div className="flex h-9 items-end gap-[3px]" aria-hidden>
        {[30, 48, 38, 62, 52, 74, 66].map((h, i) => (
          <span
            key={i}
            className="w-1.5 rounded-sm bg-white/[0.06]"
            style={{ height: `${h}%` }}
          />
        ))}
      </div>
    );
  }

  return (
    <svg
      viewBox={`0 0 ${points.w} ${points.h}`}
      className="h-9 w-full max-w-[130px] overflow-visible"
      fill="none"
      aria-hidden
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <motion.path
        d={points.area}
        fill={`url(#${id})`}
        initial={shouldReduceMotion ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.6 }}
      />
      <motion.path
        d={points.line}
        stroke={color}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={shouldReduceMotion ? false : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.9, ease: "easeOut" }}
      />
    </svg>
  );
}
