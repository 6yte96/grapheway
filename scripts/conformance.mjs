#!/usr/bin/env node
/**
 * Conformance check for any Grapheway endpoint.
 *
 *   node scripts/conformance.mjs https://example.com
 *   npm run conformance -- http://localhost:4321
 *
 * It checks the public surface, not the internals: discovery, manifest,
 * graph, MCP and one built-in action. Exit code is non-zero on any failure,
 * so it can run in CI against a staging site.
 *
 * Every request is bounded (10 s) and so is the whole run (30 s): a silent
 * or hanging host fails the check instead of hanging the process. The checks
 * are independent reads, so they run concurrently and print in a fixed order.
 */

const base = (process.argv[2] ?? "").replace(/\/+$/, "");
if (!base) {
  console.error("usage: node scripts/conformance.mjs <base-url>");
  process.exit(2);
}

const REQUEST_TIMEOUT_MS = 10_000;
const RUN_DEADLINE_MS = 30_000;

const deadline = new AbortController();
const deadlineTimer = setTimeout(() => deadline.abort(), RUN_DEADLINE_MS);

function errorMessage(err) {
  return err instanceof Error ? err.message : String(err);
}

/** One request with both per-request and whole-run bounds. */
async function request(path, init = {}) {
  const controller = new AbortController();
  if (deadline.signal.aborted) controller.abort();
  const onDeadline = () => controller.abort();
  deadline.signal.addEventListener("abort", onDeadline, { once: true });
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(base + path, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
    deadline.signal.removeEventListener("abort", onDeadline);
  }
}

async function getJson(path) {
  const res = await request(path, { headers: { accept: "application/json" } });
  const text = await res.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = undefined;
  }
  return { status: res.status, body, text };
}

async function postJson(path, payload) {
  const res = await request(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  const text = await res.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = undefined;
  }
  return { status: res.status, body, text };
}

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// 1. Discovery
async function checkDiscovery() {
  const name = "discovery document";
  try {
    const { status, body } = await getJson("/.well-known/agent");
    const ok =
      status === 200 &&
      isObject(body) &&
      body.protocol === "grapheway" &&
      typeof body.version === "string" &&
      typeof body.name === "string" &&
      typeof body.url === "string";
    return { name, ok, detail: `status ${status}` };
  } catch (err) {
    return { name, ok: false, detail: errorMessage(err) };
  }
}

// 2. Manifest
async function checkManifest() {
  const name = "manifest";
  try {
    const { status, body } = await getJson("/agent");
    const ok =
      status === 200 && isObject(body) && isObject(body.site) && Array.isArray(body.sections) && Array.isArray(body.actions);
    return { name, ok, detail: `status ${status}` };
  } catch (err) {
    return { name, ok: false, detail: errorMessage(err) };
  }
}

// 3. Graph summary and full graph
async function checkGraph() {
  const name = "graph endpoints";
  try {
    const summary = await getJson("/graph/v1");
    const full = await getJson("/graph/v1/graph");
    const ok =
      summary.status === 200 &&
      isObject(summary.body) &&
      Array.isArray(full.body?.nodes) &&
      Array.isArray(full.body?.edges);
    return { name, ok, detail: `${full.body?.nodes?.length ?? 0} nodes` };
  } catch (err) {
    return { name, ok: false, detail: errorMessage(err) };
  }
}

// 4. Search
async function checkSearch() {
  const name = "graph search";
  try {
    const { status, body } = await getJson("/graph/v1/search?q=a&limit=3");
    const ok = status === 200 && Array.isArray(body?.results);
    return { name, ok, detail: `status ${status}` };
  } catch (err) {
    return { name, ok: false, detail: errorMessage(err) };
  }
}

// 5. MCP initialize and tools/list
async function checkMcp() {
  const name = "MCP initialize and tools/list";
  try {
    const init = await postJson("/mcp", {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-03-26",
        capabilities: {},
        clientInfo: { name: "grapheway-conformance", version: "1.0.0" },
      },
    });
    const tools = await postJson("/mcp", { jsonrpc: "2.0", id: 2, method: "tools/list" });
    const toolList = tools.body?.result?.tools;
    const annotated = Array.isArray(toolList) && toolList.length > 0 && toolList.every((tool) => isObject(tool.annotations));
    const ok =
      init.status === 200 &&
      init.body?.result?.serverInfo?.name === "grapheway" &&
      Array.isArray(toolList) &&
      toolList.length >= 8 &&
      annotated;
    return { name, ok, detail: `${toolList?.length ?? 0} tools` };
  } catch (err) {
    return { name, ok: false, detail: errorMessage(err) };
  }
}

// 6. Built-in action
async function checkAction() {
  const name = "built-in action";
  try {
    const { status, body } = await postJson("/agent/action", {
      name: "get_site_info",
      arguments: {},
    });
    const ok = status === 200 && body?.ok === true && isObject(body.result);
    return { name, ok, detail: `status ${status}` };
  } catch (err) {
    return { name, ok: false, detail: errorMessage(err) };
  }
}

let results;
try {
  const checks = [checkDiscovery, checkManifest, checkGraph, checkSearch, checkMcp, checkAction];
  results = await Promise.all(checks.map((check) => check()));
} finally {
  clearTimeout(deadlineTimer);
}

for (const { name, ok, detail } of results) {
  const mark = ok ? "PASS" : "FAIL";
  console.log(`${mark}  ${name}${detail ? `  (${detail})` : ""}`);
}

const failed = results.filter((result) => !result.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length > 0) {
  console.error(`\n${failed.length} check(s) failed against ${base}`);
  process.exit(1);
}
console.log(`\n${base} is Grapheway conformant.`);
