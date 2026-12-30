#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { handleMcpRequest } from "../src/mcp.js";
import {
  auditRlsSchema,
  calculateExposureRisk,
  generateHardenedSql,
  generateRlsFixtures,
  getSampleAudit,
  getSampleCiGate,
  getSampleHardeningPlan,
} from "../src/rlsEngine.js";

const args = process.argv.slice(2);

function getArg(flag, fallback = null) {
  const idx = args.indexOf(flag);
  if (idx !== -1 && args[idx + 1] && !args[idx + 1].startsWith("--")) return args[idx + 1];
  return fallback;
}

if (args.includes("--stdio")) {
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on("line", async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    try {
      const rpc = JSON.parse(trimmed);
      const reply = await handleMcpRequest(rpc);
      if (reply !== null) process.stdout.write(`${JSON.stringify(reply)}\n`);
    } catch (err) {
      process.stdout.write(
        `${JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: err.message } })}\n`
      );
    }
  });
} else if (args.includes("--scan-dir")) {
  const rootDir = path.resolve(getArg("--scan-dir", "."));
  const files = [];
  function walk(dir) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (["node_modules", ".git", ".next", "dist"].includes(ent.name)) continue;
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(p);
      else if (/\.sql$/i.test(ent.name)) {
        files.push(p);
      }
    }
  }
  if (fs.existsSync(rootDir)) walk(rootDir);
  const combined = files.slice(0, 80).map((f) => fs.readFileSync(f, "utf8")).join("\n");
  const out = combined.trim()
    ? auditRlsSchema({ sqlText: combined, environment: "ci-scan-dir" })
    : { ok: true, verdict: "PASS", readinessScore: 100, findingsCount: 0, findings: [] };
  console.log(JSON.stringify({ scannedFiles: files.length, ...out }, null, 2));
  if (out.verdict === "BLOCK") process.exitCode = 1;
} else if (args.includes("--audit")) {
  const target = getArg("--audit");
  if (args.includes("--sample") || !target) {
    const out = getSampleAudit("vulnerable_supabase_schema");
    console.log(JSON.stringify(out, null, 2));
    if (out.verdict === "BLOCK") process.exitCode = 1;
  } else {
    const text = fs.existsSync(target) ? fs.readFileSync(target, "utf8") : target;
    const out = auditRlsSchema({ sqlText: text });
    console.log(JSON.stringify(out, null, 2));
    if (out.verdict === "BLOCK") process.exitCode = 1;
  }
} else if (args.includes("--harden")) {
  if (args.includes("--sample")) {
    console.log(JSON.stringify(getSampleHardeningPlan(), null, 2));
  } else {
    const target = getArg("--harden");
    const text = target && fs.existsSync(target) ? fs.readFileSync(target, "utf8") : target || "";
    console.log(JSON.stringify(generateHardenedSql({ sqlText: text }), null, 2));
  }
} else if (args.includes("--ci-gate")) {
  const out = getSampleCiGate();
  console.log(JSON.stringify(out, null, 2));
  if (out.gateVerdict === "FAIL_PR") process.exitCode = 1;
} else if (args.includes("--risk")) {
  console.log(
    JSON.stringify(
      calculateExposureRisk({
        tablesCount: Number(getArg("--tables", "12")),
        tenantRows: Number(getArg("--rows", "50000")),
        monthlyDspmSpendUsd: Number(getArg("--dspm", "800")),
      }),
      null,
      2
    )
  );
} else if (args.includes("--fixtures")) {
  console.log(JSON.stringify(generateRlsFixtures(), null, 2));
} else {
  console.log(`RLSGuard x402 CLI (https://rlsguard.psyverse.fun)
Usage:
  rlsguard-x402 --stdio
  rlsguard-x402 --audit --sample
  rlsguard-x402 --scan-dir .
  rlsguard-x402 --harden --sample
  rlsguard-x402 --ci-gate --sample
  rlsguard-x402 --risk --tables 12 --rows 50000
`);
}
