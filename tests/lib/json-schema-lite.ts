/**
 * Minimal JSON Schema validator for the subset the rule-pack schema uses
 * (2020-12: type, const, enum, required, properties, additionalProperties,
 * items, minItems, minLength, minimum, maximum, pattern, format date,
 * $ref to local $defs). Exists so the test suite needs no new dependency.
 */
export type Schema = boolean | Record<string, unknown>;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function matchesType(type: string, value: unknown): boolean {
  switch (type) {
    case "object":
      return isObject(value);
    case "array":
      return Array.isArray(value);
    case "string":
      return typeof value === "string";
    case "boolean":
      return typeof value === "boolean";
    case "null":
      return value === null;
    case "number":
      return typeof value === "number" && Number.isFinite(value);
    case "integer":
      return Number.isInteger(value);
    default:
      return false;
  }
}

function resolveRef(root: Schema, pointer: string): Schema {
  let cur: unknown = root;
  for (const part of pointer.replace(/^#\//, "").split("/")) {
    if (!isObject(cur)) return true;
    cur = cur[part];
  }
  return (cur ?? true) as Schema;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function walk(schema: Schema, value: unknown, path: string, root: Schema, errors: string[]): void {
  if (schema === true) return;
  if (schema === false) {
    errors.push(`${path}: value not allowed`);
    return;
  }
  const s = schema as Record<string, any>;
  if (typeof s.$ref === "string") walk(resolveRef(root, s.$ref), value, path, root, errors);

  if (s.type !== undefined) {
    const types: string[] = Array.isArray(s.type) ? s.type : [s.type];
    if (!types.some((t) => matchesType(t, value))) errors.push(`${path}: expected ${types.join(" | ")}`);
  }
  if ("const" in s && !same(value, s.const)) errors.push(`${path}: must equal ${JSON.stringify(s.const)}`);
  if (Array.isArray(s.enum) && !s.enum.some((e: unknown) => same(e, value))) errors.push(`${path}: must be one of ${JSON.stringify(s.enum)}`);

  if (typeof value === "string") {
    if (typeof s.minLength === "number" && value.length < s.minLength) errors.push(`${path}: shorter than ${s.minLength}`);
    if (typeof s.pattern === "string" && !new RegExp(s.pattern, "u").test(value)) errors.push(`${path}: does not match ${s.pattern}`);
    if (s.format === "date" && !/^\d{4}-\d{2}-\d{2}$/.test(value)) errors.push(`${path}: not a date`);
  }
  if (typeof value === "number") {
    if (typeof s.minimum === "number" && value < s.minimum) errors.push(`${path}: below ${s.minimum}`);
    if (typeof s.maximum === "number" && value > s.maximum) errors.push(`${path}: above ${s.maximum}`);
  }
  if (Array.isArray(value)) {
    if (typeof s.minItems === "number" && value.length < s.minItems) errors.push(`${path}: fewer than ${s.minItems} items`);
    if (s.items !== undefined) value.forEach((item, i) => walk(s.items as Schema, item, `${path}/${i}`, root, errors));
  }
  if (isObject(value)) {
    for (const key of (s.required as string[] | undefined) ?? []) {
      if (!(key in value)) errors.push(`${path}: missing required "${key}"`);
    }
    const props = (s.properties ?? {}) as Record<string, Schema>;
    for (const [key, sub] of Object.entries(props)) {
      if (key in value) walk(sub, value[key], `${path}/${key}`, root, errors);
    }
    if (s.additionalProperties === false) {
      for (const key of Object.keys(value)) {
        if (!(key in props)) errors.push(`${path}: unexpected property "${key}"`);
      }
    }
  }
}

/** Returns every violation of `value` against `schema`; empty means valid. */
export function validateSchema(schema: Schema, value: unknown): string[] {
  const errors: string[] = [];
  walk(schema, value, "#", schema, errors);
  return errors;
}
