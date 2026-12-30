export const PORT = Number(process.env.PORT || 3000);
export const SERVICE_ID = "io.github.gewenbo01-debug/rlsguard-x402";
export const SERVICE_NAME = "RLSGuard x402";
export const SERVICE_VERSION = "1.0.0";
export const CANONICAL_URL = "https://rlsguard.psyverse.fun";
export const HUB_URL = "https://sovereign-ai.psyverse.fun";
export const PAYMENT_PORTAL = "https://psyverse.fun/payment";
export const PAYPAL_URL = "https://paypal.me/gewenbo888/19";
export const GITHUB_REPO_URL = "https://github.com/gewenbo01-debug/rlsguard-x402";
export const GLAMA_CONNECTOR_URL = "https://glama.ai/mcp/connectors/io.github.gewenbo01-debug/rlsguard-x402";
export const GLAMA_BADGE_URL = "https://glama.ai/mcp/connectors/io.github.gewenbo01-debug/rlsguard-x402/badges/score.svg";

export const PAY_TO_ADDRESS = "0x240C74A953Fc04Fe8cD713c68b53e94d9b449F8C";
export const BASE_USDC_ADDRESS = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
export const FACILITATOR_URL = process.env.X402_FACILITATOR_URL || "https://facilitator.payapi.network";

export const RLS_SIGNING_SECRET =
  process.env.RLS_SIGNING_SECRET || "rlsguard-x402-v1-hmac-signing-key-gewenbo";

export const PRICING = {
  auditUsd: 0.002,
  auditAtomic: "2000",
  hardenUsd: 0.003,
  hardenAtomic: "3000",
  ciGateUsd: 0.002,
  ciGateAtomic: "2000",
  fixturesUsd: 0.002,
  fixturesAtomic: "2000",
  kitUsd: 19,
};

export const EVM_PAYMENT_CHAINS = {
  base: {
    id: "base",
    chainId: 8453,
    name: "Base Mainnet",
    rpc: process.env.BASE_RPC_URL || "https://base-rpc.publicnode.com",
    tokens: { USDC: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" },
    decimals: 6,
    explorer: "https://basescan.org/tx/",
  },
  arbitrum: {
    id: "arbitrum",
    chainId: 42161,
    name: "Arbitrum One",
    rpc: process.env.ARBITRUM_RPC_URL || "https://arbitrum-one-rpc.publicnode.com",
    tokens: {
      USDC: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831",
      USDT: "0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9",
    },
    decimals: 6,
    explorer: "https://arbiscan.io/tx/",
  },
  polygon: {
    id: "polygon",
    chainId: 137,
    name: "Polygon PoS",
    rpc: process.env.POLYGON_RPC_URL || "https://polygon-bor-rpc.publicnode.com",
    tokens: {
      USDC: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359",
      USDT: "0xc2132D05D31c914a87C6611C10748AEb04B58e8F",
    },
    decimals: 6,
    explorer: "https://polygonscan.com/tx/",
  },
  ethereum: {
    id: "ethereum",
    chainId: 1,
    name: "Ethereum Mainnet",
    rpc: process.env.ETH_RPC_URL || "https://ethereum-rpc.publicnode.com",
    tokens: {
      USDC: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
      USDT: "0xdAC17F958D2ee523a2206206994597C13D831ec7",
    },
    decimals: 6,
    explorer: "https://etherscan.io/tx/",
  },
  optimism: {
    id: "optimism",
    chainId: 10,
    name: "Optimism",
    rpc: process.env.OPTIMISM_RPC_URL || "https://mainnet.optimism.io",
    tokens: {
      USDC: "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85",
      USDT: "0x94b008aA00579c1307B0EF2c499aD98a8ce58e58",
    },
    decimals: 6,
    explorer: "https://optimistic.etherscan.io/tx/",
  },
};

export const SAMPLE_SCENARIOS = [
  { mode: "audit", scenario: "vulnerable_supabase_schema", label: "Unprotected Supabase Multi-Tenant Schema + user_metadata Escalation (BLOCK)" },
  { mode: "harden", scenario: "vulnerable_supabase_schema", label: "Generate Hardened RLS Policies, search_path & Indexes" },
  { mode: "ci-gate", scenario: "unsafe_migration_pr", label: "PR Migration Disabling RLS + Permissive USING (true) Policy (BLOCK)" },
  { mode: "audit", scenario: "hardened_rls_schema", label: "Hardened Tenant Schema + (SELECT auth.uid()) + security_invoker (PASS)" },
  { mode: "risk", scenario: "tenant_leak_roi", label: "Multi-Tenant Data Breach Blast-Radius & Enterprise Scanner Savings" },
];

export const RLSGUARD_GUIDES = [
  {
    slug: "supabase-rls-multi-tenant-checklist",
    title: "Stop Cross-Tenant Leaks: 10-Rule Supabase & Postgres RLS Migration Checklist",
    description:
      "Catch tables missing ENABLE ROW LEVEL SECURITY, permissive USING (true) policies, and raw GRANT ALL to anon before shipping migrations.",
    summary:
      "Creating a public table in Postgres or Supabase without ENABLE ROW LEVEL SECURITY immediately exposes every tenant row through PostgREST or Data API endpoints. RLSGuard scans migration SQL in under 5ms and emits drop-in hardened policies.",
    competitor: "Enterprise DSPM & DB Security Platforms (Wiz / Cyera / Snyk DB $600-$2,500/mo)",
    competitorRule:
      "Choose an enterprise DSPM platform when you need live cloud-warehouse data lineage across Snowflake and RDS; choose RLSGuard whenever you want <5ms offline SQL migration linting, auto-generated policies, and CI PR blocking at $0/mo recurring SaaS fees.",
    pitfalls: [
      "Shipped CREATE TABLE public.invoices without ALTER TABLE ... ENABLE ROW LEVEL SECURITY, leaving every tenant invoice readable by any anon key.",
      "Used USING (true) as a temporary dev policy and merged it into main, exposing PII to every authenticated session.",
      "Granted ALL ON TABLE to anon or PUBLIC while relying only on frontend UI filtering.",
    ],
    rows: [
      ["Monthly Fixed Cost", "$0/mo self-hosted ($19 MIT kit or $0.002/call)", "$600-$2,500+/mo enterprise DSPM contract"],
      ["Migration Audit Latency", "<5ms deterministic AST/regex check on .sql files", "Requires live DB credentials & cloud agent"],
      ["Auto-Hardening Output", "Emits ENABLE/FORCE RLS + safe (SELECT auth.uid()) policies", "Ticket alert only without drop-in SQL diff"],
    ],
    faqs: [
      {
        q: "Does Supabase enable Row-Level Security on new SQL migration tables automatically?",
        a: "No. Tables created via raw SQL migrations in the public schema default to RLS disabled unless ALTER TABLE ... ENABLE ROW LEVEL SECURITY is explicitly executed.",
      },
      {
        q: "Why is USING (true) dangerous on an authenticated policy?",
        a: "USING (true) evaluates to true for every logged-in user across all tenants, allowing any registered user to read or mutate another organization's rows via direct REST calls.",
      },
      {
        q: "Does RLSGuard need my live Postgres connection string?",
        a: "Never. Paste your .sql migration or run npx -y github:gewenbo01-debug/rlsguard-x402 --scan-dir . offline with zero network calls or DB secrets.",
      },
    ],
    keywords: ["Supabase RLS checklist", "Postgres row level security audit", "USING true leak", "multi-tenant SQL firewall"],
  },
  {
    slug: "security-definer-search-path-trap",
    title: "Fix SECURITY DEFINER Search-Path Hijacking in Postgres & Supabase RPCs",
    description:
      "Detect SECURITY DEFINER functions missing SET search_path = '' that allow unprivileged callers to escalate privileges.",
    summary:
      "A PostgreSQL function marked SECURITY DEFINER runs with the privileges of its creator (often postgres/supabase_admin), bypassing RLS. Without SET search_path = '', attackers can shadow unqualified operators or tables.",
    competitor: "Manual DBA Code Review & Cloud Security Suites ($500-$1,800/mo)",
    competitorRule:
      "Choose manual DBA review for complex custom C extensions; choose RLSGuard to automatically block every PR that adds SECURITY DEFINER without an explicit locked search_path.",
    pitfalls: [
      "Declaring CREATE FUNCTION ... SECURITY DEFINER without SET search_path = '' or pg_catalog, pg_temp.",
      "Exposing SECURITY DEFINER RPCs to anon via default EXECUTE grants in public.",
      "Performing unqualified table lookups inside privileged trigger functions.",
    ],
    rows: [
      ["Privilege Escalation Catch", "Flags SECURITY DEFINER missing SET search_path in <5ms", "Often missed until pentest"],
      ["Remediation Snippet", "Generates SET search_path = '' + REVOKE EXECUTE FROM anon", "Manual SQL rewriting"],
      ["Pricing", "$0 free CLI & $0.002 x402 / $19 MIT Kit", "$500-$1,800/mo audit tooling"],
    ],
    faqs: [
      {
        q: "Why must SECURITY DEFINER functions set search_path = ''?",
        a: "Locking search_path prevents callers from creating temporary objects or schema-shadowed operators that execute under the definer's elevated role.",
      },
      {
        q: "Should SECURITY DEFINER functions be callable by anon?",
        a: "Almost never. Revoke EXECUTE from PUBLIC and anon, then grant explicitly to authenticated or service_role after validating auth.uid().",
      },
    ],
    keywords: ["SECURITY DEFINER search_path", "Postgres privilege escalation", "Supabase RPC security"],
  },
  {
    slug: "jwt-user-metadata-privilege-escalation",
    title: "Stop Auth Bypass: Never Trust user_metadata Inside Postgres RLS Policies",
    description:
      "Catch auth.jwt()->'user_metadata' and raw_user_meta_data checks inside RLS policies that any user can overwrite via updateUser().",
    summary:
      "In Supabase Auth, users can freely modify their own user_metadata via client-side auth.updateUser(). Any RLS policy checking user_metadata->>'role' = 'admin' or org_id lets any user self-promote to admin.",
    competitor: "External Auth Pentesting & Static Scanners ($400-$1,500/mo)",
    competitorRule:
      "Choose an external pentest before SOC2 Type II sign-off; choose RLSGuard to block user_metadata privilege escalation on every pull request in CI.",
    pitfalls: [
      "Writing auth.jwt() -> 'user_metadata' ->> 'role' = 'admin' inside CREATE POLICY.",
      "Storing tenant org_id in raw_user_meta_data instead of server-managed app_metadata or a memberships join table.",
      "Allowing users to update their own profile.role column without WITH CHECK column restriction.",
    ],
    rows: [
      ["Claim Spoofing Detection", "Detects user_metadata & raw_user_meta_data in policies", "Generic SQL linters ignore JWT semantics"],
      ["Safe Replacement", "Rewrites to app_metadata or tenant_memberships EXISTS check", "Manual debugging after incident"],
      ["CI Integration", "Drop-in GitHub Action exits 1 on RG03", "$400-$1,500/mo commercial SAST"],
    ],
    faqs: [
      {
        q: "What is the difference between user_metadata and app_metadata in RLS?",
        a: "user_metadata is writable by the end user from the browser SDK; app_metadata can only be modified server-side with the service_role key.",
      },
      {
        q: "What is the safest multi-tenant pattern?",
        a: "Store tenant memberships in a dedicated memberships table and verify membership with EXISTS (SELECT 1 FROM memberships m WHERE m.org_id = table.org_id AND m.user_id = (SELECT auth.uid())).",
      },
    ],
    keywords: ["Supabase user_metadata RLS exploit", "app_metadata vs user_metadata", "JWT claim RLS bypass"],
  },
  {
    slug: "postgres-view-security-invoker",
    title: "Fix Postgres Views Bypassing RLS with security_invoker = true",
    description:
      "Audit CREATE VIEW statements missing WITH (security_invoker = true) so views enforce caller RLS policies instead of running as postgres.",
    summary:
      "By default in PostgreSQL, views evaluate permissions and RLS as the view owner (security_definer semantics), silently leaking rows from underlying RLS-protected tables to anon or authenticated users.",
    competitor: "Database Linter SaaS ($300-$1,200/mo)",
    competitorRule:
      "Choose full cloud DB observability when monitoring runtime query plans; choose RLSGuard to verify every SQL view declaration has security_invoker = true before merge.",
    pitfalls: [
      "Exposing summary or analytics views in public schema without WITH (security_invoker = true).",
      "Assuming underlying table RLS automatically protects a JOIN view.",
      "Leaving materialized views readable by anon via PostgREST.",
    ],
    rows: [
      ["View RLS Bypass Check", "Flags CREATE VIEW missing security_invoker = true (RG05)", "Often overlooked in code review"],
      ["Auto-Fix Output", "Emits ALTER VIEW ... SET (security_invoker = true)", "Manual schema inspection"],
      ["Cost", "$0 CLI / $0.002 x402 / $19 MIT Kit", "$300-$1,200/mo DB monitoring"],
    ],
    faqs: [
      {
        q: "Does a PostgreSQL view inherit RLS from underlying tables automatically?",
        a: "No, unless WITH (security_invoker = true) is set (PostgreSQL 15+); otherwise it checks permissions as the view creator, bypassing caller RLS.",
      },
    ],
    keywords: ["security_invoker true Postgres", "view bypass RLS", "Supabase view leak"],
  },
  {
    slug: "rls-initplan-performance-indexing",
    title: "Fix 10x Slow RLS Queries: Wrap auth.uid() in SELECT & Index Tenant Keys",
    description:
      "Detect uncached auth.uid() calls and unindexed tenant_id/user_id columns in RLS policies that cause full table scans.",
    summary:
      "Calling auth.uid() directly inside a policy forces Postgres to evaluate the function per row instead of once per query via initPlan. Wrapping it as (SELECT auth.uid()) and indexing tenant columns cuts query latency 10x-100x.",
    competitor: "APM & Query Profiling Suites ($350-$1,500/mo)",
    competitorRule:
      "Choose APM for live production flamegraphs; choose RLSGuard to catch uncached auth.uid() and missing tenant indexes statically before deploying.",
    pitfalls: [
      "Writing USING (auth.uid() = user_id) instead of USING ((SELECT auth.uid()) = user_id).",
      "Adding RLS policies on user_id or org_id with zero B-tree indexes.",
      "Running correlated EXISTS subqueries over unindexed membership tables.",
    ],
    rows: [
      ["initPlan Optimization", "Detects bare auth.uid()/auth.jwt() & rewrites to (SELECT ...)", "Discovered only after CPU spikes"],
      ["Index Gap Detection", "Flags missing CREATE INDEX on tenant/user columns (RG10)", "Requires production slow-query logs"],
      ["Cost", "$0 CLI / $0.002 x402 / $19 MIT Kit", "$350-$1,500/mo APM seats"],
    ],
    faqs: [
      {
        q: "Why is (SELECT auth.uid()) faster than auth.uid() in Postgres RLS?",
        a: "Wrapping auth.uid() in a scalar subselect enables the PostgreSQL planner to cache the result in an initPlan once per statement instead of invoking it on every scanned row.",
      },
    ],
    keywords: ["auth.uid() initPlan performance", "Supabase RLS slow query", "index tenant_id RLS"],
  },
];
