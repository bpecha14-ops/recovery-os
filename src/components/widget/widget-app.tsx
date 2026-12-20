"use client";

import { useEffect, useMemo, useState } from "react";
import { SITE_URL } from "@/lib/site";
import type { WidgetJurisdiction, WidgetProgram } from "@/lib/widget-data";

/**
 * The embeddable CivicClaim widget. A plain catalog browser and
 * situation filter over verified programs, running entirely in the frame:
 * no cookies, no storage, no analytics, no request after load, and nothing
 * about the visitor in the URL (the only parameter is the jurisdiction
 * code, which is checked against the allowlist). Styled inline so the page
 * does not load the site stylesheet or fonts.
 */

export const SITUATION_LABELS: Record<string, string> = {
  senior: "Senior",
  parent: "Parent",
  disability: "Disability",
  veteran: "Veteran",
  newcomer: "Newcomer",
  disaster: "Disaster-affected",
  farmer: "Farmer",
};

const CATEGORY_LABELS: Record<string, string> = {
  benefit: "Benefit",
  compensation: "Compensation",
  refund: "Refund",
  pension: "Pension",
  "tax-credit": "Tax credit",
  healthcare: "Healthcare",
  housing: "Housing",
  unclaimed: "Unclaimed money",
  disaster: "Disaster aid",
};

export type WidgetTheme = "light" | "dark";

const THEMES: Record<WidgetTheme, Record<string, string>> = {
  light: {
    bg: "#ffffff",
    text: "#0f172a",
    muted: "#475569",
    faint: "#64748b",
    border: "#e2e8f0",
    card: "#f8fafc",
    accent: "#0e7490",
    chip: "#e0f2fe",
  },
  dark: {
    bg: "#0b1220",
    text: "#f1f5f9",
    muted: "#a3b1c6",
    faint: "#8494ab",
    border: "#233047",
    card: "#121a2c",
    accent: "#22d3ee",
    chip: "#123543",
  },
};

const INITIAL_VISIBLE = 6;

const STYLE = `
html,body{margin:0;padding:0;background:transparent}
.ccw{font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;line-height:1.45;font-size:14px}
.ccw *{box-sizing:border-box}
.ccw-a{color:var(--accent);text-decoration:none}
.ccw-a:hover{text-decoration:underline}
.ccw-a:focus-visible,.ccw-btn:focus-visible,.ccw-sel:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.ccw-btn{cursor:pointer;font:inherit;color:var(--muted);background:transparent;border:1px solid var(--border);border-radius:999px;padding:3px 10px}
.ccw-btn:hover{border-color:var(--accent);color:var(--accent)}
.ccw-btn[aria-pressed="true"]{background:var(--chip);border-color:var(--accent);color:var(--accent)}
`;

export function WidgetApp({
  jurisdictions,
  programs,
  initialCode,
  initialTheme = "light",
}: {
  jurisdictions: WidgetJurisdiction[];
  programs: WidgetProgram[];
  initialCode: string | null;
  initialTheme?: WidgetTheme;
}) {
  const [code, setCode] = useState<string | null>(initialCode);
  const [theme, setTheme] = useState<WidgetTheme>(initialTheme);
  const [picked, setPicked] = useState<string[]>([]);
  const [expanded, setExpanded] = useState(false);

  // The `/widget?jurisdiction=XX` variant: read the parameters once after
  // mount. Only allowlisted values are ever used; anything else is dropped
  // before it can reach the DOM or the URL.
  useEffect(() => {
    if (initialCode) return;
    const params = new URLSearchParams(window.location.search);
    const j = params.get("jurisdiction");
    const t = params.get("theme");
    const nextCode = j && jurisdictions.some((x) => x.code === j.trim().toUpperCase()) ? j.trim().toUpperCase() : null;
    const nextTheme: WidgetTheme = t === "dark" ? "dark" : "light";
    const frame = requestAnimationFrame(() => {
      setCode(nextCode);
      setTheme(nextTheme);
    });
    return () => cancelAnimationFrame(frame);
  }, [initialCode, jurisdictions]);

  const jurisdiction = useMemo(
    () => jurisdictions.find((j) => j.code === code) ?? null,
    [jurisdictions, code],
  );

  const inScope = useMemo(
    () => (jurisdiction ? programs.filter((p) => p.code === jurisdiction.code || p.region === jurisdiction.code) : []),
    [programs, jurisdiction],
  );

  const situationOptions = useMemo(() => {
    const found = new Set<string>();
    for (const p of inScope) for (const s of p.situations) found.add(s);
    return Object.keys(SITUATION_LABELS).filter((s) => found.has(s));
  }, [inScope]);

  const matches = useMemo(() => {
    if (picked.length === 0) return inScope;
    // A program with no recorded situation restriction is not narrowed out:
    // the catalog records restrictions, never positive requirements.
    return inScope.filter((p) => p.situations.length === 0 || p.situations.some((s) => picked.includes(s)));
  }, [inScope, picked]);

  const visible = expanded ? matches : matches.slice(0, INITIAL_VISIBLE);
  const t = THEMES[theme];

  return (
    <div
      className="ccw"
      style={{
        minHeight: "100vh",
        background: t.bg,
        color: t.text,
        // html/body carry no stylesheet on this route: remove the default margin here.
        margin: 0,
        padding: 0,
      }}
    >
      <style dangerouslySetInnerHTML={{ __html: STYLE }} />
      <div
        style={{
          "--accent": t.accent,
          "--muted": t.muted,
          "--border": t.border,
          "--chip": t.chip,
        } as React.CSSProperties}
      >
        <div style={{ padding: "14px 14px 10px", borderBottom: `1px solid ${t.border}` }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
            <a
              className="ccw-a"
              href={`${SITE_URL}/embed`}
              target="_blank"
              rel="noopener noreferrer"
              style={{ fontWeight: 600, letterSpacing: "-0.01em" }}
            >
              CivicClaim
            </a>
            <label style={{ display: "flex", alignItems: "center", gap: 6, color: t.faint, fontSize: 12 }}>
              <span>Jurisdiction</span>
              <select
                value={jurisdiction?.code ?? ""}
                onChange={(e) => {
                  setExpanded(false);
                  setCode(e.target.value || null);
                }}
                style={{
                  font: "inherit",
                  fontSize: 13,
                  color: t.text,
                  background: t.card,
                  border: `1px solid ${t.border}`,
                  borderRadius: 6,
                  padding: "2px 6px",
                  maxWidth: 180,
                }}
              >
                <option value="">Choose</option>
                {jurisdictions.map((j) => (
                  <option key={j.code} value={j.code}>
                    {j.name} ({j.code})
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p style={{ margin: "8px 0 0", color: t.muted }}>
            {jurisdiction ? (
              <>
                {matches.length} verified program{matches.length === 1 ? "" : "s"} for{" "}
                <strong style={{ color: t.text }}>{jurisdiction.name}</strong>. Each entry
                links to its official page and shows when it was last checked.
              </>
            ) : (
              "Choose a jurisdiction to list its verified official programs."
            )}
          </p>
        </div>

        {jurisdiction ? (
          <>
            {situationOptions.length > 0 ? (
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  gap: 6,
                  padding: "10px 14px 0",
                }}
                role="group"
                aria-label="Narrow the list by situation"
              >
                <span style={{ color: t.faint, fontSize: 12 }}>Narrow by situation:</span>
                {situationOptions.map((s) => {
                  const on = picked.includes(s);
                  return (
                    <button
                      key={s}
                      type="button"
                      className="ccw-btn"
                      aria-pressed={on}
                      onClick={() => {
                        setExpanded(false);
                        setPicked((prev) => (on ? prev.filter((x) => x !== s) : [...prev, s]));
                      }}
                    >
                      {SITUATION_LABELS[s]}
                    </button>
                  );
                })}
                {picked.length > 0 ? (
                  <button
                    type="button"
                    className="ccw-btn"
                    onClick={() => {
                      setExpanded(false);
                      setPicked([]);
                    }}
                  >
                    Clear
                  </button>
                ) : null}
                <span style={{ color: t.faint, fontSize: 12, flexBasis: "100%" }}>
                  Filters this list only; it is not an eligibility decision. The agency decides.
                </span>
              </div>
            ) : null}

            <ul style={{ listStyle: "none", margin: 0, padding: "10px 14px 4px", display: "grid", gap: 8 }}>
              {visible.map((p) => (
                <li
                  key={p.id}
                  style={{
                    border: `1px solid ${t.border}`,
                    background: t.card,
                    borderRadius: 10,
                    padding: "10px 12px",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                    <span style={{ color: t.faint, fontSize: 11, textTransform: "uppercase", letterSpacing: "0.04em" }}>
                      {CATEGORY_LABELS[p.category] ?? p.category}
                    </span>
                    <span style={{ color: t.faint, fontSize: 12 }}>Checked {p.checkedAt}</span>
                  </div>
                  <div style={{ fontWeight: 600, marginTop: 2 }}>{p.title}</div>
                  <div style={{ color: t.muted, fontSize: 13 }}>{p.agency}</div>
                  <dl style={{ margin: "8px 0 0", display: "grid", gridTemplateColumns: "auto 1fr", gap: "2px 10px", fontSize: 13 }}>
                    <dt style={{ color: t.faint }}>Amount</dt>
                    <dd style={{ margin: 0 }}>{p.amount}</dd>
                    <dt style={{ color: t.faint }}>Deadline</dt>
                    <dd style={{ margin: 0 }}>{p.deadlines}</dd>
                    <dt style={{ color: t.faint }}>First step</dt>
                    <dd style={{ margin: 0 }}>{p.nextStep}</dd>
                  </dl>
                  <div style={{ marginTop: 8, display: "flex", gap: 14, flexWrap: "wrap", fontSize: 13 }}>
                    <a
                      className="ccw-a"
                      href={p.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      referrerPolicy="no-referrer"
                    >
                      Official source page
                    </a>
                    <a
                      className="ccw-a"
                      href={p.applyUrl}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      referrerPolicy="no-referrer"
                    >
                      How to apply
                    </a>
                  </div>
                </li>
              ))}
              {matches.length === 0 ? (
                <li style={{ color: t.muted, padding: "6px 0" }}>
                  No program in this jurisdiction matches the selected situation.
                </li>
              ) : null}
            </ul>
            {matches.length > INITIAL_VISIBLE ? (
              <div style={{ padding: "0 14px", textAlign: "center" }}>
                <button
                  type="button"
                  className="ccw-btn"
                  onClick={() => setExpanded((v) => !v)}
                >
                  {expanded ? "Show fewer" : `Show all ${matches.length}`}
                </button>
              </div>
            ) : null}
          </>
        ) : null}

        <div style={{ padding: "10px 14px 12px", color: t.faint, fontSize: 12, borderTop: `1px solid ${t.border}`, marginTop: 8 }}>
          No source, no result: every entry links to its official page. This widget sets no
          cookies, stores nothing and sends nothing about you. Data CC BY 4.0.
        </div>
      </div>
    </div>
  );
}
