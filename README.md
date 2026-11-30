# OmniRoute plugin for Capy

Teaches Capy to talk to an [OmniRoute](https://omniroute.online/) AI gateway over plain HTTP: list the models it serves and send one prompt to one model, without going through Capy's model picker.

The plugin ships one skill, `omniroute`, with a dependency-free client at `skills/omniroute/scripts/omni.mjs`.

## Requirements

- OmniRoute running where the thread's machine can reach it (by default `http://localhost:20128`).
- `OMNIROUTE_BASE_URL` and, when the gateway enforces auth, `OMNIROUTE_API_KEY` in the environment of the thread's machine.

## Install

Point Capy at this repository:

```
https://capy.ai/settings/mcp?github=https://github.com/<owner>/<repo>
```

or ask in a thread: "Add the plugin from github.com/<owner>/<repo>".

## Use

```bash
node scripts/omni.mjs models
node scripts/omni.mjs chat --model glm-5.3 --prompt "Summarize this in 3 bullets"

# open a tunnel and print the Custom endpoint fields for Settings -> Models
NGROK_AUTHTOKEN=<token> node scripts/expose.mjs
```

The skill documents when delegating is worth it and what each gateway error means.

## Limits

- A plugin's servers run in Capy's cloud, so this plugin intentionally declares no MCP servers: a local gateway is not reachable from there. All access goes through the skill's HTTP client, which runs on the thread's own machine.
- Threads on your own computer get a plugin's skills; a gateway bound to `127.0.0.1` is reachable only from such a thread.
