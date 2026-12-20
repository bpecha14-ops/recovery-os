import type { Metadata } from "next";
import Link from "next/link";
import { EmbedBuilder } from "@/components/civic/embed-builder";
import { RULE_PACK_PATH, RULE_SCHEMA_PATH, loadRulePack } from "@/lib/rule-pack";
import { buildWidgetData } from "@/lib/widget-data";

/**
 * /embed — documentation for the Open Rule-Pack Standard v1 (JSON Schema +
 * CC BY 4.0 bulk export) and the embeddable widget. Every number comes from
 * the committed export; if the export is missing the page says so.
 */

export const metadata: Metadata = {
  title: "Rule pack and embeddable widget",
  description:
    "Download the CivicClaim rule pack (JSON Schema 2020-12, CC BY 4.0) or embed the zero-tracking widget for verified official programs.",
  alternates: { canonical: "/embed" },
};

export default function EmbedPage() {
  const pack = loadRulePack();
  const widget = buildWidgetData();

  return (
    <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
      <p className="font-mono text-xs tracking-widest text-cf-gold">Open infrastructure</p>
      <h1 className="mt-3 text-3xl font-bold tracking-tight text-zinc-50 sm:text-4xl">
        Rule pack and embeddable widget
      </h1>
      <p className="mt-4 max-w-3xl leading-relaxed text-zinc-400">
        Two artifacts for anyone who wants to reuse the catalog: a machine-readable
        rule pack with a schema that enforces{" "}
        <span className="text-zinc-200">no source, no result</span>, and a widget
        that lists verified programs on another site without tracking anyone.
        Both are generated from the same data layer as the public catalog.
      </p>

      <section className="mt-10" aria-labelledby="download-heading">
        <h2 id="download-heading" className="text-lg font-semibold text-zinc-50">
          Open Rule-Pack Standard v1
        </h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <a
            href={RULE_SCHEMA_PATH}
            className="panel-black rounded-2xl p-5 transition-all hover:-translate-y-0.5 hover:border-amber-400/30"
          >
            <p className="font-mono text-xs uppercase tracking-wider text-zinc-500">Schema</p>
            <p className="mt-1 font-mono text-sm text-cf-cyan">/schemas/civicclaim-rules.v1.schema.json</p>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">
              JSON Schema, draft 2020-12. Validates the export and anything built
              to the same standard.
            </p>
          </a>
          {pack ? (
            <a
              href={RULE_PACK_PATH}
              className="panel-black rounded-2xl p-5 transition-all hover:-translate-y-0.5 hover:border-amber-400/30"
            >
              <p className="font-mono text-xs uppercase tracking-wider text-zinc-500">Export</p>
              <p className="mt-1 font-mono text-sm text-cf-cyan">/data/civicclaim-rules.v1.json</p>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                {pack.counts.rules} rules across {pack.counts.jurisdictions}{" "}
                jurisdictions in {pack.counts.regions} regions, each with an official
                https source and a check date. License: CC BY 4.0.
              </p>
              <p className="mt-2 break-all font-mono text-[11px] text-zinc-600">
                {pack.name} {pack.version} · {pack.dataHash.slice(0, 30)}…
              </p>
            </a>
          ) : (
            <div className="rounded-2xl border border-cf-line bg-cf-raised p-5 text-sm text-zinc-400">
              The export has not been generated yet.{" "}
              <code className="font-mono text-zinc-300">node scripts/export-rules.mjs</code>{" "}
              writes it from the data layer.
            </div>
          )}
        </div>
        <p className="mt-4 text-sm leading-relaxed text-zinc-500">
          The export is deterministic: no timestamps, so the same data layer
          always produces the same file, and a stale copy is detectable by
          comparing bytes. <code className="font-mono text-zinc-400">dataHash</code>{" "}
          changes whenever any rule changes. The build regenerates the file when
          the data layer changes and the test suite fails when the committed
          copy is not fresh.
        </p>
      </section>

      <section className="mt-12" aria-labelledby="contract-heading">
        <h2 id="contract-heading" className="text-lg font-semibold text-zinc-50">
          What every rule must carry
        </h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-zinc-400">
          The schema requires these fields on every rule and allows no others
          at the rule level. A record that cannot fill them is not published.
        </p>
        <div className="mt-4 overflow-x-auto rounded-2xl border border-cf-line">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-cf-raised/60 text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-4 py-3 font-medium">Field</th>
                <th className="px-4 py-3 font-medium">Constraint</th>
                <th className="px-4 py-3 font-medium">Meaning</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cf-line">
              {[
                ["id", "kebab-case, unique", "Stable identifier of the program."],
                ["jurisdiction", "code + name + region", "Two-letter code (ISO 3166-1; EU for the European Union), the country name and the catalog region."],
                ["title", "at least 4 characters", "Program name as published by the agency."],
                ["sourceUrl", "https", "The official government page the record was verified against."],
                ["officialQuote", "text, verbatim, basis, note", "The fact statement the record was verified against. verbatim is false in v1: the text is the record's amount and deadline fields, not a word-for-word excerpt of the page."],
                ["checkedAt", "ISO date", "The day a person last verified the record against the source."],
                ["status", "always \"verified\"", "No other status is valid in the export."],
                ["nextStep", "action + https url", "The first concrete step and the official application page."],
              ].map(([field, constraint, meaning]) => (
                <tr key={field} className="align-top">
                  <td className="px-4 py-3 font-mono text-xs text-cf-cyan">{field}</td>
                  <td className="px-4 py-3 font-mono text-xs text-zinc-400">{constraint}</td>
                  <td className="px-4 py-3 leading-relaxed text-zinc-400">{meaning}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 max-w-3xl text-sm leading-relaxed text-zinc-400">
          The export also ships <code className="font-mono text-zinc-300">applyUrl</code>,{" "}
          <code className="font-mono text-zinc-300">amount</code>,{" "}
          <code className="font-mono text-zinc-300">deadlines</code>,{" "}
          <code className="font-mono text-zinc-300">steps</code>,{" "}
          <code className="font-mono text-zinc-300">documents</code>,{" "}
          <code className="font-mono text-zinc-300">eligibility</code> and the CivicClaim page{" "}
          <code className="font-mono text-zinc-300">path</code> for each rule. It is
          information, not legal advice; the agency decides.
        </p>
      </section>

      <section className="mt-12" aria-labelledby="widget-heading">
        <h2 id="widget-heading" className="text-lg font-semibold text-zinc-50">
          Embed the widget
        </h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-zinc-400">
          The widget lists the verified programs of one jurisdiction with amount,
          deadline, first step and the official source link. It is pre-rendered per
          jurisdiction (<code className="font-mono text-zinc-300">/widget/CA</code>) and
          also accepts <code className="font-mono text-zinc-300">/widget?jurisdiction=CA</code>.
          Only allowlisted jurisdiction codes are accepted; any other value shows the
          picker instead.
        </p>
        <div className="mt-6">
          <EmbedBuilder jurisdictions={widget.jurisdictions} />
        </div>
      </section>

      <section className="mt-12 grid gap-6 lg:grid-cols-2" aria-labelledby="privacy-heading">
        <div>
          <h2 id="privacy-heading" className="text-lg font-semibold text-zinc-50">
            Privacy and tracking
          </h2>
          <ul className="panel-black mt-4 space-y-2 rounded-2xl p-5 text-sm text-zinc-300">
            {[
              "No cookies, no localStorage or sessionStorage, no analytics, no pageview beacon. The widget route renders without any of the site's tracking components.",
              "No request after the page has loaded: the program list is built into the page at build time.",
              "The only URL parameters are the jurisdiction code and the theme, both checked against a fixed list. Nothing about the visitor is ever placed in the URL.",
              "Filtering by situation runs in the frame's memory only and is cleared on reload.",
              "Links to official pages open in a new tab with rel=\"noopener noreferrer\" and send no referrer, so the agency never learns which page embedded the widget.",
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-cf-teal" />
                {item}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="text-lg font-semibold text-zinc-50">Attribution</h2>
          <p className="mt-4 text-sm leading-relaxed text-zinc-400">
            The export and the widget's program data are published under{" "}
            <a
              href="https://creativecommons.org/licenses/by/4.0/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-cf-cyan hover:underline"
            >
              CC BY 4.0
            </a>
            . You may copy, redistribute and adapt them, including commercially, as
            long as you credit CivicClaim and link to{" "}
            <code className="font-mono text-zinc-300">https://civicclaim.tech/embed</code>,
            say what you changed, and do not imply that the agencies endorse you. A
            suitable line is:{" "}
            <span className="text-zinc-300">
              Program data: CivicClaim (civicclaim.tech), CC BY 4.0.
            </span>{" "}
            Official texts remain under their sources' terms; see{" "}
            <Link href="/data" className="text-cf-cyan hover:underline">
              /data
            </Link>{" "}
            for the open-data terms and{" "}
            <Link href="/health" className="text-cf-cyan hover:underline">
              /health
            </Link>{" "}
            for the current status of every source link.
          </p>
        </div>
      </section>
    </div>
  );
}
