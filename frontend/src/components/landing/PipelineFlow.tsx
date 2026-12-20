"use client";

import React, { useEffect, useState } from "react";
import {
  MessageSquare,
  ShieldCheck,
  Database,
  Bot,
  Users,
  RefreshCw,
  GitBranch,
} from "lucide-react";
import { cn } from "@/lib/utils";

type Branch = "auto" | "review";

const NODES = [
  {
    id: "channel",
    label: "Channel Message",
    sub: "Discord · Telegram live · Slack & Web coming soon",
    x: 20,
    y: 176,
    w: 190,
    h: 88,
    icon: MessageSquare,
  },
  {
    id: "moderation",
    label: "Moderation",
    sub: "Spam · toxic · injection screen",
    x: 270,
    y: 176,
    w: 170,
    h: 88,
    icon: ShieldCheck,
  },
  {
    id: "qdrant",
    label: "Qdrant Vector Search",
    sub: "Top-k semantic retrieval",
    x: 500,
    y: 176,
    w: 200,
    h: 88,
    icon: Database,
  },
  {
    id: "auto",
    label: "Auto-Answer",
    sub: "Similarity ≥ 0.85",
    x: 760,
    y: 60,
    w: 240,
    h: 88,
    icon: Bot,
  },
  {
    id: "review",
    label: "Human Review Queue",
    sub: "Live Inbox · SSE",
    x: 760,
    y: 292,
    w: 240,
    h: 88,
    icon: Users,
  },
  {
    id: "sync",
    label: "Knowledge Base Auto-Sync",
    sub: "Approved reply → new FAQ",
    x: 1060,
    y: 292,
    w: 240,
    h: 88,
    icon: RefreshCw,
  },
] as const;

const VB_W = 1320;
const VB_H = 440;

export default function PipelineFlow() {
  const [branch, setBranch] = useState<Branch>("auto");
  const [manual, setManual] = useState(false);

  useEffect(() => {
    if (manual) return;
    const t = window.setInterval(() => {
      setBranch((b) => (b === "auto" ? "review" : "auto"));
    }, 5200);
    return () => window.clearInterval(t);
  }, [manual]);

  const pct = (v: number, total: number) => `${(v / total) * 100}%`;

  return (
    <div className="w-full">
      {/* Branch selector */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500">
          <GitBranch className="h-3.5 w-3.5" strokeWidth={1.5} />
          Routing branches
        </div>
        <div className="flex items-center gap-1 rounded-full border border-white/[0.07] bg-white/[0.025] p-1">
          {(
            [
              { key: "auto", label: "Auto-Answer", dot: "bg-emerald-400" },
              { key: "review", label: "Human Review → Auto-Sync", dot: "bg-amber-400" },
            ] as const
          ).map((b) => (
            <button
              key={b.key}
              type="button"
              onClick={() => {
                setManual(true);
                setBranch(b.key);
              }}
              className={cn(
                "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-medium transition-colors",
                branch === b.key
                  ? "bg-white/[0.08] text-white"
                  : "text-zinc-500 hover:text-zinc-300"
              )}
            >
              <span className={cn("h-1.5 w-1.5 rounded-full", b.dot)} />
              {b.label}
            </button>
          ))}
        </div>
      </div>

      {/* Desktop graph */}
      <div className="relative hidden w-full lg:block" style={{ aspectRatio: `${VB_W} / ${VB_H}` }}>
        <svg
          viewBox={`0 0 ${VB_W} ${VB_H}`}
          className="absolute inset-0 h-full w-full overflow-visible"
          fill="none"
          aria-hidden
        >
          <defs>
            <marker id="arrow-dim" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 8 5 L 0 9" stroke="rgba(255,255,255,0.25)" strokeWidth="1.2" fill="none" />
            </marker>
            <marker id="arrow-emerald" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 8 5 L 0 9" stroke="#34d399" strokeWidth="1.3" fill="none" />
            </marker>
            <marker id="arrow-amber" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 8 5 L 0 9" stroke="#fbbf24" strokeWidth="1.3" fill="none" />
            </marker>
          </defs>

          {/* Base connector lines */}
          <path d="M 210 220 H 270" stroke="rgba(255,255,255,0.12)" strokeWidth="1.5" markerEnd="url(#arrow-dim)" />
          <path d="M 440 220 H 500" stroke="rgba(255,255,255,0.12)" strokeWidth="1.5" markerEnd="url(#arrow-dim)" />
          <path
            d="M 700 220 C 738 220 722 104 760 104"
            stroke={branch === "auto" ? "rgba(52,211,153,0.35)" : "rgba(255,255,255,0.1)"}
            strokeWidth="1.5"
            markerEnd={branch === "auto" ? "url(#arrow-emerald)" : "url(#arrow-dim)"}
          />
          <path
            d="M 700 220 C 738 220 722 336 760 336"
            stroke={branch === "review" ? "rgba(251,191,36,0.35)" : "rgba(255,255,255,0.1)"}
            strokeWidth="1.5"
            markerEnd={branch === "review" ? "url(#arrow-amber)" : "url(#arrow-dim)"}
          />
          <path
            d="M 1000 336 H 1060"
            stroke={branch === "review" ? "rgba(251,191,36,0.35)" : "rgba(255,255,255,0.1)"}
            strokeWidth="1.5"
            markerEnd={branch === "review" ? "url(#arrow-amber)" : "url(#arrow-dim)"}
          />
          {/* Feedback loop from KB back into Qdrant */}
          <path
            d="M 1180 292 C 1180 8 600 8 600 176"
            stroke="rgba(129,140,248,0.22)"
            strokeWidth="1.5"
            strokeDasharray="4 8"
            markerEnd="url(#arrow-dim)"
          />

          {/* Animated beam overlays */}
          <path d="M 210 220 H 270" stroke="#818cf8" strokeWidth="1.8" className="beam-dash" />
          <path d="M 440 220 H 500" stroke="#818cf8" strokeWidth="1.8" className="beam-dash" />
          <path
            d="M 700 220 C 738 220 722 104 760 104"
            stroke="#34d399"
            strokeWidth="1.8"
            className="beam-dash"
            opacity={branch === "auto" ? 1 : 0.15}
          />
          <path
            d="M 700 220 C 738 220 722 336 760 336"
            stroke="#fbbf24"
            strokeWidth="1.8"
            className="beam-dash"
            opacity={branch === "review" ? 1 : 0.15}
          />
          <path
            d="M 1000 336 H 1060"
            stroke="#fbbf24"
            strokeWidth="1.8"
            className="beam-dash"
            opacity={branch === "review" ? 1 : 0.15}
          />
          <path
            d="M 1180 292 C 1180 8 600 8 600 176"
            stroke="#818cf8"
            strokeWidth="1.5"
            className="beam-dash"
            opacity={branch === "review" ? 0.8 : 0.25}
          />

          {/* Loop label */}
          <text x="890" y="26" textAnchor="middle" className="fill-zinc-500" style={{ font: "500 10px var(--font-mono)", letterSpacing: "0.12em" }}>
            APPROVED FAQ RE-EMBEDDED INTO QDRANT
          </text>
        </svg>

        {/* HTML node cards */}
        {NODES.map((node) => {
          const Icon = node.icon;
          const isAuto = node.id === "auto";
          const isReview = node.id === "review";
          const isSync = node.id === "sync";
          const dim =
            (isAuto && branch !== "auto") ||
            ((isReview || isSync) && branch !== "review");

          return (
            <div
              key={node.id}
              className={cn(
                "absolute flex flex-col justify-center rounded-xl border px-3.5 py-2.5 transition-all duration-500",
                "bg-[#0b0c10] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]",
                dim ? "border-white/[0.07] opacity-45" : "border-white/[0.14]",
                !dim && isAuto && "border-emerald-500/30 shadow-[0_0_36px_-12px_rgba(16,185,129,0.35),inset_0_1px_0_0_rgba(255,255,255,0.06)]",
                !dim && isReview && "border-amber-500/30 shadow-[0_0_36px_-12px_rgba(245,158,11,0.35),inset_0_1px_0_0_rgba(255,255,255,0.06)]",
                !dim && isSync && "border-indigo-500/30 shadow-[0_0_36px_-12px_rgba(99,102,241,0.4),inset_0_1px_0_0_rgba(255,255,255,0.06)]",
                !dim && !isAuto && !isReview && !isSync && "border-indigo-400/20"
              )}
              style={{
                left: pct(node.x, VB_W),
                top: pct(node.y, VB_H),
                width: pct(node.w, VB_W),
                height: pct(node.h, VB_H),
              }}
            >
              <div className="flex items-center gap-1.5">
                <Icon
                  className={cn(
                    "h-3.5 w-3.5 shrink-0",
                    isAuto
                      ? "text-emerald-400"
                      : isReview
                        ? "text-amber-400"
                        : isSync
                          ? "text-indigo-300"
                          : "text-indigo-300"
                  )}
                  strokeWidth={1.5}
                />
                <span className="truncate text-[12px] font-medium tracking-[-0.01em] text-zinc-100">
                  {node.label}
                </span>
              </div>
              <span className="mt-1 truncate font-mono text-[10px] text-zinc-500">{node.sub}</span>
            </div>
          );
        })}
      </div>

      {/* Mobile / tablet stacked flow */}
      <ol className="relative space-y-2.5 border-l border-white/[0.08] pl-5 lg:hidden">
        {["channel", "moderation", "qdrant", "auto", "review", "sync"].map((id) => {
          const node = NODES.find((n) => n.id === id)!;
          const Icon = node.icon;
          const isAuto = id === "auto";
          const isReview = id === "review" || id === "sync";
          const dim = (isAuto && branch !== "auto") || (isReview && branch !== "review");
          return (
            <li key={id} className="relative">
              <span
                className={cn(
                  "absolute -left-[25px] top-5 h-2 w-2 rounded-full border",
                  dim
                    ? "border-white/15 bg-[#0b0c10]"
                    : isAuto
                      ? "border-emerald-400 bg-emerald-400"
                      : isReview
                        ? "border-amber-400 bg-amber-400"
                        : "border-indigo-400 bg-indigo-400"
                )}
              />
              <div
                className={cn(
                  "rounded-xl border bg-[#0b0c10] px-4 py-3 transition-opacity duration-500",
                  dim ? "border-white/[0.07] opacity-50" : "border-white/[0.14]"
                )}
              >
                <div className="flex items-center gap-2 text-[13px] font-medium text-zinc-100">
                  <Icon className="h-4 w-4 text-indigo-300" strokeWidth={1.5} />
                  {node.label}
                </div>
                <p className="mt-1 font-mono text-[10px] text-zinc-500">{node.sub}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
