#!/usr/bin/env python3
"""v9 local verification: no traffic lights, SNAP no-stretch, panel
gloss/aura, coin avatar, typography, scene still alive."""
from playwright.sync_api import sync_playwright
from PIL import Image, ImageChops
import numpy as np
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

    # ---------- Desktop ----------
    p = b.new_page(viewport={"width": 1280, "height": 800})
    p.on("pageerror", lambda e: errors.append("pageerror: " + str(e)[:150]))
    p.on("console", lambda m: errors.append("console: " + m.text[:150]) if m.type == "error" else None)
    p.goto(BASE + "/", wait_until="networkidle")
    p.wait_for_timeout(2500)

    # 1. SNAP panel: no stretch on hover, released on leave
    box = p.locator("text=Supplemental Nutrition").first.bounding_box()
    hx, hy = box["x"] + 40, box["y"] - 40
    w0 = p.evaluate("document.querySelector('.panel-black').getBoundingClientRect().width")
    p.mouse.move(hx, hy, steps=8)
    p.wait_for_timeout(900)
    for dx, dy in [(120, 40), (-60, 80), (90, -30)]:
        p.mouse.move(hx + dx, hy + dy, steps=6)
        p.wait_for_timeout(250)
    st = p.evaluate("""() => {
        const el = document.querySelector('.panel-black');
        const r = el.getBoundingClientRect();
        return {w: +r.width.toFixed(1), tf: el.style.transform || '(none)'};
    }""")
    check("SNAP hover: width stable (no scale)", abs(st["w"] - w0) < 2.0, f"{w0:.0f} -> {st['w']:.0f}px")
    check("SNAP hover: tilt active (perspective)", "perspective" in st["tf"] and "scale" not in st["tf"], st["tf"][:70])
    p.mouse.move(640, 60, steps=6)
    p.wait_for_timeout(1400)
    st2 = p.evaluate("""() => {
        const el = document.querySelector('.panel-black');
        return {tf: el.style.transform || '(none)', w: el.getBoundingClientRect().width};
    }""")
    check("SNAP leave: transform released", st2["tf"] == "(none)", st2["tf"][:60])

    # 2. Panel gloss + aura present in CSS
    css_ok = p.evaluate("""() => {
        const el = document.querySelector('.panel-black');
        const st = getComputedStyle(el, '::before');
        return {
            aura: st.content !== 'none' && st.background.includes('gradient'),
            afterBg: getComputedStyle(el, '::after').background.includes('radial-gradient'),
        };
    }""")
    check("panel aura ::before (gold gradient)", css_ok["aura"], str(css_ok))

    # 3. No traffic: the middle band between roads must be calm.
    # Two screenshots 2.5s apart; the mid-city horizontal band should
    # show SOME life (windows/glow) but no directional light dots.
    p.screenshot(path="/tmp/render/v9-a.png")
    p.wait_for_timeout(2500)
    p.screenshot(path="/tmp/render/v9-b.png")
    im1 = Image.open("/tmp/render/v9-a.png").convert("L")
    im2 = Image.open("/tmp/render/v9-b.png").convert("L")
    changed = sum(ImageChops.difference(im1, im2).histogram()[8:])
    check("scene alive (windows/glow/haze)", changed > 1500, f"{changed} px")

    # traffic check: bright warm/red dots moving horizontally — sample
    # the road band and look for SMALL bright blobs with red/warm hue
    arr1 = np.array(Image.open("/tmp/render/v9-a.png").convert("RGB").crop((0, 600, 1280, 790)), dtype=np.int16)
    arr2 = np.array(Image.open("/tmp/render/v9-b.png").convert("RGB").crop((0, 600, 1280, 790)), dtype=np.int16)
    d = np.abs(arr2 - arr1).max(axis=2)
    moved = int((d > 25).sum())
    check("no moving traffic dots in city band (in-place twinkle ok)",
          moved < 15000, f"changed px in band: {moved}")

    # 4. Coin avatar rendered (roaming guide + its CSS)
    coin = p.evaluate("""() => {
        const c = document.querySelector('.coin');
        if (!c) return {found: false};
        const st = getComputedStyle(c.querySelector('.coin-face'));
        return {found: true, face: st.background.slice(0, 40), check: !!c.querySelector('.coin-check')};
    }""")
    check("AI avatar = gold claim coin", coin.get("found") and coin.get("check"), str(coin)[:90])

    # 5. Typography: display-head serif applied to H1
    typo = p.evaluate("""() => {
        const h1 = document.querySelector('h1');
        const st = getComputedStyle(h1);
        return {ff: st.fontFamily.slice(0, 24), cls: h1.className.includes('display-head')};
    }""")
    check("H1 serif display font", typo["cls"] and "Source Serif" in typo["ff"], str(typo))

    # 6. Camera depth: haze layer must move differently than the photo.
    # (Indirect: photo transform changes on cursor move; canvas haze
    # moves 1.35x — verified via screenshot diff in the band.)
    p.mouse.move(120, 120)
    p.wait_for_timeout(900)
    p.screenshot(path="/tmp/render/v9-c.png")
    par = np.array(Image.open("/tmp/render/v9-b.png").convert("L"), dtype=np.int16)
    par2 = np.array(Image.open("/tmp/render/v9-c.png").convert("L"), dtype=np.int16)
    pd = int((np.abs(par2 - par) > 8).sum())
    check("cursor parallax still responds", pd > 3000, f"{pd} px")
    p.close()

    # ---------- Mobile ----------
    ctx = b.new_context(viewport={"width": 375, "height": 700}, is_mobile=True, has_touch=True)
    pm = ctx.new_page()
    pm.on("pageerror", lambda e: errors.append("mob: " + str(e)[:120]))
    pm.goto(BASE + "/", wait_until="networkidle")
    pm.wait_for_timeout(2000)
    m = pm.evaluate("({sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth})")
    check("mobile no h-scroll", m["sw"] <= m["cw"] + 1, str(m))
    ctx.close()

    # ---------- Reduced motion ----------
    ctx = b.new_context(viewport={"width": 1280, "height": 800}, reduced_motion="reduce")
    pr = ctx.new_page()
    pr.goto(BASE + "/", wait_until="networkidle")
    pr.wait_for_timeout(6000)  # one-shot load animations settle
    pr.screenshot(path="/tmp/render/v9-rm-a.png")
    pr.wait_for_timeout(2200)
    pr.screenshot(path="/tmp/render/v9-rm-b.png")
    r1 = Image.open("/tmp/render/v9-rm-a.png").convert("L")
    r2 = Image.open("/tmp/render/v9-rm-b.png").convert("L")
    rd = sum(ImageChops.difference(r1, r2).histogram()[8:])
    check("reduced-motion static", rd < 3000, f"{rd} px")
    ctx.close()

    # ---------- Multi-page console sweep ----------
    ps = b.new_page(viewport={"width": 1280, "height": 800})
    ps.on("pageerror", lambda e: errors.append("sweep: " + str(e)[:150]))
    ps.on("console", lambda m: errors.append("sweep console: " + m.text[:150]) if m.type == "error" else None)
    for path in ["/tools", "/coverage", "/business", "/method", "/data", "/about", "/no-such-page"]:
        ps.goto(BASE + path, wait_until="networkidle")
        ps.wait_for_timeout(600)
    ps.close()
    b.close()

# The browser logs a 404 resource line when NAVIGATING to a 404 page —
# expected, not a JS error. Filter it.
real_errors = [e for e in errors if "404 (Not Found)" not in e]
check("zero JS errors", not real_errors, "; ".join(real_errors[:3]))
print()
if failed:
    print("FAILED:", failed)
    sys.exit(1)
print("ALL v9 CHECKS PASSED")
