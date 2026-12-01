"use client";

import { useEffect, useRef } from "react";

/**
 * AmbientBackground — the living backdrop, v6 "Living City".
 *
 * A deep-night Los Angeles photograph (public/night-la-v2.jpg) filling
 * the whole viewport, reading like a fragment of paused-live video:
 * the city itself is ALIVE, and the camera is almost — almost — still.
 *
 * What moves, and nothing else (user contract: NO moving light lines
 * across the middle of the screen — no particle rivers, no traffic
 * trails, no streaks; those were removed for good in v6):
 *
 *   canvas, city layer (parallax 1:1 with the photo):
 *     – WINDOW TWINKLE: a field of tiny warm/cool window lights across
 *       the city band that slowly turn on, dim and re-light, the way a
 *       real skyline does over minutes — compressed to seconds
 *     – CITY GLOW BREATHING: wide soft amber halos over the districts
 *       that swell and fade out of phase, like heat haze over lights
 *     – DRIFTING HAZE: two very soft cool veils sliding along the
 *       horizon at a few pixels per second
 *     – TOWER BEACONS: slow red aircraft-warning pulses pinned to the
 *       upper skyline
 *
 *   canvas, sky layer (0.35× parallax — reads as farther away):
 *     – faint stars, twinkling above the city glow
 *     – airliners the way LAX approaches look: tiny, distant, a soft
 *       red beacon pulse and a double white strobe
 *
 *   the camera:
 *     – BREATHE: the photo scales 1.012 → 1.024 on a ~26s ease, the
 *       almost-imperceptible drift of locked-off footage
 *     – PARALLAX: on pointer-fine devices the photo (and its glued
 *       city layer) lean up to ±6px toward the cursor, eased — the
 *       "interactive wallpaper" feel
 *
 * Performance contract: one canvas, DPR ≤ 1.75, rAF capped at ~40fps,
 * paused when the tab hides, one static frame under reduced motion;
 * every glow is a pre-rendered sprite blit (zero per-frame gradient
 * objects), windows are fillRect — the whole frame stays far under
 * budget even on mid-tier laptops.
 */

type Star = { x: number; y: number; r: number; phase: number; speed: number };
type Win = {
  x: number;
  y: number;
  s: number;
  phase: number;
  /** Micro-flicker speed (rad/s). */
  speed: number;
  /** Slow occupancy speed (rad/s) — how often the window re-lights. */
  occSpeed: number;
  base: number;
  warm: boolean;
};
type Beacon = { x: number; y: number; phase: number };
type Haze = { x: number; y: number; r: number; vx: number; alpha: number };
type Plane = { x: number; y: number; vx: number; phase: number; life: number; max: number };

/** The cropped photograph's pixel size — keeps the cover mapping exact. */
const IMG_W = 1621;
const IMG_H = 1080;

/** City band of the photograph (fractions): skyline tops to the frame
 *  bottom. Window lights are seeded inside; beacons pin to the top. */
const CITY_TOP = 0.655;
const CITY_BOT = 0.965;

/** Beacon pins, in photograph fractions — upper skyline positions. */
const BEACONS: Array<[number, number]> = [
  [0.13, 0.662],
  [0.3, 0.638],
  [0.52, 0.657],
  [0.71, 0.646],
  [0.88, 0.664],
];

/** Soft radial glow sprite, pre-rendered once per color. */
const makeGlowSprite = (r: number, g: number, b: number) => {
  const s = document.createElement("canvas");
  s.width = 256;
  s.height = 256;
  const ctx = s.getContext("2d");
  if (!ctx) return s;
  const grad = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 1)`);
  grad.addColorStop(0.4, `rgba(${r}, ${g}, ${b}, 0.38)`);
  grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  return s;
};

export function AmbientBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const photoRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const photo = photoRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const finePointer = window.matchMedia("(pointer: fine)").matches;
    let raf = 0;
    let w = 0;
    let h = 0;
    let stars: Star[] = [];
    let windows: Win[] = [];
    let beacons: Beacon[] = [];
    let haze: Haze[] = [];
    let planeA: Plane | null = null;
    let planeB: Plane | null = null;
    let nextA = 6;
    let nextB = 34;

    const rand = (min: number, max: number) => min + Math.random() * (max - min);

    /** Photo fraction -> viewport pixel: the exact transform CSS
     *  background-size: cover + background-position: center 100%
     *  (bottom anchor) applies to the image, so canvas lights sit on
     *  the photo's city on every viewport. */
    let cover = { s: 1, ox: 0, oy: 0 };
    const mapPoint = (fx: number, fy: number) => ({
      x: cover.ox + fx * IMG_W * cover.s,
      y: cover.oy + fy * IMG_H * cover.s,
    });

    // Pre-rendered glow sprites (amber city breath, cool haze).
    const cityGlow = makeGlowSprite(255, 176, 88);
    const hazeGlow = makeGlowSprite(148, 178, 214);

    /** District glow centers: three out-of-phase breaths over the
     *  city band, reseeded on resize. */
    let breaths: Array<{ x: number; y: number; r: number; phase: number; speed: number }> = [];

    const seed = () => {
      const small = w < 768;
      stars = Array.from({ length: small ? 14 : 30 }, () => ({
        x: Math.random() * w,
        y: Math.random() * h * 0.3,
        r: rand(0.5, 1.5),
        phase: rand(0, Math.PI * 2),
        speed: rand(0.4, 1.4),
      }));
      // Window lights across the city band. Each window is
      // independent: slow occupancy (on/off over tens of seconds)
      // plus a micro-flicker while lit.
      const count = small ? 70 : 130;
      windows = Array.from({ length: count }, () => {
        const p = mapPoint(rand(0.02, 0.98), rand(CITY_TOP + 0.01, CITY_BOT));
        return {
          x: p.x,
          y: p.y,
          s: rand(1, 2.3) * Math.max(0.8, cover.s),
          phase: rand(0, Math.PI * 2),
          speed: rand(0.5, 1.6),
          occSpeed: rand(0.05, 0.16),
          base: rand(0.28, 0.72),
          warm: Math.random() < 0.68,
        };
      });
      beacons = BEACONS.map(([fx, fy]) => {
        const p = mapPoint(fx, fy);
        return { x: p.x, y: p.y, phase: rand(0, Math.PI * 2) };
      });
      breaths = [
        { x: w * 0.24, y: h * 0.8, r: w * 0.34, phase: 0, speed: 0.12 },
        { x: w * 0.55, y: h * 0.84, r: w * 0.38, phase: 2.1, speed: 0.09 },
        { x: w * 0.8, y: h * 0.79, r: w * 0.32, phase: 4.2, speed: 0.14 },
      ];
      haze = [
        { x: w * 0.2, y: h * 0.68, r: w * 0.3, vx: 5, alpha: 0.05 },
        { x: w * 0.7, y: h * 0.63, r: w * 0.36, vx: -3.5, alpha: 0.045 },
      ];
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // CSS anchor is center 100% (bottom): on wide screens cover
      // crops the SKY, never the city band.
      const s = Math.max(w / IMG_W, h / IMG_H);
      cover = { s, ox: (w - IMG_W * s) / 2, oy: h - IMG_H * s };
      seed();
      if (reduced) draw(0);
    };

    const drawDot = (x: number, y: number, r: number, fill: string) => {
      ctx.beginPath();
      ctx.fillStyle = fill;
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    };

    /* Pointer parallax target/current (px). City layer leans the full
     * amount; the sky leans 0.35× — reads as distance. */
    const target = { x: 0, y: 0 };
    const cur = { x: 0, y: 0 };
    const MAX_LEAN = 6;
    const onMove = (e: PointerEvent) => {
      target.x = (e.clientX / w - 0.5) * 2 * MAX_LEAN;
      target.y = (e.clientY / h - 0.5) * 2 * MAX_LEAN;
    };

    /* Airliner: tiny distant dot crossing the sky — a soft red beacon
     * pulse plus a double white strobe, no fuselage. */
    const spawnPlane = (): Plane => {
      const fromLeft = Math.random() < 0.5;
      const vx = (fromLeft ? 1 : -1) * rand(26, 48);
      return {
        x: fromLeft ? -14 : w + 14,
        y: h * rand(0.06, 0.36),
        vx,
        phase: Math.random() * 7,
        life: 0,
        max: (w + 40) / Math.abs(vx),
      };
    };

    const drawPlane = (p: Plane, t: number, dt: number) => {
      p.x += p.vx * dt;
      p.life += dt;
      const cyc = (t / 1.4 + p.phase) % 1;
      if (cyc < 0.035 || (cyc > 0.085 && cyc < 0.12)) {
        drawDot(p.x, p.y, 2.0, "rgba(244, 250, 255, 0.95)");
        drawDot(p.x, p.y, 4.5, "rgba(220, 236, 255, 0.28)");
      } else {
        drawDot(p.x, p.y, 0.8, "rgba(228, 238, 250, 0.30)");
      }
    };

    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h);

      /* Camera: breathe (a ~26s ease between 1.012 and 1.024) + eased
       * parallax lean. The photo and the canvas city layer share the
       * SAME transform (translate + scale around the viewport center),
       * so window lights stay glued to the buildings as the camera
       * breathes and leans. */
      const breathe = 1.012 + 0.012 * (0.5 + 0.5 * Math.sin(t * 0.24));
      if (photo) {
        photo.style.transform = `translate3d(${cur.x.toFixed(2)}px, ${cur.y.toFixed(2)}px, 0) scale(${breathe.toFixed(4)})`;
      }
      const applyCam = (par: number) => {
        // Mirror of the photo's transform for the canvas: translate by
        // par×lean, then scale by `breathe` about the viewport center.
        ctx.translate(w / 2 + cur.x * par, h / 2 + cur.y * par);
        ctx.scale(breathe, breathe);
        ctx.translate(-w / 2, -h / 2);
      };

      /* ---- sky layer (0.35× parallax: farther away) ---- */
      ctx.save();
      applyCam(0.35);
      for (const s of stars) {
        const a = 0.18 + 0.4 * (0.5 + 0.5 * Math.sin(t * s.speed + s.phase));
        drawDot(s.x, s.y, s.r, `rgba(226, 232, 240, ${a.toFixed(3)})`);
      }
      ctx.restore();

      /* ---- city layer (1:1 with the photo) ---- */
      ctx.save();
      applyCam(1);

      // District glow breathing — additive, out of phase.
      ctx.globalCompositeOperation = "screen";
      for (const b of breaths) {
        const a = 0.05 + 0.04 * (0.5 + 0.5 * Math.sin(t * b.speed + b.phase));
        ctx.globalAlpha = a;
        ctx.drawImage(cityGlow, b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
      }

      // Drifting haze — two soft cool veils sliding along the horizon.
      const dt = 1 / 40;
      for (const hz of haze) {
        hz.x += hz.vx * dt;
        if (hz.vx > 0 && hz.x - hz.r > w) hz.x = -hz.r;
        if (hz.vx < 0 && hz.x + hz.r < 0) hz.x = w + hz.r;
        ctx.globalAlpha = hz.alpha;
        ctx.drawImage(hazeGlow, hz.x - hz.r, hz.y - hz.r, hz.r * 2, hz.r * 2);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";

      // Window twinkle: slow occupancy (windows re-light over tens of
      // seconds) × micro-flicker while lit. fillRect = cheapest blit.
      for (const win of windows) {
        const occ = 0.5 + 0.5 * Math.sin(t * win.occSpeed + win.phase);
        const smooth = occ * occ * (3 - 2 * occ);
        const flick = 0.85 + 0.15 * Math.sin(t * win.speed + win.phase * 3);
        const a = win.base * (0.12 + 0.88 * smooth) * flick;
        ctx.fillStyle = win.warm
          ? `rgba(255, 216, 170, ${a.toFixed(3)})`
          : `rgba(186, 222, 255, ${(a * 0.9).toFixed(3)})`;
        ctx.fillRect(win.x, win.y, win.s, win.s);
      }

      // Tower beacons: slow red aircraft-warning pulses.
      for (const bc of beacons) {
        const p = 0.5 + 0.5 * Math.sin(t * 0.9 + bc.phase);
        const flash = p * p * p * p;
        drawDot(bc.x, bc.y, 1.5, `rgba(255, 76, 60, ${(0.18 + 0.75 * flash).toFixed(3)})`);
        drawDot(bc.x, bc.y, 5, `rgba(255, 60, 45, ${(0.1 * flash).toFixed(3)})`);
      }
      ctx.restore();

      /* ---- airliners (sky layer) ---- */
      ctx.save();
      applyCam(0.35);
      if (!planeA) planeA = spawnPlane();
      if (planeA) {
        drawPlane(planeA, t, dt);
        if (planeA.life >= planeA.max || planeA.x < -30 || planeA.x > w + 30) {
          planeA = null;
          nextA = t + rand(14, 30);
        }
      }
      if (!planeB && t > nextB) planeB = spawnPlane();
      if (planeB) {
        drawPlane(planeB, t, dt);
        if (planeB.life >= planeB.max || planeB.x < -30 || planeB.x > w + 30) {
          planeB = null;
          nextB = t + rand(22, 48);
        }
      }
      ctx.restore();
    };

    let last = 0;
    const loop = (now: number) => {
      const t = now / 1000;
      // Ease the parallax lean every frame (cheap), cap draws at
      // ~40fps — background motion never needs more.
      cur.x += (target.x - cur.x) * 0.045;
      cur.y += (target.y - cur.y) * 0.045;
      if (now - last >= 24) {
        last = now;
        draw(t);
      }
      raf = requestAnimationFrame(loop);
    };

    resize();
    let resizeTimer = 0;
    const onResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(resize, 180);
    };
    window.addEventListener("resize", onResize);
    if (finePointer && !reduced) {
      window.addEventListener("pointermove", onMove, { passive: true });
    }

    if (!reduced) {
      raf = requestAnimationFrame(loop);
      const onVisibility = () => {
        cancelAnimationFrame(raf);
        if (!document.hidden) {
          last = 0;
          raf = requestAnimationFrame(loop);
        }
      };
      document.addEventListener("visibilitychange", onVisibility);
      return () => {
        cancelAnimationFrame(raf);
        window.clearTimeout(resizeTimer);
        window.removeEventListener("resize", onResize);
        window.removeEventListener("pointermove", onMove);
        document.removeEventListener("visibilitychange", onVisibility);
      };
    }
    // Reduced motion: static frame only, no loop, no parallax — but
    // still set the photo's breathed base so edges stay even.
    if (photo) photo.style.transform = "scale(1.012)";
    return () => {
      window.clearTimeout(resizeTimer);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onMove);
    };
  }, []);

  return (
    <div className="city-root" aria-hidden="true">
      {/* L1 — the night panorama, edge to edge; JS breathes the camera. */}
      <div ref={photoRef} className="city-photo" />
      {/* L2 — the navy readability veil: dims the photo for text while
          the living layer above stays bright, like lights through haze. */}
      <div className="city-scrim" />
      <div className="city-vignette" />
      {/* L3 — living layer ABOVE the veil: stars, window twinkle, city
          glow, haze, beacons, airliners. */}
      <canvas ref={canvasRef} className="city-living" />
      {/* L4 — film grain: tactile finish. */}
      <div className="city-grain" />
    </div>
  );
}
