// Verify the 1-click demo profile produces matches through the real
// eligibility engine, and that the IEEPA demo numbers are exact.
// Run: npx tsx scripts/verify_demo.ts
import { findMatches } from "../src/lib/eligibility-engine";
import { emptyProfile, type Profile } from "../src/lib/eligibility-engine";

const demo: Profile = {
  ...emptyProfile,
  region: "US",
  country: "United States",
  categories: [],
  age: 41,
  residency: "citizen",
  income: "low",
  household: "children",
  employment: "employed",
  situations: ["parent"],
  housing: "renter",
};

const matches = findMatches(demo);
console.log("demo profile matches:", matches.length);
for (const m of matches.slice(0, 8)) {
  console.log(` - ${m.verdict}: ${m.program.name}`);
}

// IEEPA demo: $120,000 @ 4.7%/yr from 2026-05-28, as of 2026-12-11
const p = 120000, rate = 0.047;
const last = new Date("2026-05-28T00:00:00Z");
const now = new Date("2026-12-11T00:00:00Z");
const total = Math.round(p + p * rate * ((now.getTime() - last.getTime()) / (365 * 86_400_000)));
console.log("IEEPA demo total (as of 2026-12-11):", total.toLocaleString("en-US"));
if (total !== 123044) {
  console.error("MISMATCH: expected 123044");
  process.exit(1);
}
if (matches.length === 0) {
  console.error("MISMATCH: demo profile produced no matches");
  process.exit(1);
}
console.log("OK");
