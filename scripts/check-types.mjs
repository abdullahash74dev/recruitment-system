// Runs the real type check (the root tsconfig.json has "files": [] and checks
// nothing) and fails if the number of errors grows past the recorded baseline.
// Lower MAX_ERRORS whenever errors are fixed; the goal is 0.
import { spawnSync } from "node:child_process";

const MAX_ERRORS = 66;

const result = spawnSync("npx", ["tsc", "--noEmit", "-p", "tsconfig.app.json"], { encoding: "utf8" });
const output = `${result.stdout ?? ""}${result.stderr ?? ""}`;
const errors = output.split("\n").filter((line) => line.includes("error TS"));

if (errors.length > MAX_ERRORS) {
  console.error(output);
  console.error(`\nType errors: ${errors.length} (allowed: ${MAX_ERRORS}). Fix the new errors above.`);
  process.exit(1);
}
console.log(`Type errors: ${errors.length} (allowed: ${MAX_ERRORS}).${errors.length < MAX_ERRORS ? " Lower MAX_ERRORS in scripts/check-types.mjs." : ""}`);
