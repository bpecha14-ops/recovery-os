#!/usr/bin/env python3
"""OG image for civicclaim.tech — 1200x630, navy + gold brand look."""
from PIL import Image, ImageDraw, ImageFont

W, H = 1200, 630
BG = (6, 11, 24)
GOLD = (245, 192, 68)
WHITE = (240, 244, 250)
GRAY = (140, 148, 160)
LINE = (42, 50, 74)

img = Image.new("RGB", (W, H), BG)
d = ImageDraw.Draw(img)

# Subtle radial-ish glow: layered translucent ellipses (no alpha blend of
# gradients needed — two soft blobs drawn on an overlay then composited)
overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
od = ImageDraw.Draw(overlay)
od.ellipse([-200, -260, 520, 300], fill=(251, 191, 36, 16))
od.ellipse([800, 380, 1400, 860], fill=(245, 158, 11, 12))
img = Image.alpha_composite(img.convert("RGBA"), overlay).convert("RGB")
d = ImageDraw.Draw(img)

# Thin gold top rule + bottom baseline
d.rectangle([0, 0, W, 6], fill=GOLD)
d.rectangle([0, H - 2, W, H], fill=LINE)

f_brand = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 86)
f_tag = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 40)
f_sub = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 28)
f_mono = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf", 26)

# Emblem: scales-of-justice-ish glyph is overkill — a gold square + C
d.rectangle([72, 96, 132, 156], outline=GOLD, width=3)
d.text((84, 108), "C", font=f_brand, fill=GOLD)

d.text((152, 96), "CivicClaim", font=f_brand, fill=GOLD)

d.text((76, 250), "Find out what you're owed", font=f_tag, fill=WHITE)
d.text((76, 306), "under official programs.", font=f_tag, fill=WHITE)

d.text((76, 408), "28 countries · official sources on every answer", font=f_sub, fill=GRAY)
d.text((76, 450), "Benefits · tax credits · refunds · unclaimed money", font=f_sub, fill=GRAY)

d.text((76, 540), "civicclaim.tech", font=f_mono, fill=WHITE)
d.text((300, 546), "— free forever for individuals", font=f_sub, fill=GRAY)

img.save("/home/z/my-project/public/og-image.png", optimize=True)

# self-check: right size, non-blank, correct aspect
im = Image.open("/home/z/my-project/public/og-image.png")
h = im.convert("L").histogram()
nonwhite = 1 - h[255] / sum(h)
print("og-image:", im.size, "bytes:", __import__("os").path.getsize("/home/z/my-project/public/og-image.png"), "non-white:", round(nonwhite, 3))
assert im.size == (1200, 630) and nonwhite > 0.2
print("OK")
