# Security Policy

## Reporting a Vulnerability

If you discover a security issue in Equinox (such as unsafe command invocation, unintended data exposure, path traversal, or credential leakage), please report it privately rather than opening a public issue:

- Use GitHub **Private Vulnerability Reporting** on this repository (`Security` → `Report a vulnerability`), if enabled.
- Otherwise, open a minimal issue asking the maintainer for a private contact channel **without** posting exploit details or sensitive logs.

## Data Access & Trust Model

Equinox runs entirely locally on your machine with no custom backend or telemetry server. For transparency (and per Herdr's mod review rules), here is everything Equinox touches:

### Commands executed (`exec` / `hc`)
- `~/.local/share/herdr-harness/bin/harnessctl` — manages local JSON/JSONL state, syncs GitHub search results, and parses local token usage logs.
- `hc` (`herdr-core`) — launches, focuses, sends prompts to, inspects, stops, and removes terminals/workers.
- `gh` — invoked by `harnessctl gh-sync` (`gh search prs` and `gh search issues`) using your existing GitHub CLI authentication.
- `xdg-open` — invoked by `harness-board` when you click **Open** on a PR or Issue.
- `wl-copy` — invoked by `harnessctl usage-export --copy` to copy usage summaries to the Wayland clipboard on Linux.

### Files read outside mod folders
- `~/.config/herdr-core/templates/*.md` — role instructions injected when launching coordinator/workers.
- `~/.local/share/herdr-harness/` — local config, event log, worker metadata, caches, and exports (created with your user permissions).
- `~/.claude/projects/**/*.jsonl` — reads only `cwd`, `timestamp`, `message.id`, `message.model`, and `message.usage` token counts. Message prompts/responses are not copied into the usage cache.
- `~/.local/share/opencode/opencode.db` — opened strictly read-only (`?mode=ro`); reads only `time_created`, `tokens`, `model`, `cost`, and `directory`.
- `~/.gemini/*/brain/*/.system_generated/logs/transcript.jsonl` and `~/.gemini/antigravity-cli/history.jsonl` — reads only token counts, model names, timestamps, and workspace mappings.

### Network access
- Equinox makes **no direct HTTP requests** from its mods.
- The only network traffic comes from `gh search prs` and `gh search issues` during `harnessctl gh-sync` (triggered manually via **Refresh** or every 2 minutes while the window is visible).

## Safety Practices

- Equinox never runs `hc send --force` on `blocked` workers (coordinator policy in `templates/stella.md`).
- Live runtime files (`config.json`, `state.jsonl`, `gh-cache.json`, `usage-cache.json`, `workers/`, `exports/`) are excluded via `.gitignore`.
- Before sharing screenshots or usage exports, double-check that they do not expose emails, local IPs, private repository names, or confidential prompts.
