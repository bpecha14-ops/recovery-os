#!/usr/bin/bash
# Probe URLs the way scripts/check-sources.mjs sees them:
# status, final URL after redirects, and the page title. Read-only.
#   scripts/url_probe.sh https://example.com/a https://example.org/b
UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36"
for url in "$@"; do
  body=$(mktemp)
  out=$(curl -sS -L --http1.1 --compressed --max-redirs 8 -m 25 -A "$UA" -o "$body" -w '%{http_code} %{url_effective}' "$url" 2>&1)
  code=${out%% *}; final=${out#* }
  title=$(grep -o -i '<title[^>]*>[^<]*' "$body" 2>/dev/null | head -n 1 | sed -E 's/<title[^>]*>//' | tr -s ' \n' ' ' | cut -c1-90)
  printf '%s | %s | %s\n' "$code" "$final" "$title"
  rm -f "$body"
done
