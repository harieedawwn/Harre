/** What fell twice and what fell once, from Playwright's JSON report: node scripts/e2e-summary.mjs <report> <name of the shard> */
import { existsSync, readFileSync } from "node:fs";

const [file, shard = ""] = process.argv.slice(2);
if (!existsSync(file)) {
  console.log(`### ${shard}: no report, the run stopped before its end`);
  process.exit(0);
}
const { suites, stats, errors = [] } = JSON.parse(readFileSync(file, "utf8"));
const specs = (s) => [...(s.specs ?? []), ...(s.suites ?? []).flatMap(specs)];
const all = suites.flatMap(specs), of = (status) => all.filter((x) => x.tests.some((t) => t.status === status));
const line = (x) => `- ${x.file}:${x.line} ${x.title}`;
console.log(`### ${shard}: ${stats.expected} passed, ${stats.unexpected} fell twice, ${stats.flaky} fell once, ${stats.skipped} skipped or not reached, ${Math.round(stats.duration / 60000)} min`);
for (const [name, status] of [["FELL TWICE", "unexpected"], ["fell once", "flaky"]]) if (of(status).length) console.log([`**${name}**`, ...of(status).map(line)].join("\n"));
for (const e of errors.slice(0, 5)) console.log(`- error: ${String(e.message).replace(/\x1b\[[0-9;]*m/g, "").split("\n")[0]}`);
