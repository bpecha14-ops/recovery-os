"use client";

/**
 * HoloOrb — ARIA's body, v4 concept: THE CLAIM COIN.
 *
 * v3 (the gyroscope orb) read as a flying saucer — off-brand for a
 * service about claiming money back. v4 is the product in miniature:
 * a GOLD COIN with a verified-claim check mark embossed on its face.
 * The moods stay, expressed through coin language:
 *
 *   idle    the coin hangs, gently turning (a slow 3D tumble that
 *           catches the light — emboss highlights sweep the face)
 *   curious it tilts toward the visitor, spin slows, edge-glow warms
 *   talk    soft ripples pulse outward — she is speaking
 *   drag    the tumble speeds up — visibly "carried"
 *   flee    snaps into a fast spin and dims
 *
 * Pure CSS transforms driven by the mood class; the interaction
 * machinery (roam, drag engine, tips, chat) lives in ai-guide.tsx.
 */

export type OrbMood = "idle" | "curious" | "talk" | "drag" | "flee";

export function HoloOrb({ mood }: { mood: OrbMood }) {
  return (
    <div className={`coin coin--${mood}`} aria-hidden="true">
      {/* ambient gold bloom behind the coin */}
      <div className="coin-haze" />
      {/* the coin body — rim, face, embossed check, glint */}
      <div className="coin-body">
        <div className="coin-rim" />
        <div className="coin-face">
          {/* the verified-claim check */}
          <svg viewBox="0 0 24 24" className="coin-check" focusable="false">
            <path
              d="M4.5 12.6l4.6 4.6L19.5 6.8"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          {/* the moving glint — light sweeping the embossed face */}
          <div className="coin-glint" />
        </div>
      </div>
      {/* speaking ripples */}
      {mood === "talk" && (
        <>
          <span className="coin-ripple" />
          <span className="coin-ripple coin-ripple--late" />
        </>
      )}
    </div>
  );
}
