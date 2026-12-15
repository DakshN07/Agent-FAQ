"use client";

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Play,
  MessageCircle,
  Hash,
  Send,
  Database,
  Zap,
  Radio,
  Users,
  LockKeyhole,
  SlidersHorizontal,
  Check,
  ShieldCheck,
  Globe,
  Terminal,
  Command,
} from "lucide-react";
import { cn } from "@/lib/utils";
import ConversationalOnboarding from "@/components/ConversationalOnboarding";
import IntegrationScreen from "@/components/IntegrationScreen";
import LivePreview from "@/components/landing/LivePreview";
import PipelineFlow from "@/components/landing/PipelineFlow";
import {
  AmbientBackground,
  MagneticButton,
  SpotlightCard,
} from "@/components/ui/MotionPrimitives";

type FlowState = "hero" | "onboarding" | "integrations";

interface OnboardingResult {
  buildingType: string;
  orgName: string;
  channels: string[];
  expectedMessages: string;
  aiGoals: string[];
}

const NAV_LINKS = [
  { label: "Architecture", href: "#architecture" },
  { label: "Channels", href: "#channels" },
  { label: "Self-Learning", href: "#self-learning" },
  { label: "Live Pipeline", href: "#live-pipeline" },
];

function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden>
      <defs>
        <linearGradient id="logo-grad" x1="4" y1="3" x2="28" y2="29" gradientUnits="userSpaceOnUse">
          <stop stopColor="#A5B4FC" />
          <stop offset="0.55" stopColor="#6366F1" />
          <stop offset="1" stopColor="#8B5CF6" />
        </linearGradient>
      </defs>
      <rect x="1.5" y="1.5" width="29" height="29" rx="8.5" stroke="rgba(255,255,255,0.14)" fill="#0B0C10" />
      <path d="M9 21.5V13.2L16 9l7 4.2v8.3" stroke="url(#logo-grad)" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M12.5 21.5v-5l3.5-2.1 3.5 2.1v5" stroke="rgba(199,210,254,0.65)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="16" cy="18.6" r="1.35" fill="#C7D2FE" />
    </svg>
  );
}

const easeCurve = [0.16, 1, 0.3, 1] as [number, number, number, number];

/* --------------------------------------------------------------------------
   Interactive threshold bento preview
   -------------------------------------------------------------------------- */
function ThresholdPreview() {
  const [threshold, setThreshold] = useState(0.85);
  const sample = 0.91;
  const passes = sample >= threshold;

  return (
    <div>
      <div className="flex items-end justify-between gap-2">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500">Threshold</div>
          <div className="tnum font-mono text-3xl font-semibold tracking-tight text-white">
            {threshold.toFixed(2)}
          </div>
        </div>
        <span
          className={cn(
            "rounded-full border px-2.5 py-1 font-mono text-[10px] transition-colors",
            passes
              ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-300"
              : "border-amber-500/25 bg-amber-500/10 text-amber-300"
          )}
        >
          {passes ? "Auto-answer" : "Human review"}
        </span>
      </div>

      <input
        type="range"
        min={0.1}
        max={1}
        step={0.01}
        value={threshold}
        onChange={(e) => setThreshold(parseFloat(e.target.value))}
        aria-label="Sample similarity threshold"
        data-cursor="magnetic"
        className="range-obsidian mt-4 w-full"
      />

      <div className="relative mt-3 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
        <motion.div
          className={cn("h-full rounded-full", passes ? "bg-emerald-400/70" : "bg-amber-400/70")}
          animate={{ width: `${sample * 100}%` }}
          transition={{ type: "spring", stiffness: 260, damping: 28 }}
        />
        <span
          className="absolute top-1/2 h-3.5 w-0.5 -translate-y-1/2 rounded-full bg-white"
          style={{ left: `${threshold * 100}%` }}
        />
      </div>

      <div className="mt-4 flex items-center justify-between font-mono text-[10px] text-zinc-500">
        <span>sample match 0.91</span>
        <span className="flex items-center gap-1">
          <SlidersHorizontal className="h-3 w-3" strokeWidth={1.5} />
          drag to tune
        </span>
      </div>
    </div>
  );
}

export default function HomePage() {
  const [flow, setFlow] = useState<FlowState>("hero");
  const [onboardingData, setOnboardingData] = useState<OnboardingResult>({
    buildingType: "",
    orgName: "",
    channels: [],
    expectedMessages: "",
    aiGoals: [],
  });
  const [scrolled, setScrolled] = useState(false);
  const [hoveredNav, setHoveredNav] = useState<string | null>(null);
  const shouldReduceMotion = useReducedMotion();

  const router = useRouter();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const handleStartOnboarding = () => setFlow("onboarding");

  const handleOnboardingComplete = (data: OnboardingResult) => {
    setOnboardingData(data);
    if (typeof window !== "undefined") {
      localStorage.setItem("onboarding_orgName", data.orgName);
      localStorage.setItem("onboarding_channels", JSON.stringify(data.channels));
    }
    setFlow("integrations");
  };

  const handleIntegrationsComplete = (_connected: string[]) => {
    router.push("/dashboard");
  };

  return (
    <main className="relative min-h-screen overflow-x-hidden bg-[#050507] text-white">
      <AnimatePresence mode="wait">
        {/* ================================================================
            LANDING
            ================================================================ */}
        {flow === "hero" && (
          <motion.div
            key="hero"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ ease: easeCurve, duration: 0.5 }}
            className="relative w-full"
          >
            {/* Floating glass pill navbar */}
            <div className="fixed inset-x-0 top-0 z-50 px-3 pt-4 sm:px-6">
              <motion.header
                layout
                className={cn(
                  "mx-auto flex max-w-5xl items-center justify-between gap-3 rounded-full border border-white/[0.1] bg-[#0B0C10]/75 backdrop-blur-xl backdrop-saturate-150 transition-[padding,box-shadow,background-color] duration-300",
                  scrolled
                    ? "px-3 py-1.5 shadow-[0_18px_50px_-20px_rgba(0,0,0,0.9),inset_0_1px_0_0_rgba(255,255,255,0.07)] sm:px-4"
                    : "px-3 py-2 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.07)] sm:px-5 sm:py-2.5"
                )}
              >
                <a href="#top" className="flex items-center gap-2.5 pl-1" aria-label="Agent-FAQ home">
                  <LogoMark className={cn("transition-all duration-300", scrolled ? "h-7 w-7" : "h-8 w-8")} />
                  <span className="text-[15px] font-semibold tracking-[-0.02em] text-white">Agent-FAQ</span>
                </a>

                <nav className="hidden items-center gap-1 md:flex" onMouseLeave={() => setHoveredNav(null)}>
                  {NAV_LINKS.map((link) => (
                    <a
                      key={link.label}
                      href={link.href}
                      onMouseEnter={() => setHoveredNav(link.label)}
                      className="relative rounded-full px-3.5 py-1.5 text-[13px] font-medium text-zinc-400 transition-colors hover:text-white"
                    >
                      {hoveredNav === link.label && (
                        <motion.span
                          layoutId="nav-pill"
                          transition={{ type: "spring", stiffness: 480, damping: 36 }}
                          className="absolute inset-0 rounded-full border border-white/[0.08] bg-white/[0.055]"
                        />
                      )}
                      <span className="relative z-10">{link.label}</span>
                    </a>
                  ))}
                </nav>

                <div className="flex items-center gap-1.5 sm:gap-2.5">
                  <button
                    type="button"
                    onClick={() => router.push("/login")}
                    className="rounded-full px-3 py-2 text-[13px] font-medium text-zinc-400 transition-colors hover:text-white"
                  >
                    Direct Login
                  </button>
                  <MagneticButton size="sm" onClick={handleStartOnboarding} className="!px-4 !py-2 text-[12px]">
                    Start Free
                    <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </MagneticButton>
                </div>
              </motion.header>
            </div>

            {/* ============================================================
                HERO
                ============================================================ */}
            <section id="top" className="relative overflow-hidden pb-20 pt-36 sm:pt-44">
              <AmbientBackground />

              <div className="relative z-10 mx-auto max-w-5xl px-5 text-center sm:px-6">
                <motion.div
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.6, ease: easeCurve }}
                  className="inline-flex items-center gap-2.5 rounded-full border border-white/[0.09] bg-white/[0.03] py-1.5 pl-2 pr-4 text-[10px] font-mono uppercase tracking-[0.16em] text-zinc-300 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] backdrop-blur-md"
                >
                  <span className="flex items-center gap-1.5 rounded-full border border-indigo-400/25 bg-indigo-500/15 px-2 py-0.5 text-indigo-200">
                    <span className="live-ring h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    v2.0
                  </span>
                  LangGraph + Qdrant RAG Engine
                </motion.div>

                <motion.h1
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 22 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.08, duration: 0.75, ease: easeCurve }}
                  className="mx-auto mt-7 max-w-4xl text-balance text-[2.65rem] font-semibold leading-[1.03] tracking-[-0.045em] text-white sm:text-6xl md:text-[4.6rem]"
                >
                  Support that <span className="text-brand-gradient">answers itself</span>
                  <br className="hidden sm:block" /> and learns from every miss.
                </motion.h1>

                <motion.p
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.16, duration: 0.7, ease: easeCurve }}
                  className="mx-auto mt-6 max-w-2xl text-pretty text-[15px] leading-relaxed text-zinc-400 sm:text-[17px]"
                >
                  Agent-FAQ grounds every reply in your own knowledge base with vector search across
                  Discord, Slack, Telegram and the web. Confident questions get instant answers —
                  uncertain ones go to a human, then sync straight back into the KB.
                </motion.p>

                <motion.div
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.24, duration: 0.7, ease: easeCurve }}
                  className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row"
                >
                  <MagneticButton size="lg" onClick={handleStartOnboarding}>
                    Start Free
                    <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" strokeWidth={1.5} />
                  </MagneticButton>
                  <MagneticButton variant="secondary" size="lg" href="#live-preview">
                    <Play className="h-3.5 w-3.5" strokeWidth={1.5} />
                    Watch it resolve
                  </MagneticButton>
                </motion.div>

                <motion.div
                  initial={shouldReduceMotion ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.4, duration: 0.8 }}
                  className="mx-auto mt-10 flex max-w-2xl flex-wrap items-center justify-center gap-x-7 gap-y-2 font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-600"
                >
                  <span className="flex items-center gap-1.5"><ShieldCheck className="h-3 w-3" strokeWidth={1.5} /> JWT + refresh cookie sessions</span>
                  <span className="flex items-center gap-1.5"><Radio className="h-3 w-3" strokeWidth={1.5} /> Real-time SSE inbox</span>
                  <span className="flex items-center gap-1.5"><Database className="h-3 w-3" strokeWidth={1.5} /> Qdrant vector retrieval</span>
                </motion.div>
              </div>
            </section>

            {/* ============================================================
                LIVE INTERACTIVE PREVIEW
                ============================================================ */}
            <section id="channels" className="relative scroll-mt-28 pb-24">
              <div className="mx-auto max-w-6xl px-5 sm:px-6">
                <div id="live-preview" className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                  <div>
                    <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-indigo-300">
                      Live simulation · no sign-up required
                    </span>
                    <h2 className="mt-2 text-2xl font-semibold tracking-[-0.03em] text-white sm:text-3xl">
                      One brain, every channel.
                    </h2>
                    <p className="mt-2 max-w-xl text-sm leading-relaxed text-zinc-400">
                      Switch channels and watch a message arrive, get embedded, scored against your
                      FAQs and either auto-resolved or escalated to a human.
                    </p>
                  </div>
                  <div className="hidden items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-600 sm:flex">
                    <Command className="h-3.5 w-3.5" strokeWidth={1.5} />
                    interactive preview
                  </div>
                </div>
                <motion.div
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 28 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-80px" }}
                  transition={{ duration: 0.7, ease: easeCurve }}
                >
                  <LivePreview />
                </motion.div>
              </div>
            </section>

            {/* ============================================================
                PIPELINE VISUALIZATION
                ============================================================ */}
            <section id="live-pipeline" className="relative scroll-mt-28 border-y border-white/[0.06] bg-[#07080b] py-24">
              <div className="mx-auto max-w-6xl px-5 sm:px-6">
                <div className="mb-10 max-w-2xl">
                  <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-indigo-300">
                    Autonomous knowledge ingestion
                  </span>
                  <h2 className="mt-2 text-2xl font-semibold tracking-[-0.03em] text-white sm:text-3xl">
                    Every message is a graph run.
                  </h2>
                  <p className="mt-3 text-sm leading-relaxed text-zinc-400">
                    Moderation screens the message first. Confident vector matches answer instantly;
                    low-confidence questions enter the human queue, and approved replies become new
                    FAQs embedded back into Qdrant.
                  </p>
                </div>
                <div className="surface rounded-2xl p-4 sm:p-6">
                  <PipelineFlow />
                </div>
              </div>
            </section>

            {/* ============================================================
                SELF-LEARNING LOOP
                ============================================================ */}
            <section id="self-learning" className="relative scroll-mt-28 py-24">
              <div className="mx-auto max-w-6xl px-5 sm:px-6">
                <div className="grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:items-center">
                  <div>
                    <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-indigo-300">
                      Self-learning loop
                    </span>
                    <h2 className="mt-2 text-2xl font-semibold tracking-[-0.03em] text-white sm:text-3xl">
                      Unknown today. Knowledge tomorrow.
                    </h2>
                    <p className="mt-3 text-sm leading-relaxed text-zinc-400">
                      Every unanswered question is logged and clustered. When the same question is
                      asked three or more times, it surfaces as an AI Suggestion in your queue —
                      approve the drafted answer and it&apos;s synced to the knowledge base in one click.
                    </p>
                    <div className="mt-6 flex flex-wrap gap-2">
                      {["Cluster unknowns", "Human approves", "Qdrant re-embeds"].map((step, i) => (
                        <span
                          key={step}
                          className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs text-zinc-300"
                        >
                          <span className="font-mono text-[10px] text-indigo-300">0{i + 1}</span>
                          {step}
                        </span>
                      ))}
                    </div>
                  </div>

                  <SpotlightCard className="p-5 sm:p-6">
                    <div className="mb-4 flex items-center justify-between">
                      <div className="flex items-center gap-2 text-xs font-medium text-zinc-200">
                        <Zap className="h-3.5 w-3.5 text-indigo-300" strokeWidth={1.5} />
                        AI Suggestion · ready to review
                      </div>
                      <span className="rounded-full border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] text-amber-300">
                        asked 7×
                      </span>
                    </div>
                    <div className="rounded-xl border border-white/[0.07] bg-black/30 p-4">
                      <p className="text-[13px] font-medium text-zinc-100">
                        &ldquo;Can I transfer my ticket to a teammate?&rdquo;
                      </p>
                      <p className="mt-2 text-[12px] leading-relaxed text-zinc-400">
                        Draft answer: Yes — open the ticket, choose <span className="text-zinc-200">Assign</span>,
                        and pick a teammate from your workspace. Both of you receive updates in the thread.
                      </p>
                    </div>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2 font-mono text-[10px] text-zinc-600">
                        <kbd className="rounded border border-white/[0.08] bg-white/[0.03] px-1.5 py-0.5">↵</kbd> approve
                        <kbd className="ml-2 rounded border border-white/[0.08] bg-white/[0.03] px-1.5 py-0.5">esc</kbd> dismiss
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-medium text-emerald-300">
                          <Check className="h-3 w-3" strokeWidth={2} />
                          Approve &amp; Sync
                        </span>
                      </div>
                    </div>
                  </SpotlightCard>
                </div>
              </div>
            </section>

            {/* ============================================================
                BENTO FEATURE GRID
                ============================================================ */}
            <section id="architecture" className="relative scroll-mt-28 pb-24 pt-4">
              <div className="mx-auto max-w-6xl px-5 sm:px-6">
                <div className="mb-10 max-w-2xl">
                  <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-indigo-300">
                    The architecture
                  </span>
                  <h2 className="mt-2 text-2xl font-semibold tracking-[-0.03em] text-white sm:text-3xl">
                    Built like infrastructure. Feels like a product.
                  </h2>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-6">
                  {/* 1. Omnichannel adapters */}
                  <SpotlightCard className="p-6 md:col-span-4">
                    <div className="mb-5 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03]">
                          <Globe className="h-4 w-4 text-indigo-300" strokeWidth={1.5} />
                        </span>
                        <h3 className="text-[15px] font-semibold tracking-[-0.02em] text-white">Omnichannel adapters</h3>
                      </div>
                      <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 font-mono text-[10px] text-zinc-500">
                        4 surfaces
                      </span>
                    </div>
                    <p className="mb-5 max-w-md text-[13px] leading-relaxed text-zinc-400">
                      Native adapters for Discord, Slack and Telegram plus an embeddable web widget.
                      Connect a channel once and the same LangGraph pipeline serves all of them.
                    </p>
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      {[
                        { name: "Discord", icon: Hash, color: "text-[#8b95ff]", bg: "bg-[#5865F2]/10", border: "border-[#5865F2]/25" },
                        { name: "Slack", icon: MessageCircle, color: "text-[#ff6b93]", bg: "bg-[#E01E5A]/10", border: "border-[#E01E5A]/25" },
                        { name: "Telegram", icon: Send, color: "text-[#5cc6f5]", bg: "bg-[#26A5E4]/10", border: "border-[#26A5E4]/25" },
                        { name: "Web Widget", icon: Globe, color: "text-emerald-400", bg: "bg-emerald-500/10", border: "border-emerald-500/25" },
                      ].map((ch) => {
                        const Icon = ch.icon;
                        return (
                          <div key={ch.name} className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                            <div className={cn("mb-2.5 flex h-8 w-8 items-center justify-center rounded-lg border", ch.bg, ch.border)}>
                              <Icon className={cn("h-4 w-4", ch.color)} strokeWidth={1.5} />
                            </div>
                            <div className="text-xs font-medium text-zinc-200">{ch.name}</div>
                            <div className="mt-1 flex items-center gap-1.5 font-mono text-[10px] text-zinc-500">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                              one-click connect
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </SpotlightCard>

                  {/* 2. Interactive threshold */}
                  <SpotlightCard className="p-6 md:col-span-2">
                    <div className="mb-4 flex items-center gap-2">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03]">
                        <SlidersHorizontal className="h-4 w-4 text-indigo-300" strokeWidth={1.5} />
                      </span>
                      <h3 className="text-[15px] font-semibold tracking-[-0.02em] text-white">Similarity threshold</h3>
                    </div>
                    <p className="mb-5 text-[13px] leading-relaxed text-zinc-400">
                      Tune confidence from 0.1 to 1.0. Above the line the agent answers; below it a
                      human takes over.
                    </p>
                    <ThresholdPreview />
                  </SpotlightCard>

                  {/* 3. Self-learning clustering */}
                  <SpotlightCard className="p-6 md:col-span-3 lg:col-span-2">
                    <div className="mb-4 flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03]">
                      <Zap className="h-4 w-4 text-indigo-300" strokeWidth={1.5} />
                    </div>
                    <h3 className="text-[15px] font-semibold tracking-[-0.02em] text-white">Unknown question clustering</h3>
                    <p className="mt-2 text-[13px] leading-relaxed text-zinc-400">
                      Unanswered asks are logged, clustered and ranked by frequency. Anything asked 3+
                      times arrives in AI Suggestions with a drafted answer.
                    </p>
                    <div className="mt-5 space-y-2">
                      {[
                        { q: "How do I export invoices?", n: 12 },
                        { q: "Can I change my workspace URL?", n: 7 },
                        { q: "Is there a SAML SSO option?", n: 3 },
                      ].map((row) => (
                        <div key={row.q} className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-black/25 px-3 py-2">
                          <span className="truncate text-[11px] text-zinc-300">{row.q}</span>
                          <span className="ml-2 shrink-0 font-mono text-[10px] text-zinc-500">{row.n}×</span>
                        </div>
                      ))}
                    </div>
                  </SpotlightCard>

                  {/* 4. Real-time SSE inbox */}
                  <SpotlightCard className="p-6 md:col-span-3 lg:col-span-2">
                    <div className="mb-4 flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03]">
                      <Radio className="h-4 w-4 text-emerald-400" strokeWidth={1.5} />
                    </div>
                    <h3 className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.02em] text-white">
                      Real-time SSE Live Inbox
                      <span className="live-ring h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    </h3>
                    <p className="mt-2 text-[13px] leading-relaxed text-zinc-400">
                      A three-pane console streaming new conversations live over Server-Sent Events —
                      thread, reply composer and one-click promotion to the knowledge base.
                    </p>
                    <div className="mt-5 overflow-hidden rounded-xl border border-white/[0.07] bg-black/30">
                      <div className="flex items-center justify-between border-b border-white/[0.05] px-3 py-2">
                        <span className="font-mono text-[10px] text-zinc-500">conversations/stream</span>
                        <span className="flex items-center gap-1 font-mono text-[10px] text-emerald-400">
                          <span className="h-1 w-1 rounded-full bg-emerald-400" /> open
                        </span>
                      </div>
                      <div className="space-y-1.5 p-3">
                        {["needs human · 0.62 match", "auto-answered · 0.94 match", "flagged by moderation"].map((t) => (
                          <div key={t} className="rounded-md border border-white/[0.05] bg-white/[0.02] px-2.5 py-1.5 font-mono text-[10px] text-zinc-400">
                            {t}
                          </div>
                        ))}
                      </div>
                    </div>
                  </SpotlightCard>

                  {/* 5. Role-based team access */}
                  <SpotlightCard className="p-6 md:col-span-3 lg:col-span-3">
                    <div className="mb-4 flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03]">
                      <Users className="h-4 w-4 text-indigo-300" strokeWidth={1.5} />
                    </div>
                    <h3 className="text-[15px] font-semibold tracking-[-0.02em] text-white">Role-based team access</h3>
                    <p className="mt-2 text-[13px] leading-relaxed text-zinc-400">
                      Invite admins, agents and viewers per event with signed invite links. Every
                      workspace keeps its own knowledge base, team and integrations.
                    </p>
                    <div className="mt-5 divide-y divide-white/[0.05] overflow-hidden rounded-xl border border-white/[0.07] bg-black/25">
                      {[
                        { role: "Admin", perm: "Full access · billing · integrations", tone: "text-indigo-300 border-indigo-400/25 bg-indigo-500/10" },
                        { role: "Agent", perm: "Inbox replies · suggestions · moderations", tone: "text-emerald-300 border-emerald-400/25 bg-emerald-500/10" },
                        { role: "Viewer", perm: "Read-only analytics & knowledge", tone: "text-zinc-400 border-white/10 bg-white/[0.04]" },
                      ].map((r) => (
                        <div key={r.role} className="flex items-center justify-between gap-3 px-3 py-2.5">
                          <span className={cn("rounded-full border px-2 py-0.5 font-mono text-[10px]", r.tone)}>{r.role}</span>
                          <span className="truncate text-[11px] text-zinc-500">{r.perm}</span>
                        </div>
                      ))}
                    </div>
                  </SpotlightCard>

                  {/* 6. Redis-backed session security */}
                  <SpotlightCard className="p-6 md:col-span-3 lg:col-span-3">
                    <div className="mb-4 flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03]">
                      <LockKeyhole className="h-4 w-4 text-indigo-300" strokeWidth={1.5} />
                    </div>
                    <h3 className="text-[15px] font-semibold tracking-[-0.02em] text-white">Redis-backed session security</h3>
                    <p className="mt-2 text-[13px] leading-relaxed text-zinc-400">
                      Short-lived access tokens live only in memory; refresh tokens ride in an httpOnly
                      cookie rotated through Redis, with transparent 401 retry.
                    </p>
                    <div className="mt-5 grid grid-cols-3 gap-2">
                      {[
                        { k: "Access token", v: "15 min · memory only" },
                        { k: "Refresh cookie", v: "httpOnly · rotated" },
                        { k: "Session store", v: "Redis-backed" },
                      ].map((s) => (
                        <div key={s.k} className="rounded-xl border border-white/[0.07] bg-black/25 p-3">
                          <div className="font-mono text-[9px] uppercase tracking-[0.12em] text-zinc-500">{s.k}</div>
                          <div className="mt-1.5 text-[11px] font-medium leading-snug text-zinc-200">{s.v}</div>
                        </div>
                      ))}
                    </div>
                    <div className="mt-4 flex items-center gap-2 font-mono text-[10px] text-zinc-500">
                      <Terminal className="h-3 w-3" strokeWidth={1.5} />
                      POST /api/auth/refresh · single-flight retry
                    </div>
                  </SpotlightCard>
                </div>
              </div>
            </section>

            {/* ============================================================
                FINAL CTA + FOOTER
                ============================================================ */}
            <section className="relative overflow-hidden border-t border-white/[0.06] py-24">
              <AmbientBackground grid={false} />
              <div className="relative z-10 mx-auto max-w-3xl px-5 text-center sm:px-6">
                <motion.div
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.6, ease: easeCurve }}
                >
                  <LogoMark className="mx-auto h-11 w-11" />
                  <h2 className="mt-6 text-3xl font-semibold tracking-[-0.035em] text-white sm:text-[2.6rem] sm:leading-[1.08]">
                    Put your support on <span className="text-brand-gradient">autopilot.</span>
                  </h2>
                  <p className="mx-auto mt-4 max-w-lg text-sm leading-relaxed text-zinc-400">
                    Spin up an event workspace, connect a channel and import your existing FAQs in
                    minutes. No credit card required.
                  </p>
                  <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
                    <MagneticButton size="lg" onClick={handleStartOnboarding}>
                      Start Free
                      <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
                    </MagneticButton>
                    <MagneticButton variant="ghost" size="lg" onClick={() => router.push("/login")}>
                      Sign in to dashboard
                    </MagneticButton>
                  </div>
                </motion.div>
              </div>
            </section>

            <footer className="border-t border-white/[0.06] py-8">
              <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 sm:flex-row sm:px-6">
                <div className="flex items-center gap-2">
                  <LogoMark className="h-6 w-6" />
                  <span className="text-xs font-medium text-zinc-400">Agent-FAQ</span>
                </div>
                <div className="flex items-center gap-5 text-[11px] text-zinc-600">
                  <a href="#architecture" className="transition-colors hover:text-zinc-300">Architecture</a>
                  <a href="#live-pipeline" className="transition-colors hover:text-zinc-300">Pipeline</a>
                  <a href="#live-preview" className="transition-colors hover:text-zinc-300">Live preview</a>
                </div>
                <p className="font-mono text-[10px] text-zinc-600">© {new Date().getFullYear()} Agent-FAQ · v2.0</p>
              </div>
            </footer>
          </motion.div>
        )}

        {/* ================================================================
            CONVERSATIONAL ONBOARDING
            ================================================================ */}
        {flow === "onboarding" && (
          <motion.div
            key="onboarding"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ ease: easeCurve, duration: 0.45 }}
            className="relative min-h-screen w-full"
          >
            <AmbientBackground />
            <div className="relative z-10">
              <ConversationalOnboarding
                onComplete={handleOnboardingComplete}
                onBackToLanding={() => setFlow("hero")}
              />
            </div>
          </motion.div>
        )}

        {/* ================================================================
            INTEGRATION MANAGER
            ================================================================ */}
        {flow === "integrations" && (
          <motion.div
            key="integrations"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ ease: easeCurve, duration: 0.45 }}
            className="relative min-h-screen w-full"
          >
            <AmbientBackground />
            <div className="relative z-10">
              <IntegrationScreen
                selectedChannels={onboardingData.channels}
                orgName={onboardingData.orgName}
                onComplete={handleIntegrationsComplete}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
