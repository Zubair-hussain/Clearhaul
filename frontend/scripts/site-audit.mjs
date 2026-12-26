/**
 * Audits a running site with Lighthouse and fails if a score drops too low.
 *
 * Usage: npm run audit:site -- https://example.com
 * Without an address it audits the local production preview.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { launch } from "chrome-launcher";
import lighthouse from "lighthouse";

const MINIMUM = { performance: 0.6, accessibility: 0.95, "best-practices": 0.95, seo: 0.95 };
const url = process.argv[2] ?? "http://localhost:4173/";

const chrome = await launch({ chromeFlags: ["--headless=new"] });
const result = await lighthouse(url, {
  port: chrome.port,
  output: "html",
  logLevel: "error",
  onlyCategories: Object.keys(MINIMUM),
});
try {
  chrome.kill();
} catch (error) {
  // On Windows Chrome can still hold its temporary folder. The audit itself is complete.
  console.warn(`Chrome did not close cleanly: ${error.message}`);
}

if (!result) throw new Error(`Lighthouse could not audit ${url}`);
await mkdir("reports", { recursive: true });
await writeFile("reports/site-audit.html", String(result.report));

let failed = false;
for (const [name, minimum] of Object.entries(MINIMUM)) {
  const category = result.lhr.categories[name];
  const score = category?.score ?? 0;
  const passed = score >= minimum;
  failed ||= !passed;
  console.log(`${passed ? "pass" : "FAIL"}  ${name}  ${Math.round(score * 100)}`);
  for (const { id, weight } of category?.auditRefs ?? []) {
    const audit = result.lhr.audits[id];
    const auditScore = audit?.score ?? 1;
    if (weight > 0 && auditScore < 0.9) {
      console.log(`        ${audit.title} ${audit.displayValue ?? ""}`);
    }
  }
}
console.log("Full report: reports/site-audit.html");
process.exitCode = failed ? 1 : 0;
