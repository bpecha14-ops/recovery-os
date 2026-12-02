"use client";

import { useEffect, useRef } from "react";

/**
 * AmbientBackground — the living backdrop, v8 "Night Footage".
 *
 * A deep-night Los Angeles photograph (public/night-la-v2.jpg) filling
 * the whole viewport and reading like a fragment of LIVE footage: the
 * city breathes, traffic crawls on the freeways, a helicopter sweeps
 * by once in a while, and the "camera" drifts the way a real lens does.
 *
 * USER CONTRACT (kept since v6): no moving light LINES across the
 * middle of the screen — no particle rivers, no streaks, no ribbons.
 * Traffic on the freeways is rendered as SHORT head/tail-light POINTS
 * that move a few px per frame and read as distant cars, never as
 * comets; they live DEEP in the city band, along the photo's real
 * freeway corridors.
 *
 *   canvas, city layer (1:1 with the photo):
 *     – WINDOW TWINKLE — 130 warm/cool windows slowly turning on/off
 *       with micro-flicker while lit
 *     – TRAFFIC — tiny head-light (warm) / tail-light (red) dots
 *       flowing along three quadratic freeway curves mapped through
 *       the exact CSS cover transform; each dot is a 1.5–2.5px point
 *       with a 1-frame soft halo, moving 20–60 px per second
 *     – CITY GLOW BREATHING — three out-of-phase amber district halos
 *     – DRIFTING HAZE — two cool veils sliding along the horizon
 *     – TOWER BEACONS — slow red aircraft-warning pulses
 *     – BILLBOARD WASHES — two wide soft color glows that slowly
 *       change hue and intensity, like animated billboards throwing
 *       light onto the haze
 *     – HELICOPTER — rare (every ~70–120s): a dual strobe dot with a
 *       slow sweeping searchlight cone that sweeps the mid-city band
 *       once and leaves
 *
 *   canvas, sky layer (0.35× parallax — farther away):
 *     – faint twinkling stars
 *     – airliners: tiny dots, red beacon + double white strobe,
 *       with real GAPS between arrivals (14–30s / 22–48s)
 *
 *   the camera:
 *     – BREATHE: scale 1.012 → 1.024 on a ~26s ease
 *     – POINTER PARALLAX: ±6px lean toward the cursor (fine pointers)
 *     – SCROLL PAN: scrolling pans the "lens" up to ±10px vertically —
 *       the city shifts against the page like a plate of glass
 *     – EXPOSURE DRIFT: a very slow ±2.5% brightness oscillation on
 *       the photo, the auto-exposure wobble of real footage
 *
 *   the film:
 *     – GRAIN: the noise tile is re-positioned every ~90ms (steps, not
 *       per-frame) — living film grain at zero paint cost
 *
 * Performance contract: one canvas, DPR ≤ 1.75, rAF capped at ~40fps,
 * dt from real elapsed time (tab-throttle-proof), paused when hidden,
 * one static frame under reduced motion; every glow is a pre-rendered
 * sprite blit, windows/traffic are fillRect/arc — the whole frame
 * stays far under budget on mid-tier laptops.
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
/** One traffic dot on a freeway curve. */
type Car = { t: number; speed: number };
type Road = {
  /** Mapped quadratic curve, viewport px. */
  x0: number; y0: number; x1: number; y1: number; x2: number; y2: number;
  scale: number;
  heads: Car[];
  tails: Car[];
};
type Heli = {
  x: number;
  y: number;
  vx: number;
  phase: number;
  life: number;
  max: number;
  /** Searchlight sweep center, follows an ease over life. */
  sweep: number;
  /** Stable ground fraction — fixed at spawn, never re-rolled per frame. */
  groundY: number;
};

/** The cropped photograph's pixel size — keeps the cover mapping exact. */
const IMG_W = 1621;
const IMG_H = 1080;

/** City band of the photograph (fractions). */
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

/** Freeway corridors, in photograph fractions — three curved arteries
 *  deep in the city band (restored from the v5 road survey; mapped
 *  through the same cover transform as every other pin). */
const ROADS: Array<{ fx0: number; fy0: number; fx1: number; fy1: number; fx2: number; fy2: number; scale: number }> = [
  { fx0: -0.03, fy0: 0.755, fx1: 0.5, fy1: 0.728, fx2: 1.03, fy2: 0.758, scale: 0.75 },
  { fx0: -0.03, fy0: 0.845, fx1: 0.45, fy1: 0.81, fx2: 1.03, fy2: 0.858, scale: 1.0 },
  { fx0: -0.03, fy0: 0.925, fx1: 0.52, fy1: 0.9, fx2: 1.03, fy2: 0.948, scale: 1.28 },
];

/** Billboard wash pins (photograph fractions) — wide color glows. */
const BOARDS: Array<{ fx: number; fy: number; hueA: string; hueB: string; phase: number }> = [
  { fx: 0.32, fy: 0.72, hueA: "rgba(120, 190, 255, ", hueB: "rgba(200, 130, 255, ", phase: 1.2 },
  { fx: 0.68, fy: 0.78, hueA: "rgba(255, 140, 190, ", hueB: "rgba(120, 220, 200, ", phase: 4.4 },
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
  const grainRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const photo = photoRef.current;
    const grain = grainRef.current;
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
    let roads: Road[] = [];
    let planeA: Plane | null = null;
    let planeB: Plane | null = null;
    let heli: Heli | null = null;
    let nextA = 6;
    let nextB = 34;
    let nextHeli = 40;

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

    // Pre-rendered glow sprites: amber city breath, cool haze, plus a
    // white searchlight pair (wide pool + brighter core) for the heli.
    const cityGlow = makeGlowSprite(255, 176, 88);
    const hazeGlow = makeGlowSprite(148, 178, 214);
    const searchGlow = makeGlowSprite(235, 242, 255);
    const searchCore = makeGlowSprite(250, 252, 255);

    // Billboard wash sprites — one per hue, pre-rendered.
    const boardSprites = BOARDS.map((bd) => {
      const rgb = (hue: string) => hue.match(/\d+/g)!.map(Number) as [number, number, number];
      return [makeGlowSprite(...rgb(bd.hueA)), makeGlowSprite(...rgb(bd.hueB))];
    });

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
      // Freeways: map the photo-fraction corridors to viewport curves
      // and seed both directions with sparse moving dots.
      roads = ROADS.map((rd) => {
        const a = mapPoint(rd.fx0, rd.fy0);
        const b = mapPoint(rd.fx1, rd.fy1);
        const c = mapPoint(rd.fx2, rd.fy2);
        const laneCars = (n: number): Car[] =>
          Array.from({ length: n }, () => ({
            t: Math.random(),
            speed: rand(0.85, 1.2) * (0.024 + 0.026 * rd.scale),
          }));
        const n = small ? Math.max(4, Math.round(9 * rd.scale)) : Math.max(6, Math.round(14 * rd.scale));
        return { ...rd, x0: a.x, y0: a.y, x1: b.x, y1: b.y, x2: c.x, y2: c.y, heads: laneCars(n), tails: laneCars(n) };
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
      if (reduced) draw(0, 0);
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

    /* Scroll pan: the "lens" pans vertically with page scroll — the
     * city plate drifts against the content like glass over a photo. */
    const scrollCur = { y: 0 };
    const SCROLL_PAN = 10;
    const onScroll = () => {
      const max = Math.max(1, document.documentElement.scrollHeight - h);
      scrollCur.y = ((window.scrollY / max) * 2 - 1) * SCROLL_PAN;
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

    /** Helicopter: rare flyby with a sweeping searchlight. The strobe
     *  dot stays above the skyline; the searchlight is a soft cool
     *  ellipse whose center sweeps across the mid-city band once. */
    const spawnHeli = (): Heli => {
      const fromLeft = Math.random() < 0.5;
      const vx = (fromLeft ? 1 : -1) * rand(55, 80);
      return {
        x: fromLeft ? -30 : w + 30,
        y: h * rand(0.3, 0.42),
        vx,
        phase: Math.random() * 7,
        life: 0,
        max: (w + 80) / Math.abs(vx),
        sweep: rand(0, Math.PI),
        groundY: h * rand(0.7, 0.75),
      };
    };

    /** Helicopter: rare flyby with a sweeping searchlight. The strobe
     *  dot stays above the skyline; the searchlight is a soft cool
     *  ellipse whose center sweeps across the mid-city band once. All
     *  randomness is decided at SPAWN (groundY, sweep) — nothing is
     *  re-rolled inside the frame loop, so the beam never jitters. */
    const drawHeli = (hp: Heli, t: number, dt: number) => {
      hp.x += hp.vx * dt;
      hp.life += dt;
      // Dual strobe: white + red alternating fast, plus a faint body.
      const c = (t * 3.5 + hp.phase) % 1;
      if (c < 0.08) drawDot(hp.x, hp.y, 1.8, "rgba(250, 250, 255, 0.9)");
      else if (c > 0.5 && c < 0.56) drawDot(hp.x, hp.y, 1.6, "rgba(255, 70, 60, 0.85)");
      else drawDot(hp.x, hp.y, 1.0, "rgba(230, 235, 245, 0.4)");
      // Searchlight: a soft pool sweeping the city below the flight
      // path — bright core over a wide cool falloff, easing in and out
      // over the flyby and lagging slightly behind the aircraft.
      const prog = Math.min(1, hp.life / hp.max);
      const ease = prog * prog * (3 - 2 * prog);
      const cx = hp.x - hp.vx * 0.25 + Math.sin(ease * Math.PI) * w * 0.14 * (hp.vx > 0 ? 1 : -1);
      const flicker = 0.75 + 0.25 * Math.sin(t * 9 + hp.sweep);
      // Envelope: fade in over the first 30%, out over the last 20%.
      const env = Math.min(1, prog / 0.3) * Math.min(1, (1 - prog) / 0.2);
      ctx.globalAlpha = 0.07 * flicker * env;
      ctx.drawImage(searchGlow, cx - 90, hp.groundY - 52, 180, 104);
      ctx.globalAlpha = 0.1 * flicker * env;
      ctx.drawImage(searchCore, cx - 55, hp.groundY - 30, 110, 60);
      ctx.globalAlpha = 1;
    };

    /** Quadratic bezier point on a road curve. */
    const qPoint = (r: Road, t: number) => {
      const u = 1 - t;
      return {
        x: u * u * r.x0 + 2 * u * t * r.x1 + t * t * r.x2,
        y: u * u * r.y0 + 2 * u * t * r.y1 + t * t * r.y2,
      };
    };

    /** Traffic: SHORT moving light points along a road curve — warm
     * headlights one way, red taillights the other. Points only: a
     * 1-frame soft halo, no trail, no streak — reads as distant cars
     * on a freeway, never a light line. */
    const drawTraffic = (r: Road, dt: number, small: boolean) => {
      const lw = Math.max(1, 1.6 * r.scale * Math.max(0.8, cover.s));
      const drawLane = (cars: Car[], dir: 1 | -1) => {
        for (const car of cars) {
          car.t += car.speed * dt * dir;
          if (car.t > 1.02) car.t -= 1.04;
          if (car.t < -0.02) car.t += 1.04;
          if (car.t < 0 || car.t > 1) continue;
          const p = qPoint(r, car.t);
          // Lane offset perpendicular-ish: heads slightly above the
          // centerline, tails slightly below.
          const off = dir * 2.2 * r.scale;
          if (dir === 1) {
            // Headlights: warm white-gold point.
            drawDot(p.x, p.y + off, lw, "rgba(255, 232, 180, 0.85)");
            if (!small) drawDot(p.x, p.y + off, lw * 2.1, "rgba(255, 214, 140, 0.13)");
          } else {
            // Taillights: soft red point.
            drawDot(p.x, p.y + off, lw * 0.9, "rgba(255, 82, 66, 0.8)");
            if (!small) drawDot(p.x, p.y + off, lw * 1.9, "rgba(255, 60, 45, 0.12)");
          }
        }
      };
      drawLane(r.heads, 1);
      drawLane(r.tails, -1);
    };

    const draw = (t: number, dt: number) => {
      ctx.clearRect(0, 0, w, h);
      const small = w < 768;

      /* Camera: breathe (a ~26s ease between 1.012 and 1.024) + eased
       * parallax lean + scroll pan + exposure drift. The photo and the
       * canvas city layer share the SAME transform (translate + scale
       * around the viewport center), so lights stay glued to buildings. */
      const breathe = 1.012 + 0.012 * (0.5 + 0.5 * Math.sin(t * 0.24));
      // Exposure drift: ±2.5% brightness on a very slow sine — the
      // auto-exposure wobble of real footage. Applied via filter (GPU
      // composite, no repaint of the bitmap).
      const expo = 1 + 0.025 * Math.sin(t * 0.043 + 1.7);
      if (photo) {
        photo.style.transform = `translate3d(${cur.x.toFixed(2)}px, ${(cur.y + scrollCur.y).toFixed(2)}px, 0) scale(${breathe.toFixed(4)})`;
        photo.style.filter = `brightness(${expo.toFixed(4)})`;
      }
      const applyCam = (par: number) => {
        // Mirror of the photo's transform for the canvas: translate by
        // par×lean + scroll pan, then scale by `breathe` about the
        // viewport center.
        ctx.translate(w / 2 + cur.x * par, h / 2 + (cur.y + scrollCur.y) * par);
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

      // Billboard washes: two wide soft color glows whose hues cross-
      // fade slowly (A → B → A over ~90s) — animated billboards
      // throwing light onto the haze. Intensity eases with the cycle.
      for (let i = 0; i < BOARDS.length; i++) {
        const bd = BOARDS[i];
        const p = mapPoint(bd.fx, bd.fy);
        const cyc = 0.5 + 0.5 * Math.sin(t * (0.07 + i * 0.03) + bd.phase);
        const amp = 0.05 + 0.045 * Math.sin(cyc * Math.PI);
        const mixA = 1 - cyc; // cyc 0 → hueA, 1 → hueB
        if (mixA > 0.02) {
          ctx.globalAlpha = amp * mixA;
          ctx.drawImage(boardSprites[i][0], p.x - 150, p.y - 90, 300, 180);
        }
        if (mixA < 0.98) {
          ctx.globalAlpha = amp * cyc;
          ctx.drawImage(boardSprites[i][1], p.x - 150, p.y - 90, 300, 180);
        }
      }

      // Drifting haze — two soft cool veils sliding along the horizon.
      for (const hz of haze) {
        hz.x += hz.vx * dt;
        if (hz.vx > 0 && hz.x - hz.r > w) hz.x = -hz.r;
        if (hz.vx < 0 && hz.x + hz.r < 0) hz.x = w + hz.r;
        ctx.globalAlpha = hz.alpha;
        ctx.drawImage(hazeGlow, hz.x - hz.r, hz.y - hz.r, hz.r * 2, hz.r * 2);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";

      // Traffic: moving points on the freeway corridors.
      for (const r of roads) drawTraffic(r, dt, small);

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

      // Helicopter — rare flyby with sweeping searchlight.
      if (!heli && t > nextHeli) heli = spawnHeli();
      if (heli) {
        drawHeli(heli, t, dt);
        if (heli.life >= heli.max || heli.x < -60 || heli.x > w + 60) {
          heli = null;
          nextHeli = t + rand(70, 120);
        }
      }
      ctx.restore();

      /* ---- airliners (sky layer) ---- */
      ctx.save();
      applyCam(0.35);
      if (!planeA && t > nextA) planeA = spawnPlane();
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

    // Film grain: re-position the noise tile every ~90ms — living
    // grain at zero paint cost (background-position step, GPU layer).
    let grainTimer = 0;
    const animateGrain = (now: number) => {
      if (grain && now - grainTimer > 90) {
        grainTimer = now;
        grain.style.backgroundPosition = `${Math.floor(Math.random() * 140)}px ${Math.floor(Math.random() * 140)}px`;
      }
    };

    let last = 0;
    let lastDrawn = 0;
    const loop = (now: number) => {
      // dt from real elapsed time — correct after tab throttling.
      const dt = last === 0 ? 1 / 40 : Math.min(0.12, (now - last) / 1000);
      last = now;
      const t = now / 1000;
      // Ease the parallax lean every frame (cheap), cap draws at
      // ~40fps — background motion never needs more.
      cur.x += (target.x - cur.x) * 0.045;
      cur.y += (target.y - cur.y) * 0.045;
      animateGrain(now);
      if (now - lastDrawn >= 24) {
        lastDrawn = now;
        draw(t, dt);
      }
      raf = requestAnimationFrame(loop);
    };

    resize();
    onScroll();
    let resizeTimer = 0;
    const onResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(resize, 180);
    };
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onScroll, { passive: true });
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
        window.removeEventListener("scroll", onScroll);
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
      window.removeEventListener("scroll", onScroll);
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
      {/* L3 — living layer ABOVE the veil: stars, traffic, window
          twinkle, city glow, haze, beacons, billboards, heli, airliners. */}
      <canvas ref={canvasRef} className="city-living" />
      {/* L4 — film grain: re-positioned every ~90ms — living grain. */}
      <div ref={grainRef} className="city-grain" />
    </div>
  );
}
