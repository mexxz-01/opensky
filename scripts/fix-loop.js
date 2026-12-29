// Agentic fix loop: run tests, find failures, read files, edit, repeat.
//
// Usage: node scripts/fix-loop.js [testFile]
//
// Runs `node --test` on the given file (or all tests), parses failures,
// prints them with file:line so the agent can read, edit and re-run.
// Exits 0 when all tests pass, 1 when failures remain after the max rounds.
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");

const MAX_ROUNDS = 10;

function runTests(testFile) {
  const args = ["--test"];
  if (testFile) args.push(testFile);
  const result = spawnSync("node", args, {
    encoding: "utf8",
    timeout: 600000,
  });
  return { status: result.status, output: result.stdout + result.stderr };
}

// node:test prints one failing line per assertion, plus a summary block.
// Pull out the file:line anchors and the assertion message.
function parseFailures(output) {
  const failures = [];
  const lines = output.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!/^\s*[\d]+\s+\|\s+/.test(line)) continue;
    const m = line.match(/at\s+(.+?)\s*\(([^)]+):(\d+):(\d+)\)/);
    if (!m) continue;
    failures.push({
      line: line.trim(),
      file: m[2],
      lineNo: Number(m[3]),
      col: Number(m[4]),
      context: lines.slice(Math.max(0, i - 2), i + 3).join("\n"),
    });
  }
  return failures;
}

function fixLoop(testFile) {
  for (let round = 1; round <= MAX_ROUNDS; round++) {
    const { status, output } = runTests(testFile);
    if (status === 0) {
      console.log(`✓ All tests pass after round ${round - 1} edit(s).`);
      return true;
    }
    const failures = parseFailures(output);
    console.log(`\n=== Fix loop round ${round} ===`);
    console.log(`Test status: ${status}, failures found: ${failures.length}`);
    for (const f of failures) {
      console.log(`  ${f.file}:${f.lineNo}:${f.col}`);
      console.log(`    ${f.line}`);
    }
    // Stop here: the agent reads the listed files, makes edits, and
    // re-runs this script. It does not edit code autonomously.
    return false;
  }
  console.log(`✗ Still failing after ${MAX_ROUNDS} rounds.`);
  return false;
}

const ok = fixLoop(process.argv[2]);
process.exit(ok ? 0 : 1);
