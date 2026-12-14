/**
 * Cookieless analytics helpers: the exact /privacy contract — referrer
 * classification, Accept-Language country approximation, IP truncation
 * and aggregate-safe meta scrubbing.
 */
import { describe, expect, it } from "vitest";
import {
  classifyReferrer,
  countryFromHeaders,
  deviceFromHeaders,
  safeMeta,
  truncateIp,
} from "@/lib/analytics";

function req(headers: Record<string, string | null>) {
  return {
    headers: { get: (name: string) => headers[name.toLowerCase()] ?? null },
  } as Parameters<typeof countryFromHeaders>[0];
}

describe("classifyReferrer — coarse channels only", () => {
  it("no referrer → direct", () => {
    expect(classifyReferrer(null)).toBe("direct");
  });

  it("search engines", () => {
    expect(classifyReferrer("https://www.google.com/search?q=x")).toBe("search");
    expect(classifyReferrer("https://bing.com/")).toBe("search");
    expect(classifyReferrer("https://yandex.ru/some/path")).toBe("search");
  });

  it("AI answer engines", () => {
    expect(classifyReferrer("https://chatgpt.com/c/abc")).toBe("ai");
    expect(classifyReferrer("https://perplexity.ai/search/x")).toBe("ai");
  });

  it("social", () => {
    expect(classifyReferrer("https://x.com/status/1")).toBe("social");
    expect(classifyReferrer("https://t.me/somechannel")).toBe("social");
  });

  it("own domain is 'site' (any subdomain or path)", () => {
    expect(classifyReferrer("https://civicclaim.tech/tools")).toBe("site");
    expect(classifyReferrer("https://www.civicclaim.tech/")).toBe("site");
  });

  it("garbage → other, never throws", () => {
    expect(classifyReferrer("not a url")).toBe("other");
    expect(classifyReferrer("https://unknown.example.org/")).toBe("other");
  });
});

describe("countryFromHeaders — language, never geo IP", () => {
  it("en-US,ru;q=0.9 → US", () => {
    expect(countryFromHeaders(req({ "accept-language": "en-US,ru;q=0.9" }))).toBe(
      "US"
    );
  });

  it("bare language → uppercase code", () => {
    expect(countryFromHeaders(req({ "accept-language": "ru" }))).toBe("RU");
  });

  it("missing header → null", () => {
    expect(countryFromHeaders(req({}))).toBeNull();
  });
});

describe("deviceFromHeaders", () => {
  it("mobile UA → mobile", () => {
    expect(
      deviceFromHeaders(
        req({ "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)" })
      )
    ).toBe("mobile");
  });

  it("desktop UA → desktop", () => {
    expect(
      deviceFromHeaders(req({ "user-agent": "Mozilla/5.0 (X11; Linux x86_64)" }))
    ).toBe("desktop");
  });
});

describe("truncateIp — never a household identifier", () => {
  it("IPv4 keeps only the first two octets", () => {
    expect(truncateIp("203.0.113.42")).toBe("203.0");
  });

  it("IPv6 keeps only the first two groups", () => {
    expect(truncateIp("2001:db8:1234:5678::1")).toBe("2001:db8");
  });

  it("garbage → empty string", () => {
    expect(truncateIp("not-an-ip")).toBe("");
  });
});

describe("safeMeta — aggregate-safe values only", () => {
  it("keeps finite numbers and truncates strings", () => {
    expect(
      safeMeta({ rows: 123, source: "x".repeat(300) })
    ).toBe(JSON.stringify({ rows: 123, source: "x".repeat(120) }));
  });

  it("drops null/undefined and non-finite values", () => {
    expect(safeMeta({ a: undefined, b: null, c: Number.NaN, d: "keep" })).toBe(
      JSON.stringify({ d: "keep" })
    );
  });

  it("empty object → undefined (nothing stored)", () => {
    expect(safeMeta({})).toBeUndefined();
    expect(safeMeta()).toBeUndefined();
  });

  it("caps the serialized length at 500 chars", () => {
    const meta: Record<string, string> = {};
    for (let i = 0; i < 8; i++) meta[`k${i}`] = "y".repeat(120);
    expect(safeMeta(meta)!.length).toBeLessThanOrEqual(500);
  });
});
