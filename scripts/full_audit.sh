#!/usr/bin/env bash
# Full static audit of the CivicClaim codebase.
set -u
cd /home/z/my-project
FAIL=0

echo "═══ A. Все внутренние href → существуют ли файлы-маршруты? ═══"
# Collect internal page links
LINKS=$(grep -rhoE 'href="/[a-z0-9/-]*"' src/app src/components --include="*.tsx" | sed 's/href="//;s/"//' | sort -u)
ROUTES=$(find src/app -name "page.tsx" -o -name "route.ts" | sed 's|src/app||;s|/page.tsx||;s|/route.ts||')
for L in $LINKS; do
  BASE=$(echo "$L" | cut -d'#' -f1 | sed 's|/$||')
  [ -z "$BASE" ] && BASE="/"
  [ "$BASE" = "/" ] && continue
  if ! echo "$ROUTES" | grep -qx "$BASE"; then
    # dynamic route?
    if ! ls src/app${BASE%/*}/\[*\]/page.tsx >/dev/null 2>&1 && ! ls src/app${BASE}/\[*\]/page.tsx >/dev/null 2>&1; then
      echo "  DEAD LINK: $L"; FAIL=1
    fi
  fi
done
echo "  (no output above = all page links alive)"

echo "═══ B. Все id-якоря из href=\"#...\" определены? ═══"
ANCHORS=$(grep -rhoE 'href="/[a-z]*/#[a-z0-9-]*"' src/app src/components --include="*.tsx" | sed 's/.*#//' | sort -u)
IDS=$(grep -rhoE 'id="[a-z0-9-]*"' src/app src/components --include="*.tsx" | sed 's/id="//;s/"//' | sort -u)
for A in $ANCHORS; do
  echo "$IDS" | grep -qx "$A" || { echo "  MISSING ANCHOR: #$A"; FAIL=1; }
done
echo "  (no output above = all anchors defined)"

echo "═══ C. Секреты в рабочем дереве ═══"
SECRETS=$(grep -rnE "(ghp_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{60,}|sk-[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16})" src/ public/ *.md *.json *.ts *.js 2>/dev/null | grep -v node_modules | head -5)
[ -n "$SECRETS" ] && { echo "$SECRETS"; FAIL=1; } || echo "  clean"

echo "═══ D. .env не в git ═══"
git check-ignore .env >/dev/null 2>&1 && echo "  .env ignored ✓" || { ls .env >/dev/null 2>&1 && echo "  WARNING: .env exists and NOT ignored" || echo "  no .env"; }
TRACKED=$(git ls-files | grep -E "^\.env$" || true)
[ -n "$TRACKED" ] && { echo "  FAIL: .env tracked!"; FAIL=1; } || echo "  .env not tracked ✓ (.env.example is values-free and fine)"

echo "═══ E. robots.txt + canonical + sitemap ═══"
cat public/robots.txt
SITEMAP_ROUTES=$(grep -oE '"/[a-z-]*"' src/app/sitemap.ts | tr -d '"' | sort -u)
for R in $SITEMAP_ROUTES; do
  BASE="$R"; [ "$BASE" = "/" ] || BASE="$R"
  if ! echo "$ROUTES" | grep -qx "$BASE"; then echo "  SITEMAP DEAD: $R"; FAIL=1; fi
done
echo "  (no SITEMAP DEAD = ok)"

echo "═══ F. export const dynamic / metadata на стат. страницах ═══"
for P in about business contribute coverage data impact method privacy terms tools; do
  grep -l "generateStaticParams\|dynamic = " src/app/$P/page.tsx >/dev/null 2>&1 || echo "  $P: static ✓"
done

echo "═══ G. TODO/FIXME/console.log в src ═══"
grep -rn "TODO\|FIXME\|XXX" src/ --include="*.ts" --include="*.tsx" | grep -v node_modules | head -4
CONSOLES=$(grep -rn "console\.log\|console\.error\|console\.warn" src/ --include="*.ts" --include="*.tsx" | grep -v node_modules | grep -v "// eslint" | head -6)
[ -n "$CONSOLES" ] && echo "$CONSOLES" || echo "  no consoles"

echo "═══ RESULT ═══"
[ $FAIL -eq 0 ] && echo "AUDIT PASS" || echo "AUDIT FAIL"
exit $FAIL
