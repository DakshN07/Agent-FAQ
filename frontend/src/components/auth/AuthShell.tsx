"use client";

import React from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, Check, Database, Radio, ShieldCheck } from "lucide-react";
import { AmbientBackground } from "@/components/ui/MotionPrimitives";

function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden>
      <defs>
        <linearGradient id="auth-logo-grad" x1="4" y1="3" x2="28" y2="29" gradientUnits="userSpaceOnUse">
          <stop stopColor="#A5B4FC" />
          <stop offset="0.55" stopColor="#6366F1" />
          <stop offset="1" stopColor="#8B5CF6" />
        </linearGradient>
      </defs>
      <rect x="1.5" y="1.5" width="29" height="29" rx="8.5" stroke="rgba(255,255,255,0.14)" fill="#0B0C10" />
      <path d="M9 21.5V13.2L16 9l7 4.2v8.3" stroke="url(#auth-logo-grad)" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M12.5 21.5v-5l3.5-2.1 3.5 2.1v5" stroke="rgba(199,210,254,0.65)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="16" cy="18.6" r="1.35" fill="#C7D2FE" />
    </svg>
  );
}

const HIGHLIGHTS = [
  { icon: Database, title: "Grounded answers", desc: "Every reply cites a Qdrant vector match against your FAQs." },
  { icon: Radio, title: "Live SSE inbox", desc: "Watch conversations stream in and step in the moment confidence drops." },
  { icon: ShieldCheck, title: "Hardened sessions", desc: "In-memory access tokens, rotated httpOnly refresh cookies, Redis-backed." },
];

export function AuthShell({
  children,
  title,
  subtitle,
  wide = false,
}: {
  children: React.ReactNode;
  title: string;
  subtitle?: React.ReactNode;
  wide?: boolean;
}) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#050507] text-white">
      <AmbientBackground />

      <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-7xl">
        {/* Brand panel */}
        <aside className="relative hidden w-[46%] flex-col justify-between border-r border-white/[0.06] px-12 py-10 lg:flex xl:px-16">
          <Link href="/" className="flex items-center gap-2.5">
            <LogoMark className="h-9 w-9" />
            <span className="text-[17px] font-semibold tracking-[-0.02em]">Agent-FAQ</span>
          </Link>

          <div className="max-w-md">
            <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-indigo-300">
              LangGraph + Qdrant RAG Engine · v2.0
            </span>
            <h2 className="mt-4 text-[2.5rem] font-semibold leading-[1.06] tracking-[-0.04em] text-white">
              The support desk that <span className="text-brand-gradient">gets sharper</span> every
              night.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-zinc-400">
              One autonomous agent across Discord and Telegram (Slack and web coming soon) — with a
              human review loop that turns every miss into a new FAQ.
            </p>

            <ul className="mt-9 space-y-4">
              {HIGHLIGHTS.map((item, i) => {
                const Icon = item.icon;
                return (
                  <motion.li
                    key={item.title}
                    initial={shouldReduceMotion ? false : { opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.1 + i * 0.07, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                    className="flex items-start gap-3"
                  >
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03]">
                      <Icon className="h-4 w-4 text-indigo-300" strokeWidth={1.5} />
                    </span>
                    <span>
                      <span className="block text-[13px] font-medium text-zinc-100">{item.title}</span>
                      <span className="mt-0.5 block text-xs leading-relaxed text-zinc-500">{item.desc}</span>
                    </span>
                  </motion.li>
                );
              })}
            </ul>
          </div>

          <div className="flex items-center gap-4 font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-600">
            <span className="flex items-center gap-1.5">
              <Check className="h-3 w-3 text-emerald-400" strokeWidth={2} /> SSE live inbox
            </span>
            <span className="flex items-center gap-1.5">
              <Check className="h-3 w-3 text-emerald-400" strokeWidth={2} /> Self-learning loop
            </span>
          </div>
        </aside>

        {/* Form column */}
        <main className="flex flex-1 flex-col px-5 py-6 sm:px-10 lg:px-14">
          <div className="flex items-center justify-between">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.03] px-3 py-1.5 text-xs text-zinc-400 transition-colors hover:border-white/15 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
              Back to home
            </Link>
            <Link href="/" className="flex items-center gap-2 lg:hidden">
              <LogoMark className="h-7 w-7" />
              <span className="text-sm font-semibold tracking-[-0.02em]">Agent-FAQ</span>
            </Link>
          </div>

          <div className="flex flex-1 items-center justify-center py-10">
            <motion.div
              initial={shouldReduceMotion ? false : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
              className={wide ? "w-full max-w-lg" : "w-full max-w-[400px]"}
            >
              <h1 className="text-[1.75rem] font-semibold tracking-[-0.035em] text-white">{title}</h1>
              {subtitle && <p className="mt-2 text-sm leading-relaxed text-zinc-400">{subtitle}</p>}
              <div className="mt-8">{children}</div>
            </motion.div>
          </div>
        </main>
      </div>
    </div>
  );
}

export default AuthShell;
