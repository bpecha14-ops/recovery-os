import { NextResponse } from "next/server";
import { FRESHNESS_DAYS } from "@/lib/rights-packages";

/**
 * Public Directory Index API — the JSON schema of the directory-package
 * format (facts.json), documented from the actual TypeScript types.
 * The full commercial fields (eligibility rules, steps, documents,
 * amounts, claim packets) ship behind API keys — see /business.
 */

export function GET() {
  return NextResponse.json(
    {
      $schema: "https://json-schema.org/draft/2020-12/schema",
      title: "CivicClaim public directory package (facts.json)",
      type: "object",
      required: [
        "package_id",
        "country",
        "domain",
        "language",
        "openfisca",
        "valid_until",
        "programs",
      ],
      properties: {
        package_id: {
          type: "string",
          pattern: "^[a-z0-9-]+-[a-z]+-\\d{4}q[1-4]$",
          description: "country-domain-quarter of the last check",
        },
        country: { type: "string" },
        domain: {
          type: "string",
          enum: ["benefits", "pensions", "housing"],
        },
        language: { type: "string", default: "en" },
        openfisca: {
          type: "object",
          required: ["compatible", "variable_prefix"],
          properties: {
            compatible: { const: true },
            variable_prefix: { type: "string" },
          },
        },
        verifier: {
          type: ["object", "null"],
          description:
            "named local verifier sign-off (legal aid attorney, paralegal, clinic) — an extra signature layer on top of the source-verified records",
          required: ["name", "role", "org", "verified_at"],
          properties: {
            name: { type: "string" },
            role: { type: "string" },
            org: { type: "string" },
            verified_at: { type: "string", format: "date" },
          },
        },
        valid_until: {
          type: "string",
          format: "date",
          description: `lastChecked + ${FRESHNESS_DAYS} days; expired packages auto-hide from search and results until re-verified`,
        },
        last_checked: { type: "string", format: "date" },
        programs: {
          type: "array",
          items: {
            type: "object",
            required: ["id", "title", "summary", "source", "updated_at"],
            properties: {
              id: { type: "string" },
              title: { type: "string" },
              summary: { type: "string" },
              category: { type: "string" },
              agency: { type: "string" },
              source: {
                type: "object",
                required: ["url", "checked_at", "check"],
                properties: {
                  url: { type: "string", format: "uri" },
                  checked_at: { type: "string", format: "date" },
                  check: {
                    type: "string",
                    enum: ["verified"],
                  },
                },
              },
              apply_url: { type: "string", format: "uri" },
              updated_at: { type: "string", format: "date" },
            },
          },
        },
      },
    },
    {
      headers: {
        "Cache-Control": "public, max-age=86400",
      },
    },
  );
}
