"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  motion,
  useMotionValue,
  useMotionTemplate,
  useSpring,
  useReducedMotion,
  type HTMLMotionProps,
} from "framer-motion";
import { cn } from "@/lib/utils";

/* ==========================================================================
   SpotlightCard
   Tracks the pointer with motion values and paints a radial spotlight on the
   card surface *and* its 1px border mask.
   ========================================================================== */

type SpotlightCardProps = React.HTMLAttributes<HTMLDivElement> & {
  /** RGB triplet for the spotlight glow. Defaults to electric indigo. */
  spotlightColor?: string;
  /** Spotlight radius in px. */
  spotlightRadius?: number;
  /** Disable the pointer tracking (e.g. static cards). */
  interactive?: boolean;
};

export function SpotlightCard({
  children,
  className,
  spotlightColor = "99, 102, 241",
  spotlightRadius = 450,
  interactive = true,
  onMouseMove,
  ...rest
}: SpotlightCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const mouseX = useMotionValue(-500);
  const mouseY = useMotionValue(-500);
  const shouldReduceMotion = useReducedMotion();

  function handleMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    onMouseMove?.(e);
    if (!interactive || shouldReduceMotion || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    mouseX.set(e.clientX - rect.left);
    mouseY.set(e.clientY - rect.top);
  }

  function handleMouseLeave(e: React.MouseEvent<HTMLDivElement>) {
    mouseX.set(-500);
    mouseY.set(-500);
    onMouseMove?.(e);
  }

  const background = useMotionTemplate`radial-gradient(${spotlightRadius}px circle at ${mouseX}px ${mouseY}px, rgba(${spotlightColor}, 0.13), transparent 80%)`;
  const borderBackground = useMotionTemplate`radial-gradient(${Math.round(spotlightRadius * 0.7)}px circle at ${mouseX}px ${mouseY}px, rgba(${spotlightColor}, 0.65), transparent 75%)`;

  return (
    <div
      ref={ref}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={cn(
        "group relative overflow-hidden rounded-2xl border border-white/[0.07] bg-[#0b0c10]",
        "shadow-[inset_0_1px_0_0_rgba(255,255,255,0.07)] transition-colors duration-300",
        interactive && "hover:border-white/[0.14]",
        className
      )}
      {...rest}
    >
      {interactive && !shouldReduceMotion && (
        <>
          {/* Surface spotlight */}
          <motion.div
            aria-hidden
            className="pointer-events-none absolute inset-0 z-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
            style={{ background }}
          />
          {/* Border spotlight mask */}
          <motion.div
            aria-hidden
            className="pointer-events-none absolute inset-0 z-20 rounded-2xl opacity-0 transition-opacity duration-300 group-hover:opacity-100"
            style={{
              background: borderBackground,
              padding: 1,
              WebkitMask: "linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)",
              WebkitMaskComposite: "xor",
              maskComposite: "exclude",
            }}
          />
        </>
      )}
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
}

/* ==========================================================================
   MagneticButton
   Primary CTA with subtle pointer attraction + a traveling border-beam
   shimmer on hover. Renders an <a> when `href` is supplied.
   ========================================================================== */

type MagneticVariant = "primary" | "secondary" | "ghost" | "outline" | "danger";
type MagneticSize = "sm" | "md" | "lg";

type CommonMagneticProps = {
  children: React.ReactNode;
  variant?: MagneticVariant;
  size?: MagneticSize;
  className?: string;
  /** How strongly the button follows the pointer (px of max travel). */
  pull?: number;
  /** Extra props forwarded to the underlying element. */
  disabled?: boolean;
  title?: string;
  "aria-label"?: string;
  "data-cursor"?: string;
};

type MagneticButtonProps = CommonMagneticProps &
  Omit<HTMLMotionProps<"button">, keyof CommonMagneticProps> & {
    href?: string;
    target?: string;
    rel?: string;
  };

const VARIANT_CLASSES: Record<MagneticVariant, string> = {
  primary:
    "text-white bg-gradient-to-b from-indigo-500 to-indigo-600 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.18),0_10px_30px_-10px_rgba(99,102,241,0.75)] hover:from-indigo-400 hover:to-indigo-500",
  secondary:
    "text-white bg-white/[0.045] border border-white/10 hover:bg-white/[0.08] hover:border-white/20 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]",
  outline:
    "text-zinc-200 bg-transparent border border-white/10 hover:border-white/20 hover:bg-white/[0.04]",
  ghost: "text-zinc-300 hover:text-white hover:bg-white/[0.05]",
  danger:
    "text-white bg-gradient-to-b from-rose-500 to-rose-600 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.15),0_10px_30px_-12px_rgba(244,63,94,0.65)] hover:from-rose-400 hover:to-rose-500",
};

const SIZE_CLASSES: Record<MagneticSize, string> = {
  sm: "text-xs px-3.5 py-2 gap-1.5",
  md: "text-sm px-5 py-2.5 gap-2",
  lg: "text-sm px-7 py-3.5 gap-2.5",
};

export function MagneticButton({
  children,
  variant = "primary",
  size = "md",
  className,
  pull = 6,
  href,
  disabled,
  type,
  onClick,
  target,
  rel,
  ...rest
}: MagneticButtonProps) {
  const ref = useRef<HTMLElement | null>(null);
  const shouldReduceMotion = useReducedMotion();
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const x = useSpring(rawX, { stiffness: 320, damping: 22, mass: 0.4 });
  const y = useSpring(rawY, { stiffness: 320, damping: 22, mass: 0.4 });

  function handleMove(e: React.MouseEvent) {
    if (shouldReduceMotion || disabled || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const relX = (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
    const relY = (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
    rawX.set(Math.max(-1, Math.min(1, relX)) * pull);
    rawY.set(Math.max(-1, Math.min(1, relY)) * pull);
  }

  function handleLeave() {
    rawX.set(0);
    rawY.set(0);
  }

  const classes = cn(
    "group relative inline-flex items-center justify-center overflow-hidden rounded-full font-medium tracking-[-0.01em]",
    "transition-colors duration-200 select-none whitespace-nowrap",
    "disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none",
    VARIANT_CLASSES[variant],
    SIZE_CLASSES[size],
    className
  );

  const inner = (
    <>
      {variant !== "ghost" && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 -translate-x-full rounded-full opacity-0 transition-opacity duration-200 group-hover:animate-[beam_1.5s_linear_infinite] group-hover:opacity-100 beam-shimmer"
        />
      )}
      <span className="relative z-10 inline-flex items-center gap-2">{children}</span>
    </>
  );

  if (href) {
    return (
      <motion.a
        ref={ref as React.Ref<HTMLAnchorElement>}
        href={href}
        target={target}
        rel={rel}
        style={{ x, y }}
        onMouseMove={handleMove}
        onMouseLeave={handleLeave}
        className={classes}
        data-cursor="magnetic"
        {...(rest as HTMLMotionProps<"a">)}
      >
        {inner}
      </motion.a>
    );
  }

  return (
    <motion.button
      ref={ref as React.Ref<HTMLButtonElement>}
      type={type ?? "button"}
      disabled={disabled}
      onClick={onClick}
      style={{ x, y }}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      whileTap={shouldReduceMotion ? undefined : { scale: 0.97 }}
      className={classes}
      data-cursor="magnetic"
      {...(rest as HTMLMotionProps<"button">)}
    >
      {inner}
    </motion.button>
  );
}

/* ==========================================================================
   AmbientBackground
   Faint dot-grid + slow drifting indigo/cyan volumetric mesh glow.
   ========================================================================== */

export function AmbientBackground({
  className,
  grid = true,
  aurora = true,
}: {
  className?: string;
  grid?: boolean;
  aurora?: boolean;
}) {
  return (
    <div aria-hidden className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}>
      {aurora && (
        <>
          <div className="aurora-blob absolute -top-[22%] left-[8%] h-[520px] w-[520px] rounded-full bg-indigo-600/[0.13]" />
          <div
            className="aurora-blob absolute top-[18%] right-[2%] h-[560px] w-[560px] rounded-full bg-cyan-500/[0.07]"
            style={{ animationDelay: "-6s", animationDuration: "22s" }}
          />
          <div
            className="aurora-blob absolute bottom-[-25%] left-[30%] h-[480px] w-[480px] rounded-full bg-violet-600/[0.08]"
            style={{ animationDelay: "-11s", animationDuration: "26s" }}
          />
        </>
      )}
      {grid && <div className="dot-grid absolute inset-0" />}
    </div>
  );
}

/* ==========================================================================
   CountUp — animated tabular-nums counter
   ========================================================================== */

export function CountUp({
  value,
  duration = 1.1,
  decimals = 0,
  suffix = "",
  prefix = "",
  className,
}: {
  value: number;
  duration?: number;
  decimals?: number;
  suffix?: string;
  prefix?: string;
  className?: string;
}) {
  const shouldReduceMotion = useReducedMotion();
  const [display, setDisplay] = useState(shouldReduceMotion ? value : 0);
  const startedRef = useRef(false);

  useEffect(() => {
    if (shouldReduceMotion) {
      setDisplay(value);
      return;
    }
    if (startedRef.current) {
      setDisplay(value);
      return;
    }
    startedRef.current = true;
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / (duration * 1000));
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(value * eased);
      if (t < 1) frame = requestAnimationFrame(tick);
      else setDisplay(value);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, duration, shouldReduceMotion]);

  const formatted = display.toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  return (
    <span className={cn("tnum", className)}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

/* ==========================================================================
   relativeTime helper shared by dashboard surfaces
   ========================================================================== */

export function relativeTime(input?: string | number | Date | null): string {
  if (!input) return "—";
  const date = new Date(input);
  if (Number.isNaN(date.getTime())) return "—";
  const diff = Date.now() - date.getTime();
  const sec = Math.max(1, Math.floor(diff / 1000));
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}d ago`;
  return date.toLocaleDateString();
}
