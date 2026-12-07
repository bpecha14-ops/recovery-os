"use client";

// Router-driven pageview beacon for the App Router: fires once per
// real page view (initial mount + every pathname change), not on
// client-side re-renders. Query strings are stripped so URLs stay
// coarse (route paths only).
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { track } from "@/lib/track";

export function PageViewTracker() {
  const pathname = usePathname();
  const last = useRef<string | null>(null);

  useEffect(() => {
    if (!pathname || last.current === pathname) return;
    last.current = pathname;
    track("pageview", { route: pathname });
  }, [pathname]);

  return null;
}
