"use client";

import { useEffect, useState } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from "framer-motion";

type CursorVariant =
  | { kind: "default" }
  | { kind: "magnetic" }
  | { kind: "pill"; label: string }
  | { kind: "hidden" };

const SPRING = { stiffness: 500, damping: 28, mass: 0.35 };

/**
 * Desktop-only context-aware cursor follower.
 *
 * - Default: 8px luminous dot + hairline ring
 * - Links / buttons / [data-cursor="magnetic"]: magnetic halo
 * - [data-cursor="inspect"] / [data-cursor="reply"]: morphs into a pill badge
 * - Text inputs: disabled so the native caret takes over
 * - Touch devices (`pointer: coarse`) and prefers-reduced-motion: never mounted
 */
export default function CustomCursor() {
  const [enabled, setEnabled] = useState(false);
  const [visible, setVisible] = useState(false);
  const [pressed, setPressed] = useState(false);
  const [variant, setVariant] = useState<CursorVariant>({ kind: "default" });

  const shouldReduceMotion = useReducedMotion();
  const x = useMotionValue(-100);
  const y = useMotionValue(-100);
  const ringX = useSpring(x, SPRING);
  const ringY = useSpring(y, SPRING);

  // Feature-detect a fine pointer. Never activate on touch / reduced motion.
  useEffect(() => {
    if (shouldReduceMotion) return;
    const mq = window.matchMedia("(pointer: fine)");
    const update = () => setEnabled(mq.matches && window.innerWidth >= 768);
    update();
    mq.addEventListener("change", update);
    window.addEventListener("resize", update);
    return () => {
      mq.removeEventListener("change", update);
      window.removeEventListener("resize", update);
    };
  }, [shouldReduceMotion]);

  useEffect(() => {
    if (!enabled) return;
    document.documentElement.classList.add("cursor-custom-active");

    const onMove = (e: PointerEvent) => {
      x.set(e.clientX);
      y.set(e.clientY);
      setVisible(true);
    };
    const onLeave = () => setVisible(false);
    const onEnter = () => setVisible(true);
    const onDown = () => setPressed(true);
    const onUp = () => setPressed(false);

    const resolveVariant = (target: EventTarget | null): CursorVariant => {
      if (!(target instanceof Element)) return { kind: "default" };
      const explicit = target.closest<HTMLElement>("[data-cursor]");
      if (explicit) {
        const value = explicit.dataset.cursor;
        if (value === "inspect" || value === "reply") {
          return { kind: "pill", label: explicit.dataset.cursorLabel || (value === "inspect" ? "Inspect" : "Reply") };
        }
        if (value === "text" || value === "disabled" || value === "hidden") return { kind: "hidden" };
        if (value === "magnetic") return { kind: "magnetic" };
        if (value === "default") return { kind: "default" };
      }
      if (target.closest("input, textarea, select, [contenteditable='true']")) {
        return { kind: "hidden" };
      }
      if (target.closest("a, button, [role='button'], summary, label[for]")) {
        return { kind: "magnetic" };
      }
      return { kind: "default" };
    };

    const onOver = (e: PointerEvent) => {
      if (e.pointerType && e.pointerType !== "mouse") return;
      setVariant(resolveVariant(e.target));
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    window.addEventListener("pointerup", onUp, { passive: true });
    window.addEventListener("pointerover", onOver, { passive: true });
    document.addEventListener("mouseleave", onLeave);
    document.addEventListener("mouseenter", onEnter);

    return () => {
      document.documentElement.classList.remove("cursor-custom-active");
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointerover", onOver);
      document.removeEventListener("mouseleave", onLeave);
      document.removeEventListener("mouseenter", onEnter);
    };
  }, [enabled, x, y]);

  if (!enabled) return null;

  const hidden = !visible || variant.kind === "hidden";
  const isPill = variant.kind === "pill";
  const isMagnetic = variant.kind === "magnetic";

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[10000]">
      {/* Outer spring-physics ring / pill */}
      <motion.div
        className="absolute left-0 top-0 flex items-center justify-center"
        style={{ x: ringX, y: ringY, translateX: "-50%", translateY: "-50%" }}
      >
        <AnimatePresence mode="wait" initial={false}>
          {hidden ? (
            <motion.div
              key="hidden"
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: 0, scale: 0.6 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.12 }}
              className="h-7 w-7 rounded-full border border-white/20"
            />
          ) : isPill ? (
            <motion.div
              key="pill"
              initial={{ opacity: 0, scale: 0.7 }}
              animate={{ opacity: 1, scale: pressed ? 0.94 : 1 }}
              exit={{ opacity: 0, scale: 0.7 }}
              transition={{ type: "spring", stiffness: 420, damping: 30 }}
              className="flex items-center gap-1.5 rounded-full border border-indigo-300/30 bg-indigo-500/90 px-3 py-1.5 text-[10px] font-mono font-semibold uppercase tracking-[0.14em] text-white shadow-[0_8px_24px_-6px_rgba(99,102,241,0.8)] backdrop-blur-sm"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-white/90" />
              {variant.label}
            </motion.div>
          ) : (
            <motion.div
              key="ring"
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{
                opacity: 1,
                scale: pressed ? 0.82 : 1,
                width: isMagnetic ? 46 : 28,
                height: isMagnetic ? 46 : 28,
                backgroundColor: isMagnetic ? "rgba(99,102,241,0.14)" : "rgba(255,255,255,0)",
                borderColor: isMagnetic ? "rgba(165,180,252,0.45)" : "rgba(255,255,255,0.22)",
              }}
              exit={{ opacity: 0, scale: 0.6 }}
              transition={{ type: "spring", stiffness: 420, damping: 30 }}
              className="rounded-full border backdrop-blur-[1px]"
            />
          )}
        </AnimatePresence>
      </motion.div>

      {/* Exact-pointer luminous dot */}
      <motion.div
        className="absolute left-0 top-0"
        style={{ x, y, translateX: "-50%", translateY: "-50%" }}
      >
        <motion.div
          animate={{
            opacity: hidden || isPill ? 0 : 1,
            scale: pressed ? 0.65 : isMagnetic ? 0.75 : 1,
          }}
          transition={{ duration: 0.12 }}
          className="h-2 w-2 rounded-full bg-white shadow-[0_0_10px_2px_rgba(165,180,252,0.75)]"
        />
      </motion.div>
    </div>
  );
}
