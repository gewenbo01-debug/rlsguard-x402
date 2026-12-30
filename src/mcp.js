import { CANONICAL_URL, PRICING, SERVICE_ID, SERVICE_NAME, SERVICE_VERSION } from "./config.js";
import {
  auditRlsSchema,
  calculateExposureRisk,
  evaluateRlsCiGate,
  generateHardenedSql,
  getSampleAudit,
  getSampleCiGate,
  getSampleHardeningPlan,
  validateRlsInput,
} from "./rlsEngine.js";
import { buildPaymentRequiredBody, extractPaymentHeader, verifyAndSettleX402 } from "./x402.js";

const TOOL_LIST = [
  {
    name: "audit_rls_schema",
    description:
      "Deterministic 10-rule PostgreSQL & Supabase migration scanner catching tables without ENABLE ROW LEVEL SECURITY, USING (true) leaks, user_metadata privilege escalation, SECURITY DEFINER missing SET search_path, views missing security_invoker, and uncached auth.uid().",
    annotations: {
      title: "10-Rule Postgres & Supabase RLS Audit",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        sqlText: { type: "string", maxLength: 524288, description: "SQL migration, CREATE TABLE/POLICY/FUNCTION/VIEW snippet" },
        environment: { type: "string", description: "Target environment label (production, staging, ci)" },
        tablesCount: { type: "number", minimum: 1, description: "Public table count for blast-radius estimate" },
        sample: { type: "boolean", description: "Return calibrated vulnerable Supabase schema audit sample" },
      },
    },
  },
  {
    name: "generate_rls_hardening_sql",
    description:
      "Generate immediately executable PostgreSQL hardening SQL (ENABLE/FORCE ROW LEVEL SECURITY, (SELECT auth.uid()) policies, SET search_path = '', security_invoker views, and tenant B-tree indexes).",
    annotations: {
      title: "Deterministic RLS & search_path Hardening SQL",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        sqlText: { type: "string", maxLength: 524288, description: "SQL migration or schema DDL snippet" },
        sample: { type: "boolean", description: "Return calibrated hardening SQL sample" },
      },
    },
  },
  {
    name: "evaluate_rls_ci_gate",
    description:
      "Evaluate SQL migrations against pass/fail PR exit policies, or compute annual enterprise DSPM SaaS savings vs self-hosted RLSGuard.",
    annotations: {
      title: "SQL Migration RLS CI Gate",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        sqlText: { type: "string", maxLength: 524288, description: "SQL migration diff or file content" },
        environment: { type: "string", description: "CI or PR environment label" },
        failOnHigh: { type: "boolean", description: "Fail PR on HIGH findings in addition to CRITICAL" },
        tablesCount: { type: "number", minimum: 1, description: "Table count for blast-radius & DSPM ROI math" },
        monthlyDspmSpendUsd: { type: "number", minimum: 0, description: "Current monthly DSPM SaaS spend" },
        sample: { type: "boolean", description: "Return calibrated CI gate sample" },
      },
    },
  },
  {
    name: "get_rlsguard_health",
    description: "Check RLSGuard x402 service health, Base USDC treasury address & Postgres/Supabase RLS audit readiness.",
    annotations: {
      title: "RLSGuard Service Health",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {},
    },
  },
];

export const MCP_TOOLS = TOOL_LIST;

function jsonRpcResult(id, result) {
  return { jsonrpc: "2.0", id: id ?? null, result };
}

function jsonRpcError(id, code, message) {
  return { jsonrpc: "2.0", id: id ?? null, error: { code, message } };
}

async function runWithOptionalX402({ headers, baseUrl, pathname, amountAtomic, description, runner }) {
  const paymentPayload = extractPaymentHeader(headers);
  if (paymentPayload) {
    const resourceUrl = `${baseUrl}${pathname}`;
    const settled = await verifyAndSettleX402({ paymentPayload, amountAtomic, resourceUrl, description });
    if (!settled.ok) {
      return {
        isError: true,
        content: [{ type: "text", text: JSON.stringify(buildPaymentRequiredBody({ amountAtomic, resourceUrl, description })) }],
      };
    }
  }
  const output = await runner();
  return {
    content: [{ type: "text", text: JSON.stringify(output, null, 2) }],
  };
}

const SUPPORTED_PROTOCOL_VERSIONS = ["2026-07-28", "2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const SERVER_INSTRUCTIONS =
  "Use get_rlsguard_health, audit_rls_schema, generate_rls_hardening_sql, and evaluate_rls_ci_gate to catch missing Postgres/Supabase RLS, USING (true) leaks, user_metadata privilege escalation, and SECURITY DEFINER search_path traps. Sample queries run free; paid x402 headers settle via Base USDC.";

export async function handleMcpRequest(rpc, { baseUrl = CANONICAL_URL, headers = {} } = {}) {
  if (!rpc || typeof rpc !== "object") {
    return jsonRpcError(null, -32600, "Invalid JSON-RPC request");
  }

  const { id, method, params } = rpc;

  if (method === "notifications/initialized" || method === "notifications/cancelled") {
    return null;
  }

  if (method === "initialize") {
    const requested = typeof params?.protocolVersion === "string" ? params.protocolVersion.trim() : "";
    const negotiated = SUPPORTED_PROTOCOL_VERSIONS.includes(requested) ? requested : SUPPORTED_PROTOCOL_VERSIONS[0];
    return jsonRpcResult(id, {
      protocolVersion: negotiated,
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: SERVICE_ID, title: SERVICE_NAME, version: SERVICE_VERSION },
      instructions: SERVER_INSTRUCTIONS,
    });
  }

  if (method === "ping") {
    return jsonRpcResult(id, {});
  }

  if (method === "tools/list") {
    return jsonRpcResult(id, { tools: TOOL_LIST });
  }

  if (method === "tools/call") {
    const name = params?.name;
    const args = params?.arguments || {};

    if (name === "get_rlsguard_health") {
      return jsonRpcResult(id, {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                ok: true,
                service: SERVICE_NAME,
                serviceId: SERVICE_ID,
                version: SERVICE_VERSION,
                canonicalUrl: CANONICAL_URL,
                tools: TOOL_LIST.length,
                x402PricingUsd: PRICING,
              },
              null,
              2
            ),
          },
        ],
      });
    }

    if (name === "audit_rls_schema") {
      const check = validateRlsInput(args);
      if (!check.ok) return jsonRpcError(id, -32602, check.error);
      const res = await runWithOptionalX402({
        headers,
        baseUrl,
        pathname: "/api/rls/audit",
        amountAtomic: PRICING.auditAtomic,
        description: "10-Rule Postgres & Supabase RLS Migration Audit ($0.002 Base USDC)",
        runner: async () =>
          args.sample || !args.sqlText
            ? getSampleAudit("vulnerable_supabase_schema")
            : auditRlsSchema(args),
      });
      return jsonRpcResult(id, res);
    }

    if (name === "generate_rls_hardening_sql") {
      const check = validateRlsInput(args);
      if (!check.ok) return jsonRpcError(id, -32602, check.error);
      const res = await runWithOptionalX402({
        headers,
        baseUrl,
        pathname: "/api/rls/harden",
        amountAtomic: PRICING.hardenAtomic,
        description: "Deterministic Postgres & Supabase RLS Hardening SQL Generator ($0.003 Base USDC)",
        runner: async () =>
          args.sample || !args.sqlText ? getSampleHardeningPlan() : generateHardenedSql(args),
      });
      return jsonRpcResult(id, res);
    }

    if (name === "evaluate_rls_ci_gate") {
      const check = validateRlsInput(args);
      if (!check.ok) return jsonRpcError(id, -32602, check.error);
      const res = await runWithOptionalX402({
        headers,
        baseUrl,
        pathname: "/api/rls/ci-gate",
        amountAtomic: PRICING.ciGateAtomic,
        description: "Postgres & Supabase Migration RLS CI Gate ($0.002 Base USDC)",
        runner: async () => {
          if (args.monthlyDspmSpendUsd !== undefined && !args.sqlText) {
            return calculateExposureRisk(args);
          }
          return args.sample || !args.sqlText ? getSampleCiGate() : evaluateRlsCiGate(args);
        },
      });
      return jsonRpcResult(id, res);
    }

    return jsonRpcError(id, -32601, `Unknown tool: ${name}`);
  }

  return jsonRpcError(id, -32601, `Method not found: ${method}`);
}
