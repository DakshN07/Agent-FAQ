"use client";

import React, { useEffect } from "react";
import { usePathname } from "next/navigation";
import Lenis from "lenis";

export default function LenisProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  useEffect(() => {
    // The dashboard uses its own scrollable surfaces (<main>, sidebar, dialogs).
    // Running global Lenis there intercepts wheel events and blocks those areas
    // from scrolling natively, so keep smooth document scrolling off app routes.
    if (pathname.startsWith("/dashboard")) return;

    const lenis = new Lenis({
      duration: 1.2,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)), // physics-based exponential decay easing
      touchMultiplier: 2,
      infinite: false,
      allowNestedScroll: true,
    });

    let rafId = 0;

    function raf(time: number) {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    }

    rafId = requestAnimationFrame(raf);

    return () => {
      cancelAnimationFrame(rafId);
      lenis.destroy();
    };
  }, [pathname]);

  return <>{children}</>;
}
