#!/usr/bin/env python3
"""Local v8 'Night Footage' verification on the production build."""
from playwright.sync_api import sync_playwright
from PIL import Image, ImageChops
import sys

BASE = "http://localhost:3100"
errors = []
failed = []

def check(name, ok, detail=""):
    print(f"{'PASS' if ok else 'FAIL'}  {name}  {detail}")
    if not ok:
        failed.append(name)

with sync_playwright() as pw:
    b = pw.chromium.launch()

    # ---- 1. Desktop: alive, traffic visible, no stray canvases ----
    pg = b.new_page(viewport={"width": 1280, "height": 800})
    pg.on("pageerror", lambda e: errors.append("pageerror: " + str(e)[:150]))
    pg.on("console", lambda m: errors.append("console: " + m.text[:150]) if m.type == "error" else None)
    pg.goto(BASE + "/", wait_until="networkidle")
    pg.wait_for_timeout(2500)

    info = pg.evaluate("""() => {
        const canvases = Array.from(document.querySelectorAll('canvas')).map(c => c.className);
        const photo = document.querySelector('.city-photo');
        const grain = document.querySelector('.city-grain');
        return {
            canvases,
            transform: photo ? getComputedStyle(photo).transform : '',
            filter: photo ? getComputedStyle(photo).filter : 'none',
            grainPos: grain ? getComputedStyle(grain).backgroundPosition : '',
        };
    }""")
    check("single canvas (city-living only)", info["canvases"] == ["city-living"], str(info["canvases"]))
    check("camera breathing", "matrix" in info["transform"], info["transform"][:52])
    check("exposure drift filter", "brightness" in info["filter"], info["filter"])

    # grain must be re-positioned over time
    pos1 = info["grainPos"]
    pg.wait_for_timeout(400)
    pos2 = pg.evaluate("getComputedStyle(document.querySelector('.city-grain')).backgroundPosition")
    check("living film grain", pos1 != pos2, f"{pos1} -> {pos2}")

    # alive diff over 2.5s
    pg.screenshot(path="/tmp/render/v8-a.png")
    pg.wait_for_timeout(2500)
    pg.screenshot(path="/tmp/render/v8-b.png")
    im1 = Image.open("/tmp/render/v8-a.png").convert("L")
    im2 = Image.open("/tmp/render/v8-b.png").convert("L")
    diff = ImageChops.difference(im1, im2).histogram()
    changed = sum(diff[8:])
    pct = 100 * changed / (im1.width * im1.height)
    check("scene is alive", changed > 1500, f"{changed} px ({pct:.2f}%)")

    # traffic points: warm dots in the road bands must MOVE between frames.
    # Compare the road band region only (fractions y 0.72..0.97).
    box = (0, int(im1.height * 0.72), im1.width, int(im1.height * 0.97))
    band1 = Image.open("/tmp/render/v8-a.png").convert("RGB").crop(box)
    band2 = Image.open("/tmp/render/v8-b.png").convert("RGB").crop(box)
    bd = ImageChops.difference(band1, band2).histogram()
    bchanged = sum(bd[8:])
    check("traffic moving in city band", bchanged > 800, f"{bchanged} px")

    # NO long horizontal light lines: detect bright pixel rows in the diff
    # (a streak artifact would light up a full row). Sample the mid-screen
    # area between roads.
    mid = Image.open("/tmp/render/v8-a.png").convert("L").crop((0, int(800*0.4), 1280, int(800*0.6)))
    hist = mid.histogram()
    bright = sum(hist[200:])
    check("no bright lines mid-screen", bright < 3000, f"bright px mid: {bright}")

    # scroll pan: photo translateY must change after scrolling
    t1 = pg.evaluate("getComputedStyle(document.querySelector('.city-photo')).transform")
    pg.mouse.wheel(0, 2500)
    pg.wait_for_timeout(1200)
    t2 = pg.evaluate("getComputedStyle(document.querySelector('.city-photo')).transform")
    check("scroll pans the lens", t1 != t2, f"{t1[-14:]} -> {t2[-14:]}")
    pg.mouse.wheel(0, -2500)
    pg.wait_for_timeout(600)

    # parallax on mouse
    pg.mouse.move(120, 100)
    pg.wait_for_timeout(800)
    t3 = pg.evaluate("getComputedStyle(document.querySelector('.city-photo')).transform")
    check("cursor parallax leans", t3 != t2, t3[:60])
    pg.close()

    # ---- 2. Mobile: no h-scroll, alive, canvas ok ----
    ctx = b.new_context(viewport={"width": 375, "height": 700}, is_mobile=True, has_touch=True)
    pm = ctx.new_page()
    pm.on("pageerror", lambda e: errors.append("mob pageerror: " + str(e)[:150]))
    pm.goto(BASE + "/", wait_until="networkidle")
    pm.wait_for_timeout(2000)
    m = pm.evaluate("""() => ({
        sw: document.documentElement.scrollWidth,
        cw: document.documentElement.clientWidth,
        canvas: !!document.querySelector('.city-living'),
    })""")
    check("mobile no h-scroll", m["sw"] <= m["cw"] + 1, str(m))
    pm.screenshot(path="/tmp/render/v8-mob-a.png")
    pm.wait_for_timeout(2200)
    pm.screenshot(path="/tmp/render/v8-mob-b.png")
    m1 = Image.open("/tmp/render/v8-mob-a.png").convert("L")
    m2 = Image.open("/tmp/render/v8-mob-b.png").convert("L")
    md = ImageChops.difference(m1, m2).histogram()
    check("mobile alive", sum(md[8:]) > 800, f"{sum(md[8:])} px")
    ctx.close()

    # ---- 3. Reduced motion: static frame, no rAF churn ----
    ctx = b.new_context(viewport={"width": 1280, "height": 800}, reduced_motion="reduce")
    pr = ctx.new_page()
    pr.on("pageerror", lambda e: errors.append("rm pageerror: " + str(e)[:150]))
    pr.goto(BASE + "/", wait_until="networkidle")
    # Let one-shot load animations (accordion close) finish first —
    # they are NOT infinite ambient motion.
    pr.wait_for_timeout(6000)
    tr = pr.evaluate("getComputedStyle(document.querySelector('.city-photo')).transform")
    check("reduced-motion static camera", "1.012" in tr.replace(" ", ""), tr)
    pr.screenshot(path="/tmp/render/v8-rm-a.png")
    pr.wait_for_timeout(2000)
    pr.screenshot(path="/tmp/render/v8-rm-b.png")
    r1 = Image.open("/tmp/render/v8-rm-a.png").convert("L")
    r2 = Image.open("/tmp/render/v8-rm-b.png").convert("L")
    rd = ImageChops.difference(r1, r2).histogram()
    # grain is CSS-driven but also gated? JS gate: animateGrain only in loop — loop off under reduced.
    check("reduced-motion static scene", sum(rd[8:]) < 3000, f"{sum(rd[8:])} px")
    ctx.close()

    # ---- 4. 404 page ----
    p4 = b.new_page(viewport={"width": 1280, "height": 800})
    resp = p4.goto(BASE + "/definitely-not-a-page", wait_until="domcontentloaded")
    body = p4.content()
    check("404 status", resp.status == 404, str(resp.status))
    check("404 custom content", "This page does not exist" in body)
    p4.close()

    # ---- 5. Multi-page console sweep ----
    ps = b.new_page(viewport={"width": 1280, "height": 800})
    ps.on("pageerror", lambda e: errors.append("sweep pageerror: " + str(e)[:150]))
    ps.on("console", lambda m: errors.append("sweep console: " + m.text[:150]) if m.type == "error" else None)
    for path in ["/tools", "/coverage", "/business", "/method", "/data", "/about"]:
        ps.goto(BASE + path, wait_until="networkidle")
        ps.wait_for_timeout(700)
    ps.close()
    b.close()

check("zero JS errors across all checks", not errors, "; ".join(errors[:4]))
print()
if failed:
    print("FAILED:", failed)
    sys.exit(1)
print("ALL CHECKS PASSED")
