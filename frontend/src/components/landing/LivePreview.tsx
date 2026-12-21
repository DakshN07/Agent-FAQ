"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Hash,
  MessageCircle,
  Send,
  Bot,
  User as UserIcon,
  RotateCcw,
  ShieldCheck,
  ArrowUpRight,
  AlertTriangle,
  Sparkles,
  Database,
  Check,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { CHANNEL_META, normalizeChannel } from "@/components/ui/StatusBadge";

type ChannelKey = "discord" | "slack" | "telegram";

type Scenario = {
  user: string;
  handle: string;
  question: string;
  target: number;
  faq: string;
  answer: string;
  escalate?: boolean;
  reason?: string;
};

const THRESHOLD = 0.85;

const SCENARIOS: Record<ChannelKey, Scenario> = {
  discord: {
    user: "Maya Chen",
    handle: "@maya · #product-help",
    question: "How do I connect my Discord bot to our knowledge base?",
    target: 0.94,
    faq: "Connecting Discord & importing existing FAQs",
    answer:
      "Open Dashboard → Integrations → Discord → Connect, pick your server, then approve the scopes. You can import your existing #help-history straight into the knowledge base once the bot is live.",
  },
  slack: {
    user: "Devon Park",
    handle: "@devon · #billing",
    question: "Can we pay an annual plan by wire transfer instead of card?",
    target: 0.62,
    faq: "Closest match · Billing payment methods",
    answer: "",
    escalate: true,
    reason: "0.62 is below the 0.85 threshold — routed to Human Review instead of guessing.",
  },
  telegram: {
    user: "Arjun Rao",
    handle: "@arjun · DM",
    question: "What's the refund window on the Starter plan?",
    target: 0.91,
    faq: "Refunds & cancellations",
    answer:
      "Starter plans can be refunded in full within 14 days of purchase — just reply with your invoice ID and we'll process it right away.",
  },
};

const CHANNEL_ICONS: Record<ChannelKey, React.ComponentType<{ className?: string; strokeWidth?: number }>> = {
  discord: Hash,
  slack: MessageCircle,
  telegram: Send,
};

function AnimatedScore({ target, active }: { target: number; active: boolean }) {
  const shouldReduceMotion = useReducedMotion();
  const [value, setValue] = useState(shouldReduceMotion ? target : 0);

  useEffect(() => {
    if (!active) {
      setValue(shouldReduceMotion ? target : 0);
      return;
    }
    if (shouldReduceMotion) {
      setValue(target);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const duration = 1100;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(target * eased);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, active, shouldReduceMotion]);

  return <span className="tnum font-mono text-2xl font-semibold tracking-tight text-white">{value.toFixed(2)}</span>;
}

export default function LivePreview() {
  const [channel, setChannel] = useState<ChannelKey>("discord");
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [runId, setRunId] = useState(0);
  const [showEscalation, setShowEscalation] = useState(false);
  const timerRef = useRef<number[]>([]);
  const shouldReduceMotion = useReducedMotion();

  const scenario = SCENARIOS[channel];
  const meta = CHANNEL_META[normalizeChannel(channel)];
  const ChannelIcon = CHANNEL_ICONS[channel];

  useEffect(() => {
    timerRef.current.forEach((t) => window.clearTimeout(t));
    timerRef.current = [];
    setStep(0);
    setShowEscalation(false);

    const t1 = window.setTimeout(() => setStep(1), shouldReduceMotion ? 50 : 550);
    const t2 = window.setTimeout(() => {
      setStep(2);
      setShowEscalation(true);
    }, shouldReduceMotion ? 100 : 1500);
    timerRef.current = [t1, t2];

    return () => {
      timerRef.current.forEach((t) => window.clearTimeout(t));
      timerRef.current = [];
    };
  }, [channel, runId, shouldReduceMotion]);

  const replay = () => setRunId((n) => n + 1);

  const belowThreshold = scenario.target < THRESHOLD;
  const resolved = step === 2 && !scenario.escalate;

  const tabs = useMemo(
    () =>
      (Object.keys(SCENARIOS) as ChannelKey[]).map((key) => ({
        key,
        ...CHANNEL_META[normalizeChannel(key)],
        label: key === "slack" ? "Slack (soon)" : CHANNEL_META[normalizeChannel(key)].label,
      })),
    []
  );

  return (
    <div className="surface relative overflow-hidden rounded-2xl" data-cursor="default">
      {/* Window chrome */}
      <div className="flex items-center justify-between gap-3 border-b border-white/[0.07] bg-black/30 px-4 py-3">
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-white/10" />
          <span className="h-2.5 w-2.5 rounded-full bg-white/10" />
          <span className="h-2.5 w-2.5 rounded-full bg-white/10" />
        </div>

        {/* Channel switcher */}
        <div className="flex items-center gap-1 rounded-full border border-white/[0.07] bg-white/[0.025] p-1">
          {tabs.map((tab) => {
            const active = channel === tab.key;
            const Icon = CHANNEL_ICONS[tab.key];
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setChannel(tab.key)}
                className={cn(
                  "relative flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-medium transition-colors",
                  active ? "text-white" : "text-zinc-500 hover:text-zinc-300"
                )}
              >
                {active && (
                  <motion.span
                    layoutId="preview-channel-pill"
                    transition={{ type: "spring", stiffness: 480, damping: 36 }}
                    className="absolute inset-0 rounded-full border border-white/10 bg-white/[0.08]"
                  />
                )}
                <Icon
                  className={cn("relative z-10 h-3.5 w-3.5", active ? tab.color : "")}
                  strokeWidth={1.5}
                />
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={replay}
          className="flex items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.025] px-2.5 py-1.5 text-[10px] font-mono uppercase tracking-[0.12em] text-zinc-400 transition-colors hover:border-white/15 hover:text-white"
          aria-label="Replay simulation"
        >
          <RotateCcw className="h-3 w-3" strokeWidth={1.5} />
          Replay
        </button>
      </div>

      {/* Body: chat + retrieval inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.25fr_1fr]">
        {/* Conversation pane */}
        <div className="flex min-h-[360px] flex-col border-b border-white/[0.07] lg:border-b-0 lg:border-r">
          <div className="flex items-center justify-between border-b border-white/[0.05] px-4 py-2.5">
            <div className="flex items-center gap-2">
              <span className={cn("flex h-6 w-6 items-center justify-center rounded-md border", meta.bg, meta.border)}>
                <ChannelIcon className={cn("h-3.5 w-3.5", meta.color)} strokeWidth={1.5} />
              </span>
              <span className="text-xs font-medium text-zinc-200">{meta.label} channel</span>
              <span className="text-[10px] text-zinc-600">· {scenario.handle}</span>
            </div>
            <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-emerald-400">
              <span className="live-ring h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Agent online
            </span>
          </div>

          <div className="flex flex-1 flex-col justify-end gap-4 p-4 sm:p-5">
            {/* User message */}
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.05]">
                <UserIcon className="h-3.5 w-3.5 text-zinc-400" strokeWidth={1.5} />
              </span>
              <div className="min-w-0">
                <div className="mb-1 flex items-center gap-2 text-[11px]">
                  <span className="font-medium text-zinc-200">{scenario.user}</span>
                  <span className="font-mono text-[10px] text-zinc-600">just now</span>
                </div>
                <div className="rounded-2xl rounded-tl-md border border-white/[0.07] bg-white/[0.035] px-3.5 py-2.5 text-[13px] leading-relaxed text-zinc-200">
                  {scenario.question}
                </div>
              </div>
            </div>

            {/* Analyzing indicator */}
            <AnimatePresence mode="wait">
              {step === 1 && (
                <motion.div
                  key="typing"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  className="flex items-center gap-3 pl-10"
                >
                  <div className="flex items-center gap-2 rounded-full border border-indigo-500/20 bg-indigo-500/[0.08] px-3 py-1.5">
                    <Sparkles className="h-3 w-3 animate-pulse text-indigo-300" strokeWidth={1.5} />
                    <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-indigo-200">
                      Embedding · searching FAQs
                    </span>
                    <span className="flex gap-0.5">
                      {[0, 1, 2].map((i) => (
                        <motion.span
                          key={i}
                          className="h-1 w-1 rounded-full bg-indigo-300"
                          animate={{ opacity: [0.25, 1, 0.25] }}
                          transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }}
                        />
                      ))}
                    </span>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Agent reply */}
            <AnimatePresence>
              {step === 2 && (
                <motion.div
                  key={`reply-${runId}-${channel}`}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                  className="flex items-start gap-3"
                >
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-indigo-400/30 bg-indigo-500/15">
                    <Bot className="h-3.5 w-3.5 text-indigo-300" strokeWidth={1.5} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex items-center gap-2 text-[11px]">
                      <span className="font-medium text-zinc-200">Agent-FAQ</span>
                      <span className="font-mono text-[10px] text-zinc-600">AI agent</span>
                    </div>
                    {resolved ? (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.98 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="rounded-2xl rounded-tl-md border border-emerald-500/20 bg-emerald-500/[0.055] px-3.5 py-2.5 text-[13px] leading-relaxed text-zinc-100"
                      >
                        {scenario.answer}
                        <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-emerald-500/10 pt-2">
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                            <Check className="h-2.5 w-2.5" strokeWidth={2} />
                            Auto-resolved · {scenario.target.toFixed(2)} match
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono text-[10px] text-zinc-500">
                            <Database className="h-2.5 w-2.5" strokeWidth={1.5} />
                            {scenario.faq}
                          </span>
                        </div>
                      </motion.div>
                    ) : (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.98 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="rounded-2xl rounded-tl-md border border-amber-500/25 bg-amber-500/[0.06] px-3.5 py-3"
                      >
                        <div className="flex items-center gap-2 text-[12px] font-medium text-amber-300">
                          <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.5} />
                          Escalated to Human Review
                        </div>
                        <p className="mt-1.5 text-[12px] leading-relaxed text-zinc-400">{scenario.reason}</p>
                        <div className="mt-2.5 flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] text-zinc-300">
                            <ShieldCheck className="h-2.5 w-2.5 text-amber-300" strokeWidth={1.5} />
                            Pending human reply
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono text-[10px] text-zinc-500">
                            Logged as unknown question <ArrowUpRight className="h-2.5 w-2.5" strokeWidth={1.5} />
                          </span>
                        </div>
                      </motion.div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Retrieval inspector */}
        <div className="flex flex-col bg-black/20">
          <div className="flex items-center justify-between border-b border-white/[0.05] px-4 py-2.5">
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500">
              Retrieval inspector
            </span>
            <span className="rounded border border-white/[0.07] bg-white/[0.03] px-1.5 py-0.5 font-mono text-[9px] text-zinc-500">
              langgraph · vector search
            </span>
          </div>

          <div className="flex flex-1 flex-col gap-5 p-4 sm:p-5">
            {/* Similarity score */}
            <div>
              <div className="flex items-baseline justify-between">
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                  Semantic similarity
                </span>
                <span
                  className={cn(
                    "rounded-full border px-2 py-0.5 font-mono text-[10px]",
                    belowThreshold
                      ? "border-amber-500/25 bg-amber-500/10 text-amber-300"
                      : "border-emerald-500/25 bg-emerald-500/10 text-emerald-300"
                  )}
                >
                  {step === 2 ? (belowThreshold ? "Below threshold" : "Strong match") : "Scoring…"}
                </span>
              </div>
              <div className="mt-2 flex items-end gap-2">
                <AnimatedScore target={scenario.target} active={step === 2} />
                <span className="mb-1 font-mono text-[11px] text-zinc-500">
                  {step === 2 ? (belowThreshold ? "< 0.85" : "≥ 0.85") : "—"}
                </span>
              </div>
              {/* Score bar with threshold marker */}
              <div className="relative mt-3 h-2 overflow-hidden rounded-full bg-white/[0.06]">
                <motion.div
                  className={cn(
                    "h-full rounded-full",
                    belowThreshold
                      ? "bg-gradient-to-r from-amber-500 to-amber-400"
                      : "bg-gradient-to-r from-indigo-500 via-indigo-400 to-emerald-400"
                  )}
                  initial={{ width: 0 }}
                  animate={{ width: step === 2 ? `${scenario.target * 100}%` : "0%" }}
                  transition={{ duration: shouldReduceMotion ? 0 : 1.05, ease: [0.16, 1, 0.3, 1] }}
                />
              </div>
              <div className="relative mt-1.5 h-3">
                <div
                  className="absolute top-0 flex -translate-x-1/2 flex-col items-center"
                  style={{ left: `${THRESHOLD * 100}%` }}
                >
                  <span className="h-2 w-px bg-white/30" />
                  <span className="mt-0.5 font-mono text-[9px] text-zinc-500">0.85</span>
                </div>
              </div>
            </div>

            {/* Matched FAQ */}
            <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
              <div className="mb-1.5 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500">
                <Database className="h-3 w-3" strokeWidth={1.5} />
                {scenario.escalate ? "Closest FAQ chunk" : "Matched FAQ chunk"}
              </div>
              <p className="text-[12px] leading-snug text-zinc-200">{scenario.faq}</p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                <span className="rounded-md border border-white/[0.07] bg-black/30 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                  top_k = 4
                </span>
                <span className="rounded-md border border-white/[0.07] bg-black/30 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                  threshold = 0.85
                </span>
              </div>
            </div>

            {/* Routing decision */}
            <div className="mt-auto">
              <div className="mb-2 font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                Routing decision
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div
                  className={cn(
                    "rounded-lg border px-2.5 py-2 transition-colors duration-500",
                    resolved && step === 2
                      ? "border-emerald-500/30 bg-emerald-500/[0.08]"
                      : "border-white/[0.06] bg-white/[0.02] opacity-60"
                  )}
                >
                  <div className="text-[11px] font-medium text-zinc-200">Auto-answer</div>
                  <div className="font-mono text-[9px] text-zinc-500">confidence ≥ 0.85</div>
                </div>
                <div
                  className={cn(
                    "rounded-lg border px-2.5 py-2 transition-colors duration-500",
                    step === 2 && belowThreshold
                      ? "border-amber-500/30 bg-amber-500/[0.08]"
                      : "border-white/[0.06] bg-white/[0.02] opacity-60"
                  )}
                >
                  <div className="text-[11px] font-medium text-zinc-200">Human review</div>
                  <div className="font-mono text-[9px] text-zinc-500">confidence &lt; 0.85</div>
                </div>
              </div>
              {showEscalation && belowThreshold && (
                <motion.p
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="mt-2.5 font-mono text-[10px] leading-relaxed text-zinc-500"
                >
                  → Unknown question logged. Repeat asks cluster into an AI Suggestion for one-click sync.
                </motion.p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
