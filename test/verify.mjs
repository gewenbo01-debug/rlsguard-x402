import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import {
  SAMPLE_HARDENED_SCHEMA,
  SAMPLE_UNSAFE_MIGRATION_PR,
  SAMPLE_VULNERABLE_SCHEMA,
  auditRlsSchema,
  evaluateRlsCiGate,
  generateHardenedSql,
} from "../src/rlsEngine.js";
import { routeRequest } from "../src/router.js";
import { buildZipBuffer, evaluateTransferReceipt, signKitToken, verifyKitToken } from "../src/txVerifier.js";

// 1. Engine unit tests
const vulnAudit = auditRlsSchema({ sqlText: SAMPLE_VULNERABLE_SCHEMA });
assert.equal(vulnAudit.verdict, "BLOCK");
assert.ok(vulnAudit.criticalCount >= 4, "Must catch missing RLS, USING(true), user_metadata, SECURITY DEFINER");
assert.ok(vulnAudit.findings.some((f) => f.ruleId === "RG01"));
assert.ok(vulnAudit.findings.some((f) => f.ruleId === "RG02"));
assert.ok(vulnAudit.findings.some((f) => f.ruleId === "RG03"));
assert.ok(vulnAudit.findings.some((f) => f.ruleId === "RG04"));
assert.ok(vulnAudit.findings.some((f) => f.ruleId === "RG05"));

const cleanAudit = auditRlsSchema({ sqlText: SAMPLE_HARDENED_SCHEMA });
assert.equal(cleanAudit.verdict, "PASS");
assert.equal(cleanAudit.readinessScore, 100);

const patch = generateHardenedSql({ sqlText: SAMPLE_VULNERABLE_SCHEMA });
assert.ok(patch.hardenedSql.includes("ENABLE ROW LEVEL SECURITY"));
assert.ok(patch.hardenedSql.includes("FORCE ROW LEVEL SECURITY"));
assert.ok(patch.hardenedSql.includes("SET search_path = ''"));
assert.ok(patch.hardenedSql.includes("security_invoker = true"));

const ciRes = evaluateRlsCiGate({ sqlText: SAMPLE_UNSAFE_MIGRATION_PR });
assert.equal(ciRes.gateVerdict, "FAIL_PR");
assert.equal(ciRes.exitCode, 1);

// 2. ZIP & 5-chain USDC/USDT verification
const zipBuf = buildZipBuffer();
assert.equal(zipBuf.slice(0, 2).toString("utf8"), "PK");
const tmpZip = path.join(os.tmpdir(), `rlsguard-test-${Date.now()}.zip`);
fs.writeFileSync(tmpZip, zipBuf);
const zipCheck = spawnSync("python3", ["-c", `import zipfile; z=zipfile.ZipFile('${tmpZip}'); assert z.testzip() is None; print(len(z.namelist()))`], { encoding: "utf8" });
fs.unlinkSync(tmpZip);
assert.equal(zipCheck.status, 0);
assert.equal(zipCheck.stdout.trim(), "8");

const tok = signKitToken({ txHash: "0x" + "a".repeat(64), chain: "base", symbol: "USDC", amountUsd: 19 });
assert.equal(verifyKitToken(tok).valid, true);

const arbUsdtReceipt = {
  status: "0x1",
  transactionHash: "0x" + "b".repeat(64),
  logs: [
    {
      address: "0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9",
      topics: [
        "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef",
        "0x0000000000000000000000001111111111111111111111111111111111111111",
        "0x000000000000000000000000240C74A953Fc04Fe8cD713c68b53e94d9b449F8C",
      ],
      data: "0x" + (19000000).toString(16),
    },
  ],
};
assert.equal(evaluateTransferReceipt({ receipt: arbUsdtReceipt, chainKey: "arbitrum", minUsd: 19 }).ok, true);

// 3. HTTP routes + 402-first + MCP + stdio
const server = http.createServer((req, res) => routeRequest(req, res));
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const port = server.address().port;
const base = `http://127.0.0.1:${port}`;

try {
  for (const p of [
    "/",
    "/icon.svg",
    "/robots.txt",
    "/sitemap.xml",
    "/llms.txt",
    "/openapi.json",
    "/.well-known/x402.json",
    "/.well-known/mcp.json",
    "/api/health",
    "/api/sample/audit",
    "/api/sample/harden",
    "/api/sample/ci-gate",
    "/api/sample/risk",
    "/api/sample-kit",
    "/badge.svg",
    "/report",
    "/guides/supabase-rls-multi-tenant-checklist",
  ]) {
    const r = await fetch(`${base}${p}`);
    assert.equal(r.status, 200, `Expected 200 on ${p}`);
  }
  const headRoot = await fetch(`${base}/`, { method: "HEAD" });
  assert.equal(headRoot.status, 200);

  for (const paid of [
    { method: "POST", path: "/api/rls/audit" },
    { method: "POST", path: "/api/rls/harden" },
    { method: "POST", path: "/api/rls/ci-gate" },
    { method: "GET", path: "/api/rls/fixtures" },
  ]) {
    const r = await fetch(`${base}${paid.path}`, { method: paid.method });
    assert.equal(r.status, 402, `Expected 402 on ${paid.path}`);
    assert.ok(r.headers.get("payment-required"));
    assert.ok(r.headers.get("access-control-expose-headers")?.includes("PAYMENT-REQUIRED"));
  }

  const initRes = await fetch(`${base}/mcp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2026-07-28" } }),
  });
  const initJson = await initRes.json();
  assert.equal(initJson.result.protocolVersion, "2026-07-28");
  assert.equal(initJson.result.serverInfo.title, "RLSGuard x402");

  const listRes = await fetch(`${base}/mcp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }),
  });
  const listJson = await listRes.json();
  assert.equal(listJson.result.tools.length, 4);
  for (const t of listJson.result.tools) {
    assert.equal(t.annotations.readOnlyHint, true);
  }

  const stdioOut = spawnSync("node", ["bin/cli.mjs", "--stdio"], {
    input: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }) + "\n",
    encoding: "utf8",
  });
  assert.equal(stdioOut.status, 0);
  assert.ok(stdioOut.stdout.includes("audit_rls_schema"));
  console.log("ALL RLSGUARD TESTS PASSED!");
} finally {
  server.close();
}
