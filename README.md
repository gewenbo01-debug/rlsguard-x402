# RLSGuard x402 · Postgres & Supabase RLS Firewall

[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-gewenbo01-debug-rlsguard-x402-3452704f/badge.svg)](https://www.tensorblock.co/mcp/servers/github-gewenbo01-debug-rlsguard-x402-3452704f)

Zero-DB 10-rule PostgreSQL & Supabase Row-Level Security (RLS), `SECURITY DEFINER` RPC, `user_metadata` JWT claim escalation, and `security_invoker` view auditor, auto-hardener & CI PR gate.

## Links
- **Live App:** [https://rlsguard.psyverse.fun](https://rlsguard.psyverse.fun)
- **Remote MCP:** `https://rlsguard.psyverse.fun/mcp`
- **Glama Connector:** [glama.ai/mcp/connectors/io.github.gewenbo01-debug/rlsguard-x402](https://glama.ai/mcp/connectors/io.github.gewenbo01-debug/rlsguard-x402)
- **Official MCP Registry:** `io.github.gewenbo01-debug/rlsguard-x402`
- **Self-Host MIT Kit ($19):** [https://rlsguard.psyverse.fun/#kit](https://rlsguard.psyverse.fun/#kit)
- **All-109-Kit Bundle ($59):** [https://sovereign-ai.psyverse.fun](https://sovereign-ai.psyverse.fun)

## Local CLI & stdio MCP (Zero Network Calls)
```bash
npx -y github:gewenbo01-debug/rlsguard-x402 --stdio
npx -y github:gewenbo01-debug/rlsguard-x402 --audit --sample
npx -y github:gewenbo01-debug/rlsguard-x402 --scan-dir .
```

## Paid x402 Endpoints (Base USDC `eip155:8453`)
- `POST /api/rls/audit` (`$0.002`) — 10-rule SQL migration & schema RLS tenant-isolation audit
- `POST /api/rls/harden` (`$0.003`) — Deterministic RLS policy, `SECURITY DEFINER` & index patch generator
- `POST /api/rls/ci-gate` (`$0.002`) — Pre-merge SQL migration PR gate with pass/fail exit code
- `GET /api/rls/fixtures` (`$0.002`) — Calibrated vulnerable & hardened RLS migration fixtures
