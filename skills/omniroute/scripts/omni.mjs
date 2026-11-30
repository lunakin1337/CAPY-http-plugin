#!/usr/bin/env node
import { readFileSync } from "node:fs";

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) { out._.push(a); continue; }
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith("--")) out[key] = true;
    else { out[key] = next; i++; }
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
const command = args._[0];
const baseUrl = String(args["base-url"] || process.env.OMNIROUTE_BASE_URL || "http://localhost:20128").replace(/\/+$/, "");
const apiKey = args["api-key"] || process.env.OMNIROUTE_API_KEY || "";

function headers() {
  const h = { "Content-Type": "application/json" };
  if (apiKey) h.Authorization = `Bearer ${apiKey}`;
  return h;
}

async function request(path, init = {}, timeoutMs = 120000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(`${baseUrl}${path}`, { ...init, headers: { ...headers(), ...(init.headers || {}) }, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function fail(res) {
  const body = await res.text().catch(() => "");
  let message = body;
  try {
    const parsed = JSON.parse(body);
    message = parsed?.error?.message || parsed?.message || body;
  } catch {}
  process.stderr.write(`HTTP ${res.status}: ${String(message).slice(0, 800)}\n`);
  process.exit(1);
}

async function listModels() {
  const res = await request("/v1/models", { method: "GET" }, 20000);
  if (!res.ok) await fail(res);
  const data = await res.json();
  const models = (data.data || data.models || []).map((m) => (typeof m === "string" ? m : m.id)).filter(Boolean);
  if (args.json) process.stdout.write(`${JSON.stringify(models, null, 2)}\n`);
  else process.stdout.write(`${models.join("\n")}\n`);
}

async function chat() {
  const model = args.model;
  if (!model) {
    process.stderr.write("--model is required\n");
    process.exit(2);
  }
  const prompt = typeof args.prompt === "string" && args.prompt !== "" ? args.prompt : readFileSync(0, "utf8");
  if (!prompt.trim()) {
    process.stderr.write("--prompt or stdin is required\n");
    process.exit(2);
  }
  const messages = [];
  if (typeof args.system === "string") messages.push({ role: "system", content: args.system });
  messages.push({ role: "user", content: prompt });

  const body = { model, messages };
  if (args["max-tokens"]) body.max_tokens = Number(args["max-tokens"]);
  if (args.stream) body.stream = false;

  const res = await request(
    "/v1/chat/completions",
    { method: "POST", body: JSON.stringify(body) },
    Number(args.timeout || 180000)
  );
  if (!res.ok) await fail(res);
  const data = await res.json();
  const text = data.choices?.[0]?.message?.content ?? "";
  if (args.json) process.stdout.write(`${JSON.stringify(data, null, 2)}\n`);
  else process.stdout.write(text.endsWith("\n") ? text : `${text}\n`);
  if (!text) process.exit(3);
}

async function main() {
  if (command === "models") return listModels();
  if (command === "chat") return chat();
  process.stderr.write(
    "usage: omni.mjs <models|chat> [options]\n" +
      "  models [--json]\n" +
      "  chat --model <id> (--prompt <text> | stdin) [--system <text>] [--max-tokens <n>] [--timeout <ms>] [--json]\n" +
      "  global: --base-url <url|env OMNIROUTE_BASE_URL> --api-key <key|env OMNIROUTE_API_KEY>\n"
  );
  process.exit(2);
}

main().catch((error) => {
  process.stderr.write(`error: ${error?.name === "AbortError" ? "timed out" : error?.message || error}\n`);
  process.exit(1);
});
