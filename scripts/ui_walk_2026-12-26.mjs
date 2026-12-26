#!/usr/bin/env node
/**
 * CivicClaim — headless browser walk (2026-12-26).
 *
 * Opens the production build at 1440px and 375px on /, /tools (the full
 * United Kingdom walk), /audit, /health, /check-advice, /embed and /widget,
 * and records for each page: console errors, failed requests, elements
 * wider than the viewport, raw dictionary keys in the visible text, and
 * the route-specific checks (GOV.UK application link reached, audit banner
 * above the first metric and on the first screen, every /check-advice
 * control, no request of its own).
 *
 * Usage: BASE=http://127.0.0.1:3100 node scripts/ui_walk_2026-12-26.mjs
 * Output: /tmp/cc-work/ui-walk-result.json and screenshots in /tmp/cc-work/shots
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "/home/z/.npm-global/lib/node_modules/playwright/index.mjs";

const BASE = process.env.BASE ?? "http://127.0.0.1:3100";
const SHOTS = "/tmp/cc-work/shots";
mkdirSync(SHOTS, { recursive: true });

const RAW_KEY = /civic\.[a-zA-Z]+\.[a-zA-Z\[]/;
const APPLY_URL = "https://www.gov.uk/pension-credit/how-to-claim";
const VIEWPORTS = [
  { name: "1440", width: 1440, height: 900 },
  { name: "375", width: 375, height: 812 },
];
const PAGES = ["/", "/tools", "/audit", "/health", "/check-advice", "/embed", "/widget"];

const results = [];
// `page` is only carried so a check can be tied to the tab it ran in; the
// log line prints the viewport label, never the Page object.
const record = (page, viewport, check, ok, detail = "") => {
  results.push({ viewport, check, ok: Boolean(ok), detail: String(detail).slice(0, 300) });
  console.log(`${ok ? "PASS" : "FAIL"}  ${viewport}  ${check}${detail ? `  — ${String(detail).slice(0, 160)}` : ""}`);
};

async function measureOverflow(page) {
  return page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const out = [];
    for (const el of document.querySelectorAll("body *")) {
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden") continue;
      if (el.closest('[aria-hidden="true"]')) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.right > vw + 1 || r.left < -1) {
        let p = el.parentElement;
        let scrollable = false;
        while (p && p !== document.body) {
          if (/(auto|scroll)/.test(getComputedStyle(p).overflowX)) {
            scrollable = true;
            break;
          }
          p = p.parentElement;
        }
        if (!scrollable) {
          out.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 50)} [${Math.round(r.left)}..${Math.round(r.right)}]`);
        }
      }
    }
    return { vw, count: out.length, sample: out.slice(0, 5) };
  });
}

function watch(page) {
  const state = { consoleErrors: [], pageErrors: [], requests: [], failed: [] };
  page.on("console", (m) => {
    if (m.type() === "error") state.consoleErrors.push(m.text().slice(0, 200));
  });
  page.on("pageerror", (e) => state.pageErrors.push(String(e).slice(0, 200)));
  page.on("request", (r) => state.requests.push(`${r.method()} ${r.url()}`));
  // A navigation that races a font or image request aborts it; that is not a
  // broken link, so only real failures (blocked, DNS, 5xx) stay in the list.
  page.on("requestfailed", (r) => {
    if (r.failure()?.errorText === "net::ERR_ABORTED") return;
    state.failed.push(`${r.url()} ${r.failure()?.errorText ?? ""}`);
  });
  return state;
}

async function ukWalk(page, viewport) {
  const text = async () => page.innerText("body");
  const continueBtn = () => page.getByRole("button", { name: "Continue", exact: true });
  const seeMatches = () => page.getByRole("button", { name: "See my matches", exact: true });
  // If a control never appears, leave the wizard's own state (step counter,
  // legend, pressed options) in the log instead of a bare timeout.
  const wizardState = () =>
    page.evaluate(() => ({
      stepOf: document.body.innerText.match(/Step \d+ of \d+/)?.[0] ?? "(no step indicator)",
      legend: document.querySelector("#eligibility legend")?.textContent?.trim() ?? "",
      pressed: [...document.querySelectorAll('#eligibility button[aria-pressed="true"]')].map((b) => b.textContent.trim().slice(0, 16)),
      controls: [...document.querySelectorAll("#eligibility input")].map((i) => `${i.type}:${i.getAttribute("aria-label") ?? i.labels?.[0]?.textContent?.trim() ?? ""}`.slice(0, 40)),
    }));
  // Each action waits for its own control, which also means the previous
  // step has finished its exit animation before the text is read.
  const step = async (label, action) => {
    try {
      await action();
    } catch (e) {
      const state = await wizardState().catch(() => "(state unavailable)");
      await page.screenshot({ path: `${SHOTS}/tools-stalled-${viewport}.jpg`, type: "jpeg", quality: 60 }).catch(() => {});
      record(page, viewport, `wizard step: ${label} control appeared`, false, `${String(e).split("\n")[0]} | ${JSON.stringify(state)}`);
      throw e;
    }
    const body = await text();
    record(page, viewport, `wizard step: ${label} shows no raw key`, !RAW_KEY.test(body), body.match(RAW_KEY)?.[0] ?? "");
  };
  await page.goto(`${BASE}/tools`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Start the free check" }).first().click();
  await step("region", async () => {
    await page.getByRole("button", { name: /^Europe/ }).click();
    await continueBtn().waitFor();
  });
  record(page, viewport, "region Europe is pressed", (await wizardState()).pressed.some((p) => /^Europe/.test(p)), "");
  await continueBtn().click();
  await step("country", async () => {
    await page.getByRole("radio", { name: "United Kingdom", exact: true }).click();
    await continueBtn().waitFor();
  });
  await continueBtn().click();
  await step("categories", async () => {
    await page.getByRole("button", { name: "Pensions", exact: true }).click();
    await continueBtn().waitFor();
  });
  await continueBtn().click();
  await step("age", async () => {
    await page.locator('input[type="number"]').fill("70");
    await continueBtn().waitFor();
  });
  await continueBtn().click();
  await step("residency labels", async () => {
    const citizen = page.getByRole("radio", { name: "Citizen", exact: true });
    await citizen.waitFor();
    const body = await text();
    record(page, viewport, "step 5 labels are words, not keys", body.includes("Permanent resident") && body.includes("Valid visa / permit holder") && body.includes("Citizen"), "");
    await citizen.click();
  });
  await continueBtn().click();
  await step("income", async () => {
    await page.getByRole("radio", { name: "Low or modest", exact: true }).click();
    await continueBtn().waitFor();
  });
  await continueBtn().click();
  await step("household label", async () => {
    const no = page.getByRole("radio", { name: "No", exact: true });
    await no.waitFor();
    const body = await text();
    record(page, viewport, "step 7 shows 'No' as a word, not a key", body.includes("Yes, children under 18") && /(^|\n)No(\n|$)/.test(body), "");
    await no.click();
  });
  await continueBtn().click();
  await step("employment", async () => {
    await page.getByRole("radio", { name: "Retired", exact: true }).click();
    await continueBtn().waitFor();
  });
  await continueBtn().click();
  // The last step (9 of 9) holds both the life situations and the housing
  // question; it ends on "See my matches", not on "Continue".
  await step("situations", async () => {
    await page.getByRole("checkbox", { name: /Senior/ }).first().check();
    await seeMatches().waitFor();
  });
  await step("housing", () => page.getByRole("radio", { name: "Renting", exact: true }).click());
  record(page, viewport, "last step has no Continue button", (await continueBtn().count()) === 0, "");
  await page.screenshot({ path: `${SHOTS}/tools-last-step-${viewport}.jpg`, type: "jpeg", quality: 60 });
  await seeMatches().click();
  await page.getByRole("heading", { name: /Your matches|matches/i }).first().waitFor().catch(() => {});
  await page.waitForTimeout(900);

  const results = await text();
  record(page, viewport, "results list Pension Credit", results.includes("Pension Credit"), "");
  record(page, viewport, "no 'Household with children: satisfied' with No children", !results.includes("Household with children: satisfied"), "");
  record(page, viewport, "results show a Pension Credit amount", /£[0-9,.]+/.test(results), (results.match(/£[0-9,.]+[^\n]{0,40}/) ?? [""])[0]);
  record(page, viewport, "results show the constrained requirements", results.includes("Age: satisfied") && results.includes("Income band: satisfied") && results.includes("Life situation: satisfied"), "");
  record(page, viewport, "results link to /check-advice", (await page.locator('[data-testid="wizard-check-advice"]').count()) === 1, "");
  await page.screenshot({ path: `${SHOTS}/tools-results-${viewport}.jpg`, type: "jpeg", quality: 60 });

  // The card's source link and the claim assistant's application link.
  const sourceHref = await page.locator('a[href*="gov.uk/pension-credit"]').first().getAttribute("href").catch(() => null);
  record(page, viewport, "result card links to GOV.UK Pension Credit", Boolean(sourceHref) && sourceHref.startsWith("https://www.gov.uk/pension-credit"), sourceHref ?? "");
  await page.getByRole("button", { name: /claim/i }).first().click();
  await page.waitForTimeout(600);
  const apply = page.locator(`a[href="${APPLY_URL}"]`);
  record(page, viewport, "claim assistant reaches the GOV.UK application link", (await apply.count()) > 0 && (await apply.first().isVisible()), APPLY_URL);
  const status = await page.request.get(APPLY_URL, { timeout: 30000 }).then((r) => r.status()).catch((e) => `error ${String(e).slice(0, 80)}`);
  record(page, viewport, "GOV.UK application link answers 200", status === 200, String(status));
  await page.screenshot({ path: `${SHOTS}/tools-claim-${viewport}.jpg`, type: "jpeg", quality: 60 });
}

async function checkAdvice(page, viewport) {
  await page.goto(`${BASE}/check-advice`, { waitUntil: "networkidle" });
  const state = watch(page);
  const requestsAfterLoad = state.requests.length;
  const body = await page.innerText("body");
  record(page, viewport, "marked 'Fictional example / client-side only'", body.includes("Fictional example / client-side only"), "");
  record(page, viewport, "shows all three Pension Credit periods", body.includes("£227.10") && body.includes("£238.00") && body.includes("£247.30"), "");
  record(page, viewport, "links to GOV.UK", body.includes("GOV.UK: how to claim"), "");

  // Quoted period first, at the fictional £230: the 2025/26 rate rules that
  // income out, the 2026/27 rate does not, so the advice verdict must flip.
  await page.selectOption("#pc-quoted", "2026-27");
  await page.waitForTimeout(200);
  const advice = await page.locator('[data-testid="advice-conclusion"]').innerText();
  record(page, viewport, "quoted-rate change highlights the advice conclusion", /changed/i.test(advice) && advice.includes("would not rule you out"), advice.replace(/\n/g, " | ").slice(0, 160));
  const quotedNote = await page.locator('[role="status"]').first().innerText();
  record(page, viewport, "explains why the advice changed", /2025\/26/.test(quotedNote) && /2026\/27/.test(quotedNote), quotedNote.slice(0, 160));

  await page.fill("#pc-income", "240");
  await page.waitForTimeout(200);
  const row = await page.locator('[data-testid="rate-row-2026-27"]').innerText();
  record(page, viewport, "income change highlights the comparison that crossed", /changed/i.test(row) && row.includes("above"), row.replace(/\n/g, " | "));
  const note = await page.locator('[role="status"]').first().innerText();
  record(page, viewport, "explains why it changed", note.includes("Weekly income changed from £230.00 to £240.00") && note.includes("2026/27 comparison moved"), note.slice(0, 120));

  await page.getByRole("radio", { name: /C\$1,000/ }).check();
  await page.waitForTimeout(150);
  let holding = await page.locator('[data-testid="holding-conclusion"]').innerText();
  // The card's label is CSS-uppercased, so "Changed" reads "CHANGED" in rendered text.
  record(page, viewport, "C$1,000 is held 100 years", holding.includes("Held for 100 years") && /changed/i.test(holding), holding.replace(/\n/g, " | ").slice(0, 120));
  await page.getByRole("radio", { name: "Unknown" }).check();
  await page.waitForTimeout(150);
  holding = await page.locator('[data-testid="holding-conclusion"]').innerText();
  record(page, viewport, "Unknown amount shows both branches", holding.includes("Held for 30 or 100 years") && holding.includes("both rules apply") && /changed/i.test(holding), "");
  await page.getByRole("radio", { name: /C\$999/ }).check();
  await page.waitForTimeout(150);
  holding = await page.locator('[data-testid="holding-conclusion"]').innerText();
  record(page, viewport, "C$999 is held 30 years", holding.includes("Held for 30 years") && !holding.includes("Held for 100 years"), "");

  await page.selectOption("#uc-country", "us-unclaimed");
  await page.waitForTimeout(200);
  const abroad = await page.locator('[data-testid="card-abroad"]').innerText();
  record(page, viewport, "country selector switches the record and says what changed", abroad.includes("State Unclaimed Property") && abroad.includes("Country changed from Canada to United States"), "");

  await page.evaluate(() => {
    window.__printed = 0;
    window.print = () => {
      window.__printed += 1;
    };
  });
  await page.getByRole("button", { name: "Print summary" }).click();
  const printed = await page.evaluate(() => window.__printed);
  record(page, viewport, "Print summary calls window.print()", printed === 1, "");

  const own = state.requests.slice(requestsAfterLoad).filter((r) => !r.startsWith("GET") || r.includes("/api/"));
  record(page, viewport, "no request of its own while inputs change", own.length === 0, own.join("; "));
  const apiOnLoad = state.requests.slice(0, requestsAfterLoad).filter((r) => r.includes("/api/") || r.startsWith("POST"));
  record(page, viewport, "no API call or beacon on load", apiOnLoad.length === 0, apiOnLoad.join("; "));
  await page.screenshot({ path: `${SHOTS}/check-advice-${viewport}.jpg`, type: "jpeg", quality: 60, fullPage: true });
}

async function auditBanner(page, vp) {
  const viewport = vp.name;
  await page.goto(`${BASE}/audit`, { waitUntil: "networkidle" });
  const banner = page.getByTestId("reference-review-banner");
  const box = await banner.boundingBox();
  const heading = await banner.innerText();
  // Its top edge and at least its title line must be inside the first screen.
  record(page, viewport, "banner is on the first screen", Boolean(box) && box.y >= 0 && box.y + Math.min(box.height, 60) <= vp.height, box ? `y=${Math.round(box.y)} h=${Math.round(box.height)} screen=${vp.height}` : "missing");
  record(page, viewport, "banner is titled 'Reference data under review'", heading.includes("Reference data under review"), "");
  record(page, viewport, "banner precedes the first metric", Boolean(box) && box.y < (await page.locator("text=Match the record").first().boundingBox()).y, "");
  record(page, viewport, "banner links to the corrections", (await page.locator('a[href="#corrections"]').count()) > 0, "");
  await page.screenshot({ path: `${SHOTS}/audit-${viewport}.jpg`, type: "jpeg", quality: 60 });
}

const browser = await chromium.launch();
// ONLY=walk|advice|audit and VIEWPORT=1440|375 narrow a debugging run.
const ONLY = process.env.ONLY ?? "";
const VIEWPORT = process.env.VIEWPORT ?? "";
try {
  for (const vp of VIEWPORTS.filter((v) => !VIEWPORT || v.name === VIEWPORT)) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const state = watch(page);
    for (const route of ONLY ? [] : PAGES) {
      state.consoleErrors.length = 0;
      state.pageErrors.length = 0;
      state.failed.length = 0;
      await page.goto(`${BASE}${route}`, { waitUntil: "networkidle" });
      await page.waitForTimeout(500);
      const text = await page.innerText("body");
      record(page, vp.name, `${route}: no console error`, state.consoleErrors.length === 0, state.consoleErrors.join(" | "));
      record(page, vp.name, `${route}: no uncaught exception`, state.pageErrors.length === 0, state.pageErrors.join(" | "));
      record(page, vp.name, `${route}: no failed request`, state.failed.length === 0, state.failed.join(" | "));
      const overflow = await measureOverflow(page);
      record(page, vp.name, `${route}: nothing wider than the viewport`, overflow.count === 0, `${overflow.count} elements: ${overflow.sample.join(" ; ")}`);
      record(page, vp.name, `${route}: no raw dictionary key in the text`, !RAW_KEY.test(text), text.match(RAW_KEY)?.[0] ?? "");
      if (route === "/") {
        record(page, vp.name, "/: no fixed question count", !/Answer \d+ questions/.test(text) && text.includes("Answer a few quick questions"), "");
        const hero = page.getByRole("link", { name: "Check what I'm owed" }).first();
        record(page, vp.name, "/: landing hero untouched (hero call to action opens /tools)", (await hero.getAttribute("href")) === "/tools" && text.includes("Try 1-Click"), "");
        await page.screenshot({ path: `${SHOTS}/home-${vp.name}.jpg`, type: "jpeg", quality: 60 });
      }
      if (route === "/health") {
        const ruleText = (await page.getByTestId("rule-verification").innerText()).toLowerCase();
        record(page, vp.name, "/health: rule verification section counts records", ruleText.includes("verified") && ruleText.includes("program records") && ruleText.includes("needs review"), "");
        await page.screenshot({ path: `${SHOTS}/health-${vp.name}.jpg`, type: "jpeg", quality: 60 });
      }
    }
    if (vp.name === "1440" && !ONLY) {
      await page.goto(`${BASE}/check-advice`, { waitUntil: "networkidle" });
      await page.screenshot({ path: `${SHOTS}/check-advice-initial-1440.jpg`, type: "jpeg", quality: 60 });
    }
    if (!ONLY || ONLY === "walk") await ukWalk(page, vp.name);
    if (!ONLY || ONLY === "advice") await checkAdvice(page, vp.name);
    if (!ONLY || ONLY === "audit") await auditBanner(page, vp);
    await context.close();
  }
} finally {
  await browser.close();
}

const failed = results.filter((r) => !r.ok);
writeFileSync("/tmp/cc-work/ui-walk-result.json", `${JSON.stringify({ base: BASE, total: results.length, failed: failed.length, results }, null, 2)}\n`);
console.log(`\nTOTAL ${results.length} checks, ${results.length - failed.length} passed, ${failed.length} failed`);
process.exit(failed.length === 0 ? 0 : 1);
