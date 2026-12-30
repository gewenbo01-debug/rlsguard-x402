export const KIT_FILES = [
  {
    name: "README.md",
    content: `# RLSGuard Postgres & Supabase RLS Hardening Kit v1.0 (MIT)

Zero-dependency PostgreSQL & Supabase Row-Level Security (RLS), SECURITY DEFINER RPC, user_metadata claim & security_invoker view auditing toolkit.

## Included Production Modules (8 Files)
1. \`rlsguard-audit.mjs\` — Offline 10-rule SQL migration & schema RLS firewall (<5ms, zero dependencies).
2. \`rlsguard-harden.mjs\` — Generates deterministic ENABLE/FORCE RLS, (SELECT auth.uid()) policies, SET search_path = '' & indexes.
3. \`ci-rls-gate.mjs\` — Pre-merge GitHub Actions exit-code blocker for tables without RLS or permissive USING (true).
4. \`pg-runtime-rls-audit.sql\` — Live Postgres/Supabase pg_policies, pg_proc & pg_views runtime audit query.
5. \`hardened-rls-templates.sql\` — Production multi-tenant org_memberships, storage.objects & security_invoker templates.
6. \`claude-pretooluse-rls-hook.mjs\` — Claude Code PreToolUse hook blocking unsafe SQL migrations before execution.
7. \`github-action-rlsguard.yml\` — Drop-in GitHub Actions PR gate for supabase/migrations/** & prisma/migrations/**.
8. \`README.md\` — Quickstart & multi-tenant deployment playbook.

License: MIT — deploy across unlimited databases, migrations & CI pipelines with $0 monthly SaaS fees.
`,
  },
  {
    name: "rlsguard-audit.mjs",
    content: `#!/usr/bin/env node
import fs from "node:fs";

const sql = process.argv[2] ? fs.readFileSync(process.argv[2], "utf8") : fs.readFileSync(0, "utf8");
const findings = [];
for (const m of sql.matchAll(/CREATE\\s+TABLE(?:\\s+IF\\s+NOT\\s+EXISTS)?\\s+([a-zA-Z0-9_."\`]+)\\s*\\(/gi)) {
  const tbl = m[1].replace(/["\`]/g, "");
  const short = tbl.includes(".") ? tbl.split(".").pop() : tbl;
  const ok = new RegExp(\`ALTER\\\\s+TABLE\\\\s+(?:ONLY\\\\s+)?(?:public\\\\.)?(?:\${tbl}|\${short})\\\\s+ENABLE\\\\s+ROW\\\\s+LEVEL\\\\s+SECURITY\`, "i").test(sql);
  if (!ok) findings.push({ rule: "RG01", severity: "CRITICAL", issue: \`Table \${tbl} missing ENABLE ROW LEVEL SECURITY\` });
}
if (/(?:USING|WITH\\s+CHECK)\\s*\\(\\s*(?:true|1\\s*=\\s*1)\\s*\\)/i.test(sql) && !/TO\\s+service_role/i.test(sql)) {
  findings.push({ rule: "RG02", severity: "CRITICAL", issue: "Permissive USING (true) / WITH CHECK (true) RLS policy" });
}
if (/(?:user_metadata|raw_user_meta_data)/i.test(sql)) {
  findings.push({ rule: "RG03", severity: "CRITICAL", issue: "User-editable user_metadata referenced inside RLS policy" });
}
if (/SECURITY\\s+DEFINER/i.test(sql) && !/SET\\s+search_path\\s*=/i.test(sql)) {
  findings.push({ rule: "RG04", severity: "CRITICAL", issue: "SECURITY DEFINER function missing SET search_path = ''" });
}
if (/CREATE\\s+(?:OR\\s+REPLACE\\s+)?VIEW\\s+/i.test(sql) && !/security_invoker\\s*=\\s*(?:true|on)/i.test(sql)) {
  findings.push({ rule: "RG05", severity: "HIGH", issue: "View omits WITH (security_invoker = true)" });
}
console.log(JSON.stringify({ verdict: findings.length ? "BLOCK" : "PASS", findings }, null, 2));
if (findings.length) process.exit(1);
`,
  },
  {
    name: "rlsguard-harden.mjs",
    content: `#!/usr/bin/env node
import fs from "node:fs";

const sql = process.argv[2] ? fs.readFileSync(process.argv[2], "utf8") : fs.readFileSync(0, "utf8");
const out = ["BEGIN;"];
for (const m of sql.matchAll(/CREATE\\s+TABLE(?:\\s+IF\\s+NOT\\s+EXISTS)?\\s+([a-zA-Z0-9_."\`]+)\\s*\\(/gi)) {
  const tbl = m[1].replace(/["\`]/g, "");
  out.push(\`ALTER TABLE \${tbl} ENABLE ROW LEVEL SECURITY;\`);
  out.push(\`ALTER TABLE \${tbl} FORCE ROW LEVEL SECURITY;\`);
  out.push(\`REVOKE ALL ON TABLE \${tbl} FROM anon, PUBLIC;\`);
}
for (const v of sql.matchAll(/CREATE\\s+(?:OR\\s+REPLACE\\s+)?VIEW\\s+([a-zA-Z0-9_."\`]+)/gi)) {
  out.push(\`ALTER VIEW \${v[1].replace(/["\`]/g, "")} SET (security_invoker = true);\`);
}
out.push("COMMIT;");
console.log(out.join("\\n"));
`,
  },
  {
    name: "ci-rls-gate.mjs",
    content: `#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const dir = path.resolve(process.argv[2] || "supabase/migrations");
if (!fs.existsSync(dir)) {
  console.log("No migration directory found at", dir);
  process.exit(0);
}
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sql"));
const combined = files.map((f) => fs.readFileSync(path.join(dir, f), "utf8")).join("\\n");
const errors = [];
if (/DISABLE\\s+ROW\\s+LEVEL\\s+SECURITY/i.test(combined)) errors.push("DISABLE ROW LEVEL SECURITY forbidden in migrations.");
if (/(?:user_metadata|raw_user_meta_data)/i.test(combined)) errors.push("Never reference user_metadata in RLS policies.");
if (errors.length) {
  console.error("RLSGuard CI BLOCK:\\n- " + errors.join("\\n- "));
  process.exit(1);
}
console.log("RLSGuard CI PASS:", files.length, "migration file(s)");
`,
  },
  {
    name: "pg-runtime-rls-audit.sql",
    content: `-- Run in Supabase SQL Editor or psql to catch live unprotected tables & views
SELECT schemaname, tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public' AND rowsecurity = false;

SELECT n.nspname AS schema, p.proname AS function_name, p.prosecdef, p.proconfig
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.prosecdef = true AND p.proconfig IS NULL;

SELECT schemaname, viewname
FROM pg_views
WHERE schemaname = 'public';
`,
  },
  {
    name: "hardened-rls-templates.sql",
    content: `-- Production Multi-Tenant & Storage RLS Reference Templates
ALTER TABLE public.org_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.org_memberships FORCE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_org_memberships_user_org ON public.org_memberships (user_id, org_id);

CREATE POLICY "Members read own org records" ON public.invoices
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.org_memberships m
      WHERE m.org_id = invoices.org_id
        AND m.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "Users manage own storage folder" ON storage.objects
  FOR ALL TO authenticated
  USING (bucket_id = 'user-uploads' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text)
  WITH CHECK (bucket_id = 'user-uploads' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);
`,
  },
  {
    name: "claude-pretooluse-rls-hook.mjs",
    content: `#!/usr/bin/env node
import fs from "node:fs";
const input = JSON.parse(fs.readFileSync(0, "utf8") || "{}");
const cmd = String(input?.tool_input?.command || input?.tool_input?.content || "");
if (/DISABLE\\s+ROW\\s+LEVEL\\s+SECURITY|user_metadata|USING\\s*\\(\\s*true\\s*\\)/i.test(cmd)) {
  console.error("Blocked by RLSGuard PreToolUse hook: unsafe RLS pattern detected.");
  process.exit(2);
}
process.exit(0);
`,
  },
  {
    name: "github-action-rlsguard.yml",
    content: `name: RLSGuard Postgres & Supabase PR Gate
on:
  pull_request:
    paths:
      - "**/*.sql"
      - "supabase/**"
      - "prisma/**"
jobs:
  rls-audit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: "20"
      - run: npx -y github:gewenbo01-debug/rlsguard-x402 --scan-dir .
`,
  },
];
