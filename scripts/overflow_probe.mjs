#!/usr/bin/env node
// Lists what forces a page wider than the viewport at a phone width.
// Usage: BASE=http://127.0.0.1:3100 ROUTE=/audit WIDTH=375 node scripts/overflow_probe.mjs
import { chromium } from "/home/z/.npm-global/lib/node_modules/playwright/index.mjs";

const BASE = process.env.BASE ?? "http://127.0.0.1:3100";
const ROUTE = process.env.ROUTE ?? "/audit";
const WIDTH = Number(process.env.WIDTH ?? 375);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: WIDTH, height: 812 } });
await page.goto(`${BASE}${ROUTE}`, { waitUntil: "networkidle" });
const out = await page.evaluate(() => {
  const vw = document.documentElement.clientWidth;
  const rows = [];
  for (const el of document.querySelectorAll("body *")) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.right <= vw + 1) continue;
    if (el.closest('[aria-hidden="true"]')) continue;
    // The widest word or unbreakable run inside this element.
    const text = (el.textContent ?? "").trim();
    const words = text.split(/\s+/).filter(Boolean);
    const longest = words.reduce((a, b) => (b.length > a.length ? b : a), "");
    rows.push({
      tag: el.tagName.toLowerCase(),
      cls: String(el.className).slice(0, 60),
      box: `${Math.round(r.left)}..${Math.round(r.right)}`,
      text: text.replace(/\s+/g, " ").slice(0, 70),
      longestWord: longest.slice(0, 60),
      whiteSpace: getComputedStyle(el).whiteSpace,
    });
  }
  return { vw, scrollWidth: document.documentElement.scrollWidth, bodyScrollWidth: document.body.scrollWidth, rows };
});
console.log(JSON.stringify(out, null, 1));
await browser.close();
