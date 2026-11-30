---
name: omniroute
description: Send a prompt straight to a model behind the local OmniRoute AI gateway over HTTP, or list the models it currently serves. Use when a self-contained subtask should be delegated to another model (cheaper, faster, or a different vendor) and the answer can come back in one call, and when you need to know which models the gateway actually has right now.
---

# OmniRoute over HTTP

OmniRoute runs on this computer as an OpenAI-compatible gateway, by default at `http://localhost:20128`. `scripts/omni.mjs` is a dependency-free HTTP client for it: it lists models and sends one chat completion, so a delegation costs exactly one extra model call and nothing else.

## Commands

```bash
# models the gateway currently serves
node scripts/omni.mjs models            # one id per line
node scripts/omni.mjs models --json

# one completion, prompt from the flag or from stdin
node scripts/omni.mjs chat --model glm-5.3 --prompt "Summarize this diff in 3 bullets"
printf '%s' "$DIFF" | node scripts/omni.mjs chat --model kimi-k3.1-pro --system "You review code."
```

Options: `--model`, `--prompt` (or stdin), `--system`, `--max-tokens`, `--timeout <ms>` (default 180000), `--json`.

Both commands read `OMNIROUTE_BASE_URL` (default `http://localhost:20128`) and `OMNIROUTE_API_KEY` from the environment; `--base-url` and `--api-key` override them.

## How to use it well

- Delegate only work that is self-contained and returns text: drafting, summarizing a file you already hold, translating, a second opinion on an approach, or generating a batch of variants. Do not delegate anything that needs this repository's tools, file edits, or several back-and-forth turns.
- One call per delegation. Put everything the model needs into the prompt, including file contents, because the model sees nothing else.
- Pick the model deliberately: `models` first if you do not know what is available, and prefer a cheap Flash or lite variant for bulk work.
- Keep the answer short in the prompt ("answer in under 200 words") so the response does not eat the saving.

## When a call fails

- `HTTP 503 ... No available channel for model <name>` comes from the gateway's own upstream, not from this client: that provider currently serves nothing. Report it, and either try another model id or fall back to doing the work yourself.
- `HTTP 401` means the gateway now requires a key: ask the person for `OMNIROUTE_API_KEY` rather than turning authentication off.
- A timeout means routing had to retry upstreams; retry once with a larger `--timeout`, then stop.

The gateway only serves what is configured in its own dashboard at `http://localhost:20128`. A model id in this client's list is not a promise that the upstream behind it answers.

## Importing the models into Capy

Capy has no API for model connections, so nothing — plugin, skill, or script — can add one for the person. A model reaches Capy's picker only through Settings → Models → Add a connection, and for a gateway like this that means **Custom endpoint**, which needs a public `https` URL ending in `/v1`. If the person asks for the models to appear in Capy, they have to create that connection themselves; do not promise otherwise.

`scripts/expose.mjs` removes the rest of the work: it opens an ngrok tunnel to the gateway and prints the exact base URL, the key policy command, and the model ids to paste into the connection form.

```bash
NGROK_AUTHTOKEN=<token> node scripts/expose.mjs          # prints the tunnel and the paste fields
node scripts/expose.mjs --port 20128 --ngrok-authtoken <token>
```

Requirements before the tunnel is safe to leave up: `REQUIRE_API_KEY=true` in the OmniRoute environment, and a key limited by `omniroute keys policy set <id> --allowed-models ... --rate-limit ... --max-cost ...`. Without both, a leaked URL is an open gateway on the person's provider accounts.
