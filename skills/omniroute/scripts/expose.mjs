#!/usr/bin/env node
import { spawn } from "node:child_process";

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
const port = String(args.port || 20128);
const authtoken = args["ngrok-authtoken"] || process.env.NGROK_AUTHTOKEN || "";
const ngrokBin = args["ngrok-bin"] || process.env.NGROK_BIN || "ngrok";

function out(line = "") {
  process.stdout.write(`${line}\n`);
}

async function ngrokTunnelUrl(deadlineMs) {
  while (Date.now() < deadlineMs) {
    try {
      const res = await fetch("http://127.0.0.1:4040/api/tunnels");
      if (res.ok) {
        const data = await res.json();
        const https = (data.tunnels || []).find((t) => String(t.public_url || "").startsWith("https://"));
        if (https) return https.public_url;
      }
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  return null;
}

async function main() {
  if (!authtoken) {
    out("NGROK_AUTHTOKEN is not set, and ngrok refuses to open a tunnel without one.");
    out("");
    out("1. Create a free account: https://dashboard.ngrok.com/signup");
    out("2. Copy your authtoken: https://dashboard.ngrok.com/get-started/your-authtoken");
    out("3. Save it for this machine, then rerun:");
    out("   NGROK_AUTHTOKEN=<token> node scripts/expose.mjs");
    out("");
    out("A free account includes one static domain, so the URL can stay the same");
    out("across restarts: add --url <your-domain>.ngrok-free.app to the ngrok command below.");
    process.exit(1);
  }

  const nh = spawn(ngrokBin, ["http", port, "--log", "stdout", "--log-format", "logfmt"], {
    stdio: "ignore",
    env: { ...process.env, NGROK_AUTHTOKEN: authtoken },
  });
  nh.once("error", (error) => {
    out(`could not start ngrok: ${error.message}`);
    out("Install the current agent from https://ngrok.com/download, then pass --ngrok-bin or set NGROK_BIN.");
    out("The winget package ships an outdated agent that ngrok now refuses (ERR_NGROK_121).");
    process.exit(1);
  });

  const url = await ngrokTunnelUrl(Date.now() + 30000);
  if (!url) {
    nh.kill();
    out("ngrok did not report a tunnel within 30s. Run `ngrok http " + port + "` yourself to see why.");
    process.exit(1);
  }

  const base = `${url.replace(/\/+$/, "")}/v1`;
  out(`tunnel: ${url}`);

  let models = [];
  try {
    const res = await fetch(`${url}/v1/models`, { headers: { Authorization: "Bearer " } });
    if (res.ok) {
      const data = await res.json();
      models = (data.data || data.models || []).map((m) => (typeof m === "string" ? m : m.id)).filter(Boolean);
    } else {
      out(`gateway answered ${res.status} through the tunnel (a key is required, which is the point).`);
    }
  } catch (error) {
    out(`could not reach the gateway through the tunnel: ${error?.message || error}`);
  }

  out("");
  out("Custom endpoint fields for Settings -> Models -> Add a connection -> Custom endpoint:");
  out(`  Base URL : ${base}`);
  out("  API key  : an OmniRoute key, restricted with keys policy set (see below)");
  out(`  Models   : ${models.length ? `${models.length} ids answered, for example ${models.slice(0, 6).join(", ")}` : "add ids from scripts/omni.mjs models"}`);
  out("");
  out("Before leaving the tunnel up, make the gateway refuse anonymous callers:");
  out("  REQUIRE_API_KEY=true in the OmniRoute environment, then restart it.");
  out("And give the key you hand to Capy its own limits:");
  out("  omniroute keys policy set <id> --allowed-models glm-5.3 --rate-limit 20 --max-cost 2");
  out("");
  out(`The tunnel runs in the background as pid ${nh.pid}. Stop it with: taskkill /PID ${nh.pid} /F`);
}

main().catch((error) => {
  out(`error: ${error?.message || error}`);
  process.exit(1);
});
