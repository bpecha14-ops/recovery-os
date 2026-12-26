/**
 * Dictionary path resolution shared by t(), tArr() and tRaw().
 *
 * A path is dot-separated, and any segment may be written in bracket
 * notation when the key itself contains a character a dot path cannot
 * express: civic.wizard.qResidencyOptions['permanent-resident'],
 * how.steps[0].title. Plain dot paths resolve exactly as before.
 */

/** Splits "a.b['c-d'].e[0]" into ["a", "b", "c-d", "e", "0"]. */
export function pathSegments(path: string): string[] {
  const segments: string[] = [];
  let i = 0;
  while (i < path.length) {
    const ch = path[i];
    if (ch === ".") {
      i += 1;
      continue;
    }
    if (ch === "[") {
      const close = path.indexOf("]", i);
      if (close < 0) break;
      const raw = path.slice(i + 1, close).trim();
      const quoted = raw.match(/^(['"])([\s\S]*)\1$/);
      segments.push(quoted ? quoted[2] : raw);
      i = close + 1;
      continue;
    }
    let end = path.length;
    for (const stop of [".", "["]) {
      const at = path.indexOf(stop, i);
      if (at >= 0 && at < end) end = at;
    }
    segments.push(path.slice(i, end));
    i = end;
  }
  return segments;
}

/** Resolves a dictionary path; undefined when any segment is missing. */
export function lookup(obj: unknown, path: string): unknown {
  return pathSegments(path).reduce<unknown>((acc, key) => {
    if (acc !== null && typeof acc === "object" && key in (acc as Record<string, unknown>)) {
      return (acc as Record<string, unknown>)[key];
    }
    return undefined;
  }, obj);
}

/**
 * Readable stand-in for a key that is missing from every dictionary.
 * Users should never see a machine path such as "civic.wizard.qIncome";
 * a humanised last segment is still wrong copy, but it is readable while
 * the missing key is fixed.
 */
export function humanizeKey(path: string): string {
  const segments = pathSegments(path);
  const last = segments[segments.length - 1] ?? path;
  return last
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}
