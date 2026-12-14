"use client";

// CivicClaim (heritage codebase name: RecoveryOS) — shared visual effects ("Golden Stream" design system).
// Physics-based motion DNA from Linear / Lusion, applied with restraint.

import { AnimatePresence, motion, useSpring, useTransform } from "framer-motion";
import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type CSSProperties,
} from "react";
import { useReducedMotionSafe } from "@/lib/use-reduced-motion-safe";

/* ------------------------------------------------------------------ */
/* CountUp — money figures that count up when scrolled into view.     */
/* ------------------------------------------------------------------ */

interface CountUpProps {
  to: number;
  format?: (n: number) => string;
  duration?: number; // seconds
  delay?: number; // seconds
  className?: string;
  /**
   * Render the REAL value in the server HTML instead of a zero.
   * Crawlers and no-JS visitors then see "$70B", never "$0B". The
   * count-up only plays when the counter enters the viewport AFTER
   * hydration; a counter already on screen at load keeps its value —
   * replaying 0→to over a server-rendered figure would read as a glitch.
   */
  ssrValue?: boolean;
}

const defaultFormat = (n: number) => Math.round(n).toLocaleString("en-US");

export function CountUp({
  to,
  format = defaultFormat,
  duration = 1.6,
  delay = 0,
  className,
  ssrValue = false,
}: CountUpProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const [started, setStarted] = useState(false);
  // Initial render must match the server exactly (hydration-safe):
  // with ssrValue both render format(to), without it both render format(0).
  const [display, setDisplay] = useState(() => format(ssrValue ? to : 0));
  const reduce = useReducedMotionSafe();
  // Keep the latest formatter without re-triggering the raf cycle —
  // inline arrow props would otherwise reset the count on every render.
  // Synced in an effect (React docs "latest ref" pattern), never during render.
  const formatRef = useRef(format);
  useEffect(() => {
    formatRef.current = format;
  }, [format]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let isFirstCallback = true;
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((e) => e.isIntersecting);
        if (isFirstCallback) {
          isFirstCallback = false;
          // Visible before JS attached (i.e. in the first paint): with
          // ssrValue the real figure is already on screen — keep it.
          if (visible && ssrValue) {
            io.disconnect();
            return;
          }
        }
        if (visible) {
          setStarted(true);
          io.disconnect();
        }
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ssrValue]);

  useEffect(() => {
    if (!started) return;
    if (reduce) {
      setDisplay(formatRef.current(to));
      return;
    }
    let raf = 0;
    let startTime: number | null = null;
    const tick = (t: number) => {
      if (startTime === null) startTime = t;
      const elapsed = Math.max(0, (t - startTime) / 1000 - delay);
      const p = Math.min(1, elapsed / duration);
      // easeOutExpo — dramatic arrival, gentle landing
      const eased = p === 1 ? 1 : 1 - Math.pow(2, -10 * p);
      setDisplay(formatRef.current(to * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [started, to, duration, delay, reduce]);

  return (
    <span ref={ref} className={className}>
      {display}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* AnimatedMoney — a figure that springs to every new value.           */
/* For inputs/calculators where the number changes live.               */
/* ------------------------------------------------------------------ */

interface AnimatedMoneyProps {
  value: number;
  format: (n: number) => string;
  className?: string;
}

export function AnimatedMoney({ value, format, className }: AnimatedMoneyProps) {
  const reduce = useReducedMotionSafe();
  const spring = useSpring(value, { stiffness: 130, damping: 22 });
  const text = useTransform(spring, (v) => format(Math.max(0, v)));

  useEffect(() => {
    // Reduced motion renders the static value directly above.
    spring.set(value);
  }, [value, spring]);

  if (reduce) {
    return <span className={className}>{format(value)}</span>;
  }
  return <motion.span className={className}>{text}</motion.span>;
}

/* ------------------------------------------------------------------ */
/* Spotlight — mouse-following gold glow inside a card (Linear-style).*/
/* ------------------------------------------------------------------ */

interface SpotlightProps {
  children: ReactNode;
  className?: string;
  as?: "div" | "section" | "article";
  style?: CSSProperties;
}

export function Spotlight({ children, className, as = "div", style }: SpotlightProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x: -400, y: -400 });
  const [active, setActive] = useState(false);

  const Tag = motion[as] as typeof motion.div;

  return (
    <Tag
      ref={ref}
      className={className}
      style={style}
      onMouseMove={(e: React.MouseEvent<HTMLDivElement>) => {
        const rect = ref.current?.getBoundingClientRect();
        if (!rect) return;
        setPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
      }}
      onMouseEnter={() => setActive(true)}
      onMouseLeave={() => setActive(false)}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-500"
        style={{
          opacity: active ? 1 : 0,
          background: `radial-gradient(340px circle at ${pos.x}px ${pos.y}px, rgba(251,191,36,0.10), transparent 65%)`,
        }}
      />
      {children}
    </Tag>
  );
}

/* ------------------------------------------------------------------ */
/* Marquee — infinite ticker with edge fade, pauses on hover.         */
/* ------------------------------------------------------------------ */

interface MarqueeProps {
  items: ReactNode[];
  className?: string;
  itemClassName?: string;
}

export function Marquee({ items, className, itemClassName }: MarqueeProps) {
  const doubled = [...items, ...items];
  return (
    <div className={`marquee-paused marquee-mask overflow-hidden ${className ?? ""}`}>
      <div className="animate-marquee flex w-max items-center">
        {doubled.map((item, i) => (
          <div key={i} className={`flex shrink-0 items-center ${itemClassName ?? ""}`}>
            {item}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Reveal — spring-physics entrance, once per viewport pass.          */
/* ------------------------------------------------------------------ */

interface RevealProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  y?: number;
}

export function Reveal({ children, className, delay = 0, y = 22 }: RevealProps) {
  const reduce = useReducedMotionSafe();
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: reduce ? 0 : y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-70px" }}
      transition={
        reduce
          ? { duration: 0.2 }
          : { type: "spring", stiffness: 90, damping: 18, delay }
      }
    >
      {children}
    </motion.div>
  );
}

/* ------------------------------------------------------------------ */
/* LiveClock — a ticking UTC clock. Honest life: the library never     */
/* sleeps, and neither does the clock.                                 */
/* ------------------------------------------------------------------ */

export function LiveClock({ className }: { className?: string }) {
  // Null until mounted: SSR HTML stays a stable placeholder, so the server
  // and client never disagree about the current second (hydration-safe).
  const [now, setNow] = useState<Date | null>(null);
  const reduce = useReducedMotionSafe();

  useEffect(() => {
    const tick = () => setNow(new Date());
    // First tick via rAF: sets the clock on the first frame after mount —
    // hydration-safe (never rendered on the server) without a synchronous
    // setState cascade in the effect body.
    const raf = requestAnimationFrame(tick);
    if (reduce) return () => cancelAnimationFrame(raf);
    const id = setInterval(tick, 1000);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(id);
    };
  }, [reduce]);

  if (!now) {
    return (
      <span className={`tabular ${className ?? ""}`}>
        --:--:--&nbsp;UTC
      </span>
    );
  }

  const time = now.toLocaleTimeString("en-GB", {
    hour12: false,
    timeZone: "UTC",
  });

  return (
    <span className={`tabular ${className ?? ""}`}>
      {time}&nbsp;UTC
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Countdown — live HH:MM:SS ticking toward a deadline (ISO date).     */
/* Used on claim funds: deadlines are the heartbeat of this product.   */
/* ------------------------------------------------------------------ */

export function Countdown({
  to,
  className,
  compact = false,
}: {
  to: string; // ISO date (YYYY-MM-DD); deadline is end of day UTC
  className?: string;
  compact?: boolean;
}) {
  const [now, setNow] = useState<number | null>(null);
  const reduce = useReducedMotionSafe();

  // Null until mounted: the ticking seconds must never render on the server,
  // otherwise hydration always mismatches (server second vs client second).
  useEffect(() => {
    const tick = () => setNow(Date.now());
    // First tick via rAF — hydration-safe, no synchronous setState in the
    // effect body.
    const raf = requestAnimationFrame(tick);
    if (reduce) return () => cancelAnimationFrame(raf);
    const id = setInterval(tick, 1000);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(id);
    };
  }, [reduce]);

  if (now === null) {
    return (
      <span className={`tabular ${className ?? ""}`}>
        {compact ? "–d --:--:--" : "–d&nbsp;--h&nbsp;--m&nbsp;--s"}
      </span>
    );
  }

  const deadline = new Date(`${to}T23:59:59Z`).getTime();
  const diff = Math.max(0, deadline - now);
  const d = Math.floor(diff / 86_400_000);
  const h = Math.floor((diff % 86_400_000) / 3_600_000);
  const m = Math.floor((diff % 3_600_000) / 60_000);
  const s = Math.floor((diff % 60_000) / 1000);
  const pad = (x: number) => String(x).padStart(2, "0");

  if (compact) {
    return (
      <span className={`tabular ${className ?? ""}`}>
        {d}d {pad(h)}:{pad(m)}:{pad(s)}
      </span>
    );
  }
  return (
    <span className={`tabular ${className ?? ""}`}>
      {d}d&nbsp;{pad(h)}h&nbsp;{pad(m)}m&nbsp;{pad(s)}s
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* TypeCycle — words that keep arriving: gold lists that never end.    */
/* ------------------------------------------------------------------ */

export function TypeCycle({
  words,
  className,
  interval = 2200,
}: {
  words: string[];
  className?: string;
  interval?: number;
}) {
  const [i, setI] = useState(0);
  const reduce = useReducedMotionSafe();

  useEffect(() => {
    if (reduce) return;
    const id = setInterval(() => setI((v) => (v + 1) % words.length), interval);
    return () => clearInterval(id);
  }, [reduce, words.length, interval]);

  if (reduce) {
    return <span className={className}>{words[0]}</span>;
  }

  return (
    <span className={`inline-block align-baseline ${className ?? ""}`}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={i}
          initial={{ y: "0.9em", opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: "-0.9em", opacity: 0 }}
          transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
          className="inline-block"
        >
          {words[i]}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
