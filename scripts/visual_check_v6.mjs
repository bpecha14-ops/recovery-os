// Visual check of the v6 Living City background + page sanity.
// Uses the agent-browser CLI per skills/agent-browser/SKILL.md.
const BASE = "http://localhost:3100";

async function main() {
  const { $ } = await import("https://esm.sh/agent-browser@0.1.9");
  const b = await $.launch();
  const page = await b.newPage();

  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });

  // 1. Homepage at desktop size, wait for the canvas to be painting.
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  await page.waitForTimeout(2500);

  const canvasInfo = await page.evaluate(() => {
    const c = document.querySelector(".city-living");
    const photo = document.querySelector(".city-photo");
    return {
      canvasExists: !!c,
      canvasW: c ? c.width : 0,
      canvasH: c ? c.height : 0,
      photoTransform: photo ? getComputedStyle(photo).transform : "none",
      hasGoldenStream: !!document.querySelector("canvas:not(.city-living)"),
    };
  });
  console.log("canvas:", JSON.stringify(canvasInfo));

  await page.screenshot({ path: "/tmp/render/bg-desktop-home.png" });

  // 2. Mobile portrait.
  await page.setViewport({ width: 390, height: 844 });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: "/tmp/render/bg-mobile-home.png" });

  // 3. Tools page (previously had GoldenStream in hero sections).
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(BASE + "/tools", { waitUntil: "networkidle" });
  await page.waitForTimeout(1500);
  const canvases = await page.evaluate(() => Array.from(document.querySelectorAll("canvas")).map(c => ({ cls: c.className, w: c.width, h: c.height })));
  console.log("tools canvases:", JSON.stringify(canvases));
  await page.screenshot({ path: "/tmp/render/bg-tools.png" });

  // 4. Coverage (the old GoldenStream-heavy page).
  await page.goto(BASE + "/coverage", { waitUntil: "networkidle" });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: "/tmp/render/bg-coverage.png" });

  console.log("JS errors:", errors.length ? errors.slice(0, 8) : "(none)");
  await b.close();
}

main().catch((e) => { console.error("FAIL", e); process.exit(1); });
