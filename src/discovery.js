import {
  BASE_USDC_ADDRESS,
  CANONICAL_URL,
  GITHUB_REPO_URL,
  HUB_URL,
  PAYMENT_PORTAL,
  PAY_TO_ADDRESS,
  PRICING,
  RLSGUARD_GUIDES,
  SERVICE_ID,
  SERVICE_NAME,
  SERVICE_VERSION,
} from "./config.js";
import {
  calculateExposureRisk,
  generateRlsFixtures,
  getSampleAudit,
  getSampleCiGate,
  getSampleHardeningPlan,
} from "./rlsEngine.js";

function buildAccept(amountAtomic, description, resourceUrl) {
  return [
    {
      scheme: "exact",
      network: "eip155:8453",
      amount: String(amountAtomic),
      asset: BASE_USDC_ADDRESS,
      payTo: PAY_TO_ADDRESS,
      maxTimeoutSeconds: 120,
      extra: {
        name: "USD Coin",
        version: "2",
        resource: resourceUrl,
        description,
      },
    },
  ];
}

export function buildX402Catalog(baseUrl = CANONICAL_URL) {
  const endpoints = [
    {
      method: "POST",
      url: `${baseUrl}/api/rls/audit`,
      pricing: "$0.002 USDC (Base)",
      description:
        "10-rule Postgres & Supabase RLS, SECURITY DEFINER, user_metadata & view security_invoker audit ($0.002 Base USDC)",
      accepts: buildAccept(
        PRICING.auditAtomic,
        "10-Rule Postgres & Supabase RLS Migration Audit ($0.002 Base USDC)",
        `${baseUrl}/api/rls/audit`
      ),
    },
    {
      method: "POST",
      url: `${baseUrl}/api/rls/harden`,
      pricing: "$0.003 USDC (Base)",
      description:
        "Generate deterministic ENABLE/FORCE RLS, (SELECT auth.uid()) policies, SET search_path = '' & tenant indexes ($0.003 Base USDC)",
      accepts: buildAccept(
        PRICING.hardenAtomic,
        "Deterministic Postgres & Supabase RLS Hardening SQL Generator ($0.003 Base USDC)",
        `${baseUrl}/api/rls/harden`
      ),
    },
    {
      method: "POST",
      url: `${baseUrl}/api/rls/ci-gate`,
      pricing: "$0.002 USDC (Base)",
      description:
        "Evaluate SQL migrations with pass/fail PR exit codes before shipping schema leaks ($0.002 Base USDC)",
      accepts: buildAccept(
        PRICING.ciGateAtomic,
        "Postgres & Supabase Migration RLS CI Gate ($0.002 Base USDC)",
        `${baseUrl}/api/rls/ci-gate`
      ),
    },
    {
      method: "GET",
      url: `${baseUrl}/api/rls/fixtures`,
      pricing: "$0.002 USDC (Base)",
      description:
        "Calibrated vulnerable & hardened Supabase RLS, SECURITY DEFINER & migration fixtures ($0.002 Base USDC)",
      accepts: buildAccept(
        PRICING.fixturesAtomic,
        "Calibrated RLS & Multi-Tenant Vulnerability Fixtures ($0.002 Base USDC)",
        `${baseUrl}/api/rls/fixtures`
      ),
    },
  ];

  return {
    version: "x402/2",
    x402Version: 2,
    service: `${SERVICE_NAME} — Postgres & Supabase RLS Policy Firewall & CI Gate`,
    payTo: PAY_TO_ADDRESS,
    network: "eip155:8453",
    sampleUrl: `${baseUrl}/api/sample/audit`,
    resources: endpoints.map((e) => e.url),
    accepts: endpoints[0].accepts,
    endpoints,
    discovery: {
      mcp: `${baseUrl}/mcp`,
      mcpManifest: `${baseUrl}/.well-known/mcp.json`,
      openapi: `${baseUrl}/openapi.json`,
      llms: `${baseUrl}/llms.txt`,
    },
    hub: HUB_URL,
  };
}

export function buildMcpManifest(baseUrl = CANONICAL_URL) {
  return {
    name: SERVICE_ID,
    displayName: SERVICE_NAME,
    version: SERVICE_VERSION,
    description:
      "Zero-DB 10-rule Postgres & Supabase Row-Level Security (RLS), SECURITY DEFINER RPC & multi-tenant SQL policy firewall, auto-hardener & CI gate via x402 ($0.002), MCP & CLI.",
    url: baseUrl,
    remotes: [{ type: "streamable-http", url: `${baseUrl}/mcp` }],
    x402: {
      network: "eip155:8453",
      asset: BASE_USDC_ADDRESS,
      payTo: PAY_TO_ADDRESS,
      endpoints: [
        { path: "/api/rls/audit", method: "POST", priceUsd: "0.002", amountAtomic: PRICING.auditAtomic },
        { path: "/api/rls/harden", method: "POST", priceUsd: "0.003", amountAtomic: PRICING.hardenAtomic },
        { path: "/api/rls/ci-gate", method: "POST", priceUsd: "0.002", amountAtomic: PRICING.ciGateAtomic },
        { path: "/api/rls/fixtures", method: "GET", priceUsd: "0.002", amountAtomic: PRICING.fixturesAtomic },
      ],
    },
    repository: GITHUB_REPO_URL,
  };
}

export function buildOpenApiSpec(baseUrl = CANONICAL_URL) {
  const sampleAudit = getSampleAudit("vulnerable_supabase_schema");
  const sampleHarden = getSampleHardeningPlan();
  const sampleCi = getSampleCiGate();
  const sampleFixtures = generateRlsFixtures();

  return {
    openapi: "3.1.0",
    info: {
      title: SERVICE_NAME,
      version: SERVICE_VERSION,
      description:
        "Postgres & Supabase Row-Level Security (RLS), SECURITY DEFINER RPC & Multi-Tenant SQL Firewall, Auto-Hardener & CI Gate via x402 ($0.002) & MCP.",
      contact: { name: "Psyverse", url: PAYMENT_PORTAL },
      "x-guidance": `1. Test FREE /api/health, /api/sample/audit, /api/sample/harden, /api/sample/ci-gate, /api/sample/risk, or /mcp first. 2. Paid x402 routes require EIP-3009 Base USDC to ${PAY_TO_ADDRESS} via PAYMENT-SIGNATURE ($0.002-$0.003). 3. Self-host the $19 RLSGuard Kit via POST /api/verify-tx.`,
    },
    servers: [{ url: baseUrl }],
    paths: {
      "/api/health": {
        get: {
          operationId: "getHealth",
          summary: "Service health and endpoint pricing",
          security: [],
          responses: { "200": { description: "Healthy service status JSON" } },
        },
      },
      "/api/sample/audit": {
        get: {
          operationId: "getSampleRlsAudit",
          summary: "Free calibrated 10-rule Supabase & Postgres RLS audit sample",
          security: [],
          responses: {
            "200": { description: "Sample RLS audit JSON", content: { "application/json": { example: sampleAudit } } },
          },
        },
      },
      "/api/sample/harden": {
        get: {
          operationId: "getSampleHardeningPlan",
          summary: "Free calibrated deterministic RLS & search_path hardening SQL",
          security: [],
          responses: {
            "200": { description: "Sample hardening SQL JSON", content: { "application/json": { example: sampleHarden } } },
          },
        },
      },
      "/api/sample/ci-gate": {
        get: {
          operationId: "getSampleCiGate",
          summary: "Free calibrated migration PR RLS CI gate sample",
          security: [],
          responses: {
            "200": { description: "Sample CI gate JSON", content: { "application/json": { example: sampleCi } } },
          },
        },
      },
      "/api/sample/risk": {
        get: {
          operationId: "getSampleRlsRisk",
          summary: "Free multi-tenant breach blast-radius & DSPM savings benchmark",
          security: [],
          responses: {
            "200": { description: "Sample risk JSON", content: { "application/json": { example: calculateExposureRisk() } } },
          },
        },
      },
      "/api/rls/audit": {
        post: {
          operationId: "auditRlsSchema",
          summary: "Paid x402 ($0.002 Base USDC): 10-rule Postgres & Supabase RLS audit",
          "x-payment-info": {
            protocols: ["x402"],
            pricingMode: "fixed",
            price: { amount: PRICING.auditAtomic, currency: "USDC", network: "eip155:8453" },
          },
          requestBody: {
            required: false,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    sqlText: { type: "string" },
                    environment: { type: "string" },
                    tablesCount: { type: "number" },
                  },
                },
              },
            },
          },
          responses: {
            "200": { description: "Paid RLS audit report" },
            "402": { description: "Payment Required (x402 Base USDC)" },
          },
        },
      },
      "/api/rls/harden": {
        post: {
          operationId: "generateHardenedSql",
          summary: "Paid x402 ($0.003 Base USDC): deterministic RLS, search_path & index patch generator",
          "x-payment-info": {
            protocols: ["x402"],
            pricingMode: "fixed",
            price: { amount: PRICING.hardenAtomic, currency: "USDC", network: "eip155:8453" },
          },
          requestBody: {
            required: false,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    sqlText: { type: "string" },
                  },
                },
              },
            },
          },
          responses: {
            "200": { description: "Generated hardened SQL migration" },
            "402": { description: "Payment Required (x402 Base USDC)" },
          },
        },
      },
      "/api/rls/ci-gate": {
        post: {
          operationId: "evaluateRlsCiGate",
          summary: "Paid x402 ($0.002 Base USDC): SQL migration PR RLS CI gate",
          "x-payment-info": {
            protocols: ["x402"],
            pricingMode: "fixed",
            price: { amount: PRICING.ciGateAtomic, currency: "USDC", network: "eip155:8453" },
          },
          requestBody: {
            required: false,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    sqlText: { type: "string" },
                    environment: { type: "string" },
                    failOnHigh: { type: "boolean" },
                  },
                },
              },
            },
          },
          responses: {
            "200": { description: "CI gate verdict JSON" },
            "402": { description: "Payment Required (x402 Base USDC)" },
          },
        },
      },
      "/api/rls/fixtures": {
        get: {
          operationId: "getRlsFixtures",
          summary: "Paid x402 ($0.002 Base USDC): calibrated Supabase RLS & SECURITY DEFINER fixtures",
          "x-payment-info": {
            protocols: ["x402"],
            pricingMode: "fixed",
            price: { amount: PRICING.fixturesAtomic, currency: "USDC", network: "eip155:8453" },
          },
          responses: {
            "200": { description: "Calibrated fixtures JSON", content: { "application/json": { example: sampleFixtures } } },
            "402": { description: "Payment Required (x402 Base USDC)" },
          },
        },
      },
    },
  };
}

export function buildLlmsTxt(baseUrl = CANONICAL_URL) {
  return `# ${SERVICE_NAME}
> Zero-DB 10-rule Postgres & Supabase Row-Level Security (RLS), SECURITY DEFINER RPC & multi-tenant SQL firewall, auto-hardener & CI gate.

## Free Verification & Playground Endpoints
- Service Health: ${baseUrl}/api/health
- Free Sample Audit: ${baseUrl}/api/sample/audit
- Free Hardening SQL Sample: ${baseUrl}/api/sample/harden
- Free CI Gate Sample: ${baseUrl}/api/sample/ci-gate
- Free Risk Benchmark: ${baseUrl}/api/sample/risk
- Remote Streamable HTTP MCP: ${baseUrl}/mcp
- MCP Well-Known Manifest: ${baseUrl}/.well-known/mcp.json
- OpenAPI 3.1 Spec: ${baseUrl}/openapi.json
- x402 Catalog: ${baseUrl}/.well-known/x402.json

## Paid x402 Endpoints (Base USDC eip155:8453 -> ${PAY_TO_ADDRESS})
- POST ${baseUrl}/api/rls/audit ($0.002 USDC) — 10-rule RLS, SECURITY DEFINER, user_metadata & view security_invoker audit
- POST ${baseUrl}/api/rls/harden ($0.003 USDC) — Deterministic ENABLE/FORCE RLS, (SELECT auth.uid()) policies & index generator
- POST ${baseUrl}/api/rls/ci-gate ($0.002 USDC) — Pre-merge SQL migration PR CI gate
- GET ${baseUrl}/api/rls/fixtures ($0.002 USDC) — Calibrated vulnerable & hardened RLS fixtures

## Self-Host MIT Kit ($19) or All-109-Kit Bundle ($59)
- Self-Host Kit ($19, 8 MIT files): ${baseUrl}/#kit
- All-109-Kit Bundle ($59 vs $2,271): ${HUB_URL}
- CLI & Local stdio MCP: npx -y github:gewenbo01-debug/rlsguard-x402 --stdio

## Developer Guides
${RLSGUARD_GUIDES.map((g) => `- ${g.title}: ${baseUrl}/guides/${g.slug}`).join("\n")}
`;
}
