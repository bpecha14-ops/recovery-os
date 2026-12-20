"use client";

import { useMemo, useState } from "react";
import {
  KIND_LABELS,
  STATUS_HINTS,
  STATUS_LABELS,
  STATUS_TONES,
  SOURCE_STATUSES,
  type HealthEntry,
} from "@/lib/source-health";

/**
 * Filterable source table for /health. Filtering is client-side over the
 * committed snapshot: no request is made when a filter changes and nothing
 * from the filter is written to the URL or to storage.
 */

export interface HealthRow {
  id: string;
  kind: string;
  title: string;
  operator: string | null;
  jurisdiction: string;
  url: string;
  programPath: string | null;
  checkedAt: string | null;
  checkedDays: number | null;
  status: HealthEntry["status"];
  reason: string | null;
  httpStatus: number | null;
  finalUrl: string | null;
  redirectCount: number;
  hashChanged: boolean;
}

export function SourceHealthTable({
  rows,
  counts,
}: {
  rows: HealthRow[];
  counts: Record<string, number>;
}) {
  const [status, setStatus] = useState<string>("all");
  const [kind, setKind] = useState<string>("all");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (status === "all" || r.status === status) &&
        (kind === "all" || r.kind === kind) &&
        (!q ||
          r.title.toLowerCase().includes(q) ||
          r.jurisdiction.toLowerCase().includes(q) ||
          (r.operator ?? "").toLowerCase().includes(q) ||
          r.url.toLowerCase().includes(q)),
    );
  }, [rows, status, kind, query]);

  const shown = filtered.slice(0, 200);

  return (
    <div>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by status">
          <FilterChip active={status === "all"} onClick={() => setStatus("all")}>
            All {counts.all}
          </FilterChip>
          {SOURCE_STATUSES.map((s) => (
            <FilterChip key={s} active={status === s} onClick={() => setStatus(s)}>
              {STATUS_LABELS[s]} {counts[s] ?? 0}
            </FilterChip>
          ))}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <label className="sr-only" htmlFor="health-kind">
            Filter by kind
          </label>
          <select
            id="health-kind"
            value={kind}
            onChange={(e) => setKind(e.target.value)}
            className="h-9 rounded-lg border border-cf-line bg-cf-raised px-2.5 text-sm text-zinc-300"
          >
            <option value="all">All kinds</option>
            {Object.entries(KIND_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
          <label className="sr-only" htmlFor="health-query">
            Search sources
          </label>
          <input
            id="health-query"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search title, agency, jurisdiction or URL"
            autoComplete="off"
            inputMode="search"
            className="h-9 w-full rounded-lg border border-cf-line bg-cf-raised px-2.5 text-sm text-zinc-300 placeholder:text-zinc-600 sm:w-72"
          />
        </div>
      </div>

      <p className="mt-3 font-mono text-xs text-zinc-500">
        {filtered.length} of {rows.length} entries
        {filtered.length > shown.length ? ` (first ${shown.length} shown)` : ""}
      </p>

      <div className="mt-3 overflow-x-auto rounded-2xl border border-cf-line">
        <table className="w-full min-w-[880px] text-left text-sm">
          <thead className="bg-cf-raised/60 text-xs uppercase tracking-wider text-zinc-500">
            <tr>
              <th className="px-4 py-3 font-medium">Source</th>
              <th className="px-4 py-3 font-medium">Jurisdiction</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">HTTP</th>
              <th className="px-4 py-3 font-medium">Record last verified</th>
              <th className="px-4 py-3 font-medium">Official link</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-cf-line">
            {shown.map((r) => (
              <tr key={r.id} className="align-top">
                <td className="px-4 py-3">
                  <span className="font-medium text-zinc-100">{r.title}</span>
                  {r.operator ? (
                    <span className="mt-0.5 block text-xs text-zinc-500">{r.operator}</span>
                  ) : null}
                  <span className="mt-1 block text-[11px] text-zinc-600">{KIND_LABELS[r.kind] ?? r.kind}</span>
                  {r.hashChanged ? (
                    <span className="mt-1 block text-[11px] text-amber-300/90">Page text changed since the previous snapshot</span>
                  ) : null}
                  {r.finalUrl ? (
                    <span className="mt-1 block max-w-xs break-all text-[11px] text-sky-300/80">
                      moved to {r.finalUrl}
                    </span>
                  ) : null}
                </td>
                <td className="px-4 py-3 text-zinc-300">{r.jurisdiction}</td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-flex rounded-full border px-2 py-0.5 font-mono text-[11px] ${STATUS_TONES[r.status]}`}
                    title={STATUS_HINTS[r.status]}
                  >
                    {STATUS_LABELS[r.status]}
                  </span>
                  {r.reason ? (
                    <span className="mt-1 block font-mono text-[11px] text-zinc-600">{r.reason}</span>
                  ) : null}
                </td>
                <td className="px-4 py-3 font-mono text-xs text-zinc-400">
                  {r.httpStatus ?? "—"}
                </td>
                <td className="px-4 py-3 text-xs text-zinc-400">
                  {r.checkedAt ? (
                    <>
                      <span className="font-mono text-zinc-300">{r.checkedAt}</span>
                      <span className="mt-0.5 block text-zinc-600">
                        {r.checkedDays === null
                          ? ""
                          : `${r.checkedDays} days before the snapshot`}
                      </span>
                    </>
                  ) : (
                    <span className="text-zinc-600">no recorded check date</span>
                  )}
                </td>
                <td className="px-4 py-3">
                  <a
                    href={r.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="break-all font-mono text-xs text-cf-cyan hover:underline"
                  >
                    {r.url.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                  </a>
                  {r.programPath ? (
                    <a
                      href={r.programPath}
                      className="mt-1 block text-[11px] text-zinc-500 hover:text-cf-cyan"
                    >
                      CivicClaim record
                    </a>
                  ) : null}
                </td>
              </tr>
            ))}
            {shown.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-sm text-zinc-500">
                  No entry matches these filters.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-full border px-3 py-1 font-mono text-xs transition-colors ${
        active
          ? "border-cf-cyan/60 bg-cf-cyan/15 text-cf-cyan"
          : "border-cf-line bg-cf-raised text-zinc-400 hover:text-zinc-100"
      }`}
    >
      {children}
    </button>
  );
}
