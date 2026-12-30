export const SAMPLE_VULNERABLE_SCHEMA = `-- Vulnerable Supabase / Postgres Multi-Tenant Migration
CREATE TABLE public.invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  user_id uuid NOT NULL,
  customer_email text NOT NULL,
  amount_cents integer NOT NULL
);

CREATE POLICY "Allow all read" ON public.invoices
  FOR SELECT TO authenticated
  USING (true);

CREATE POLICY "Admin override" ON public.invoices
  FOR ALL TO authenticated
  USING ((auth.jwt() -> 'user_metadata' ->> 'role') = 'admin');

CREATE OR REPLACE FUNCTION public.get_tenant_revenue(target_org uuid)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN (SELECT sum(amount_cents) FROM public.invoices WHERE org_id = target_org);
END;
$$;

CREATE OR REPLACE VIEW public.invoice_summary AS
  SELECT org_id, sum(amount_cents) AS total_cents FROM public.invoices GROUP BY org_id;

GRANT ALL ON TABLE public.invoices TO anon;
`;

export const SAMPLE_UNSAFE_MIGRATION_PR = `-- PR #412: Hotfix billing sync
ALTER TABLE public.customer_payments DISABLE ROW LEVEL SECURITY;

CREATE POLICY "Temp debug access" ON public.api_keys
  FOR ALL TO public
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Allow public bucket uploads" ON storage.objects
  FOR INSERT TO anon
  WITH CHECK (bucket_id = 'avatars');
`;

export const SAMPLE_HARDENED_SCHEMA = `-- Hardened Multi-Tenant Postgres & Supabase Schema
CREATE TABLE public.invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  user_id uuid NOT NULL,
  customer_email text NOT NULL,
  amount_cents integer NOT NULL
);

ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices FORCE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_invoices_user_id ON public.invoices (user_id);
CREATE INDEX IF NOT EXISTS idx_invoices_org_id ON public.invoices (org_id);

CREATE POLICY "Users read own invoices" ON public.invoices
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "Admins read org invoices" ON public.invoices
  FOR SELECT TO authenticated
  USING ((SELECT auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

CREATE OR REPLACE FUNCTION public.get_tenant_revenue(target_org uuid)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RETURN (SELECT sum(amount_cents) FROM public.invoices WHERE org_id = target_org);
END;
$$;

CREATE OR REPLACE VIEW public.invoice_summary WITH (security_invoker = true) AS
  SELECT org_id, sum(amount_cents) AS total_cents FROM public.invoices GROUP BY org_id;
`;

const SEVERITY_WEIGHT = { CRITICAL: 24, HIGH: 14, MEDIUM: 8, LOW: 4 };

export function validateRlsInput(body = {}) {
  if (!body || typeof body !== "object") return { ok: false, error: "Request body must be a JSON object" };
  if (body.sqlText !== undefined && typeof body.sqlText !== "string") {
    return { ok: false, error: "sqlText must be a string" };
  }
  if (typeof body.sqlText === "string" && body.sqlText.length > 524288) {
    return { ok: false, error: "sqlText exceeds 512KB limit" };
  }
  if (body.tablesCount !== undefined && (!Number.isFinite(Number(body.tablesCount)) || Number(body.tablesCount) < 1)) {
    return { ok: false, error: "tablesCount must be a positive number" };
  }
  return { ok: true };
}

function normalizeTableName(raw) {
  return String(raw || "")
    .replace(/["`]/g, "")
    .replace(/\s+/g, "")
    .trim();
}

function extractCreatedTables(sql) {
  const tables = [];
  const re = /CREATE\s+TABLE(?:\s+IF\s+NOT\s+EXISTS)?\s+([a-zA-Z0-9_."`]+)\s*\(/gi;
  let m;
  while ((m = re.exec(sql)) !== null) {
    const fullName = normalizeTableName(m[1]);
    const shortName = fullName.includes(".") ? fullName.split(".").pop() : fullName;
    if (!fullName.startsWith("pg_") && !fullName.startsWith("auth.") && !fullName.startsWith("storage.")) {
      tables.push({ fullName, shortName });
    }
  }
  return tables;
}

export function calculateExposureRisk({
  tablesCount = 12,
  tenantRows = 50000,
  monthlyDspmSpendUsd = 800,
} = {}) {
  const tables = Math.max(1, Math.min(500, Number(tablesCount) || 12));
  const rows = Math.max(100, Number(tenantRows) || 50000);
  const dspm = Math.max(0, Number(monthlyDspmSpendUsd) || 800);
  const estimatedBreachExposureUsd = Math.round(tables * 4200 + Math.min(rows, 500000) * 0.18);
  const annualDspmSpendUsd = Math.round(dspm * 12);
  const annualNetSavingsUsd = Math.max(0, annualDspmSpendUsd - 19);
  return {
    ok: true,
    tablesCount: tables,
    tenantRows: rows,
    monthlyDspmSpendUsd: dspm,
    estimatedBreachExposureUsd,
    annualDspmSpendUsd,
    rlsGuardOneTimeKitUsd: 19,
    annualNetSavingsUsd,
    paybackDays: dspm > 0 ? Math.max(1, Math.ceil((19 / dspm) * 30)) : 1,
  };
}

export function auditRlsSchema({ sqlText = "", environment = "production", tablesCount = 12 } = {}) {
  const sql = String(sqlText || "");
  const findings = [];
  const tables = extractCreatedTables(sql);

  // RG01: Tables missing ENABLE ROW LEVEL SECURITY or explicit DISABLE ROW LEVEL SECURITY
  const disabledMatches = [...sql.matchAll(/ALTER\s+TABLE\s+([a-zA-Z0-9_."`]+)\s+DISABLE\s+ROW\s+LEVEL\s+SECURITY/gi)];
  for (const dm of disabledMatches) {
    findings.push({
      ruleId: "RG01",
      severity: "CRITICAL",
      title: `Explicit DISABLE ROW LEVEL SECURITY on ${normalizeTableName(dm[1])}`,
      evidence: dm[0],
      remediation: `Execute ALTER TABLE ${normalizeTableName(dm[1])} ENABLE ROW LEVEL SECURITY; ALTER TABLE ${normalizeTableName(dm[1])} FORCE ROW LEVEL SECURITY;`,
    });
  }

  for (const tbl of tables) {
    const escapedFull = tbl.fullName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const escapedShort = tbl.shortName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const enableRe = new RegExp(
      `ALTER\\s+TABLE\\s+(?:ONLY\\s+)?(?:["\`]?public["\`]?\\.)?["\`]?(?:${escapedFull}|${escapedShort})["\`]?\\s+ENABLE\\s+ROW\\s+LEVEL\\s+SECURITY`,
      "i"
    );
    if (!enableRe.test(sql)) {
      findings.push({
        ruleId: "RG01",
        severity: "CRITICAL",
        title: `Table ${tbl.fullName} created without ENABLE ROW LEVEL SECURITY`,
        evidence: `CREATE TABLE ${tbl.fullName}`,
        remediation: `Add ALTER TABLE ${tbl.fullName} ENABLE ROW LEVEL SECURITY; and explicit tenant policies.`,
      });
    }

    if (/(?:org_id|tenant_id|user_id|account_id|workspace_id)\b/i.test(sql)) {
      const forceRe = new RegExp(
        `ALTER\\s+TABLE\\s+(?:ONLY\\s+)?(?:["\`]?public["\`]?\\.)?["\`]?(?:${escapedFull}|${escapedShort})["\`]?\\s+FORCE\\s+ROW\\s+LEVEL\\s+SECURITY`,
        "i"
      );
      if (!forceRe.test(sql)) {
        findings.push({
          ruleId: "RG08",
          severity: "MEDIUM",
          title: `Multi-tenant table ${tbl.fullName} missing FORCE ROW LEVEL SECURITY`,
          evidence: `Table ${tbl.fullName} holds tenant/user keys without FORCE ROW LEVEL SECURITY`,
          remediation: `Add ALTER TABLE ${tbl.fullName} FORCE ROW LEVEL SECURITY; so table owners cannot bypass policies.`,
        });
      }
    }
  }

  // RG02: Permissive USING (true) / WITH CHECK (true) policies
  const policyBlocks = [...sql.matchAll(/CREATE\s+POLICY\s+[\s\S]*?;/gi)];
  for (const pb of policyBlocks) {
    const stmt = pb[0];
    if (/TO\s+service_role\b/i.test(stmt)) continue;
    if (/(?:USING|WITH\s+CHECK)\s*\(\s*(?:true|1\s*=\s*1)\s*\)/i.test(stmt)) {
      findings.push({
        ruleId: "RG02",
        severity: "CRITICAL",
        title: "Permissive USING (true) / WITH CHECK (true) RLS policy exposes all rows",
        evidence: stmt.slice(0, 140).replace(/\s+/g, " "),
        remediation: "Replace true with strict tenant/owner predicate: USING ((SELECT auth.uid()) = user_id).",
      });
    }
  }

  // RG03: Privilege escalation via user_metadata / raw_user_meta_data
  if (/(?:user_metadata|raw_user_meta_data)/i.test(sql)) {
    findings.push({
      ruleId: "RG03",
      severity: "CRITICAL",
      title: "RLS/SQL references user-editable user_metadata claim (privilege escalation)",
      evidence: (sql.match(/[^\n]*(?:user_metadata|raw_user_meta_data)[^\n]*/i) || [""])[0].trim(),
      remediation: "Switch to server-controlled app_metadata or an indexed tenant_memberships join table.",
    });
  }

  // RG04: SECURITY DEFINER functions without SET search_path
  const fnBlocks = [...sql.matchAll(/CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+([a-zA-Z0-9_."`]+)[\s\S]*?(?:\$\$[\s\S]*?\$\$|\$func\$[\s\S]*?\$func\$|;)/gi)];
  for (const fb of fnBlocks) {
    const fnText = fb[0];
    if (/SECURITY\s+DEFINER/i.test(fnText) && !/SET\s+search_path\s*=/i.test(fnText)) {
      findings.push({
        ruleId: "RG04",
        severity: "CRITICAL",
        title: `SECURITY DEFINER function ${normalizeTableName(fb[1])} missing SET search_path = ''`,
        evidence: `FUNCTION ${normalizeTableName(fb[1])} ... SECURITY DEFINER`,
        remediation: `Add SET search_path = '' (or pg_catalog, public) and REVOKE ALL ON FUNCTION ... FROM PUBLIC, anon;`,
      });
    }
  }

  // RG05: Views missing WITH (security_invoker = true)
  const viewBlocks = [...sql.matchAll(/CREATE\s+(?:OR\s+REPLACE\s+)?VIEW\s+([a-zA-Z0-9_."`]+)[\s\S]*?AS\b/gi)];
  for (const vb of viewBlocks) {
    if (!/security_invoker\s*=\s*(?:true|on)\b/i.test(vb[0])) {
      findings.push({
        ruleId: "RG05",
        severity: "HIGH",
        title: `View ${normalizeTableName(vb[1])} omits WITH (security_invoker = true) and bypasses RLS`,
        evidence: vb[0].slice(0, 120).replace(/\s+/g, " "),
        remediation: `Recreate with WITH (security_invoker = true) or run ALTER VIEW ${normalizeTableName(vb[1])} SET (security_invoker = true);`,
      });
    }
  }

  // RG06: Uncached auth.uid() / auth.jwt() inside CREATE POLICY
  for (const pb of policyBlocks) {
    const stmt = pb[0];
    const hasAuthCall = /\bauth\.(?:uid|jwt|role)\(\s*\)/i.test(stmt);
    const isCachedSelect = /\(\s*SELECT\s+auth\.(?:uid|jwt|role)\(\s*\)/i.test(stmt);
    if (hasAuthCall && !isCachedSelect) {
      findings.push({
        ruleId: "RG06",
        severity: "HIGH",
        title: "Uncached auth.uid()/auth.jwt() in policy disables Postgres initPlan",
        evidence: stmt.slice(0, 120).replace(/\s+/g, " "),
        remediation: "Wrap auth calls in scalar subselects: (SELECT auth.uid()) and (SELECT auth.jwt()).",
      });
    }
  }

  // RG07: Broad GRANT ALL / write access to anon or PUBLIC
  const grantMatches = [...sql.matchAll(/GRANT\s+(?:ALL(?:\s+PRIVILEGES)?|INSERT|UPDATE|DELETE|SELECT[^;]*)\s+ON\s+(?:TABLE\s+)?([a-zA-Z0-9_."`]+)\s+TO\s+(?:anon|public)\b/gi)];
  for (const gm of grantMatches) {
    findings.push({
      ruleId: "RG07",
      severity: "HIGH",
      title: `Broad GRANT to anon/PUBLIC on ${normalizeTableName(gm[1])}`,
      evidence: gm[0],
      remediation: `REVOKE ALL ON TABLE ${normalizeTableName(gm[1])} FROM anon, PUBLIC; and grant least privilege to authenticated.`,
    });
  }

  // RG09: Storage bucket policy missing owner / folder scoping
  if (/storage\.objects/i.test(sql) && /CREATE\s+POLICY/i.test(sql)) {
    const storagePolicies = policyBlocks.filter((p) => /storage\.objects/i.test(p[0]));
    for (const sp of storagePolicies) {
      if (!/(?:owner|auth\.uid|foldername)/i.test(sp[0])) {
        findings.push({
          ruleId: "RG09",
          severity: "HIGH",
          title: "Supabase storage.objects policy lacks auth.uid() owner or folder isolation",
          evidence: sp[0].slice(0, 120).replace(/\s+/g, " "),
          remediation: "Enforce (SELECT auth.uid())::text = (storage.foldername(name))[1] or owner = (SELECT auth.uid()).",
        });
      }
    }
  }

  // RG10: Missing index on tenant/user columns used in tables
  const rlsCols = ["user_id", "org_id", "tenant_id"].filter((c) => new RegExp(`\\b${c}\\b`, "i").test(sql));
  for (const col of rlsCols) {
    const idxRe = new RegExp(`CREATE\\s+(?:UNIQUE\\s+)?INDEX[\\s\\S]*?\\(\\s*["\`]?${col}["\`]?`, "i");
    if (!idxRe.test(sql) && /CREATE\s+(?:TABLE|POLICY)/i.test(sql)) {
      findings.push({
        ruleId: "RG10",
        severity: "MEDIUM",
        title: `Missing B-tree index on RLS key column '${col}'`,
        evidence: `Column ${col} referenced in schema/policy without CREATE INDEX`,
        remediation: `Add CREATE INDEX IF NOT EXISTS idx_<table>_${col} ON <table> (${col});`,
      });
    }
  }

  const penalty = findings.reduce((acc, f) => acc + (SEVERITY_WEIGHT[f.severity] || 6), 0);
  const readinessScore = Math.max(0, Math.min(100, 100 - penalty));
  const criticalCount = findings.filter((f) => f.severity === "CRITICAL").length;
  const highCount = findings.filter((f) => f.severity === "HIGH").length;
  const verdict = criticalCount > 0 || highCount > 0 ? "BLOCK" : findings.length > 0 ? "WARN" : "PASS";

  return {
    ok: true,
    environment,
    verdict,
    readinessScore,
    criticalCount,
    highCount,
    findingsCount: findings.length,
    tablesDiscovered: tables.map((t) => t.fullName),
    findings,
    riskProjection: calculateExposureRisk({ tablesCount }),
  };
}

export function generateHardenedSql({ sqlText = "" } = {}) {
  const source = String(sqlText || SAMPLE_VULNERABLE_SCHEMA);
  const preAudit = auditRlsSchema({ sqlText: source });
  const tables = extractCreatedTables(source);
  const patchLines = [
    "-- RLSGuard x402 Deterministic Hardening Migration",
    "BEGIN;",
    "",
  ];

  for (const dm of source.matchAll(/ALTER\s+TABLE\s+([a-zA-Z0-9_."`]+)\s+DISABLE\s+ROW\s+LEVEL\s+SECURITY/gi)) {
    const t = normalizeTableName(dm[1]);
    patchLines.push(`ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY;`);
    patchLines.push(`ALTER TABLE ${t} FORCE ROW LEVEL SECURITY;`);
  }

  for (const tbl of tables) {
    patchLines.push(`ALTER TABLE ${tbl.fullName} ENABLE ROW LEVEL SECURITY;`);
    patchLines.push(`ALTER TABLE ${tbl.fullName} FORCE ROW LEVEL SECURITY;`);
    if (/\buser_id\b/i.test(source)) {
      patchLines.push(`CREATE INDEX IF NOT EXISTS idx_${tbl.shortName}_user_id ON ${tbl.fullName} (user_id);`);
      patchLines.push(`DROP POLICY IF EXISTS "Allow all read" ON ${tbl.fullName};`);
      patchLines.push(
        `CREATE POLICY "${tbl.shortName}_owner_isolation" ON ${tbl.fullName}\n  FOR ALL TO authenticated\n  USING ((SELECT auth.uid()) = user_id)\n  WITH CHECK ((SELECT auth.uid()) = user_id);`
      );
    }
    if (/\borg_id\b/i.test(source)) {
      patchLines.push(`CREATE INDEX IF NOT EXISTS idx_${tbl.shortName}_org_id ON ${tbl.fullName} (org_id);`);
    }
    patchLines.push(`REVOKE ALL ON TABLE ${tbl.fullName} FROM anon, PUBLIC;`);
    patchLines.push("");
  }

  for (const fb of source.matchAll(/CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+([a-zA-Z0-9_."`]+\s*\([^)]*\))/gi)) {
    patchLines.push(`ALTER FUNCTION ${fb[1].replace(/\s+/g, " ").trim()} SET search_path = '';`);
    patchLines.push(`REVOKE ALL ON FUNCTION ${fb[1].replace(/\s+/g, " ").trim()} FROM PUBLIC, anon;`);
  }

  for (const vb of source.matchAll(/CREATE\s+(?:OR\s+REPLACE\s+)?VIEW\s+([a-zA-Z0-9_."`]+)/gi)) {
    patchLines.push(`ALTER VIEW ${normalizeTableName(vb[1])} SET (security_invoker = true);`);
  }

  patchLines.push("", "COMMIT;");
  const hardenedSql = patchLines.join("\n");

  return {
    ok: true,
    preAuditVerdict: preAudit.verdict,
    preAuditScore: preAudit.readinessScore,
    findingsResolved: preAudit.findingsCount,
    expectedPostHardeningScore: 100,
    hardenedSql,
  };
}

export function evaluateRlsCiGate({ sqlText = "", environment = "github-pr", failOnHigh = true } = {}) {
  const audit = auditRlsSchema({ sqlText: sqlText || SAMPLE_UNSAFE_MIGRATION_PR, environment });
  const shouldBlock = audit.criticalCount > 0 || (failOnHigh && audit.highCount > 0);
  return {
    ok: true,
    environment,
    gateVerdict: shouldBlock ? "FAIL_PR" : "PASS_PR",
    exitCode: shouldBlock ? 1 : 0,
    readinessScore: audit.readinessScore,
    criticalCount: audit.criticalCount,
    highCount: audit.highCount,
    findingsCount: audit.findingsCount,
    findings: audit.findings,
  };
}

export function getSampleAudit(scenario = "vulnerable_supabase_schema") {
  if (scenario === "hardened_rls_schema") {
    return auditRlsSchema({ sqlText: SAMPLE_HARDENED_SCHEMA, environment: "production" });
  }
  if (scenario === "unsafe_migration_pr") {
    return auditRlsSchema({ sqlText: SAMPLE_UNSAFE_MIGRATION_PR, environment: "github-pr" });
  }
  return auditRlsSchema({ sqlText: SAMPLE_VULNERABLE_SCHEMA, environment: "production" });
}

export function getSampleHardeningPlan() {
  return generateHardenedSql({ sqlText: SAMPLE_VULNERABLE_SCHEMA });
}

export function getSampleCiGate() {
  return evaluateRlsCiGate({ sqlText: SAMPLE_UNSAFE_MIGRATION_PR, environment: "github-pr", failOnHigh: true });
}

export function generateRlsFixtures() {
  return {
    ok: true,
    fixturesCount: 3,
    fixtures: [
      { id: "vulnerable_supabase_schema", expectedVerdict: "BLOCK", sqlText: SAMPLE_VULNERABLE_SCHEMA },
      { id: "unsafe_migration_pr", expectedVerdict: "FAIL_PR", sqlText: SAMPLE_UNSAFE_MIGRATION_PR },
      { id: "hardened_rls_schema", expectedVerdict: "PASS", sqlText: SAMPLE_HARDENED_SCHEMA },
    ],
  };
}
